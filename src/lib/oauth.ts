import "server-only";
import crypto from "node:crypto";
import { and, count, eq, lt } from "drizzle-orm";
import { getDb, schema } from "./db";
import { hashToken, newToken, OAUTH_ACCESS_PREFIX, OAUTH_REFRESH_PREFIX, type TokenScope } from "./api-tokens";

/**
 * A small OAuth 2.1 authorization server so Claude (claude.ai, Desktop, mobile
 * and Claude Code) can connect with just the MCP URL: the person signs in here
 * and approves access, and Claude gets a token that acts as them.
 *
 * Public clients only, PKCE (S256) required, Dynamic Client Registration.
 */

const ACCESS_TTL = 60 * 60 * 1000; // 1 hour
const REFRESH_TTL = 90 * 86400_000; // 90 days, renewed on every refresh
const CODE_TTL = 10 * 60 * 1000;
const MAX_CLIENTS = 1000;

export const SCOPES = { read: "tasks:read", write: "tasks:write" } as const;

export function scopeFromString(s: string | null | undefined): TokenScope {
  // Asking for nothing, or for write, means read & write; the person can still choose read-only.
  if (!s) return "write";
  const parts = s.split(/\s+/);
  return parts.includes(SCOPES.write) || !parts.includes(SCOPES.read) ? "write" : "read";
}
export const scopeString = (s: TokenScope) => (s === "write" ? `${SCOPES.read} ${SCOPES.write}` : SCOPES.read);

function isLoopback(u: URL) {
  return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]");
}

/** https anywhere, or http on this computer (Claude Code's sign-in uses a local port). */
function validRedirect(uri: string) {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    return u.protocol === "https:" || isLoopback(u);
  } catch {
    return false;
  }
}

export type OAuthClient = { id: string; name: string; redirectUris: string[] };

export function registerClient(body: unknown): { client: OAuthClient } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (uris.length === 0 || uris.length > 10) return { error: "redirect_uris must list 1 to 10 URIs" };
  const bad = uris.find((u) => !validRedirect(u));
  if (bad) return { error: `redirect URI not allowed: ${bad}` };
  if (b.token_endpoint_auth_method && b.token_endpoint_auth_method !== "none") return { error: "only public clients (token_endpoint_auth_method none) are supported" };
  const db = getDb();
  if ((db.select({ n: count() }).from(schema.oauthClients).get()?.n ?? 0) >= MAX_CLIENTS) {
    // Drop the oldest client that never got connected, to make room.
    const stale = db.select({ id: schema.oauthClients.id }).from(schema.oauthClients).orderBy(schema.oauthClients.createdAt).limit(50).all();
    for (const s of stale) {
      const used = db.select({ id: schema.apiTokens.id }).from(schema.apiTokens).where(eq(schema.apiTokens.clientId, s.id)).get();
      if (!used) {
        db.delete(schema.oauthClients).where(eq(schema.oauthClients.id, s.id)).run();
        break;
      }
    }
  }
  const name = typeof b.client_name === "string" && b.client_name.trim() ? b.client_name.trim().slice(0, 100) : "MCP client";
  const client = { id: crypto.randomUUID(), name, redirectUris: uris };
  db.insert(schema.oauthClients).values({ id: client.id, name, redirectUris: JSON.stringify(uris) }).run();
  return { client };
}

export function getClient(id: string | null | undefined): OAuthClient | null {
  if (!id) return null;
  const row = getDb().select().from(schema.oauthClients).where(eq(schema.oauthClients.id, id)).get();
  return row ? { id: row.id, name: row.name, redirectUris: JSON.parse(row.redirectUris) as string[] } : null;
}

/** Exact match, except a loopback redirect may use any port (RFC 8252). */
export function redirectAllowed(client: OAuthClient, uri: string) {
  if (client.redirectUris.includes(uri)) return true;
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (!isLoopback(u)) return false;
  return client.redirectUris.some((r) => {
    try {
      const v = new URL(r);
      return isLoopback(v) && v.hostname === u.hostname && v.pathname === u.pathname;
    } catch {
      return false;
    }
  });
}

export function createAuthCode(input: { clientId: string; userId: number; redirectUri: string; codeChallenge: string; scope: TokenScope }) {
  const code = crypto.randomBytes(32).toString("base64url");
  const db = getDb();
  db.delete(schema.oauthCodes).where(lt(schema.oauthCodes.expiresAt, new Date())).run();
  db.insert(schema.oauthCodes).values({ ...input, codeHash: hashToken(code), expiresAt: new Date(Date.now() + CODE_TTL) }).run();
  return code;
}

type TokenResponse = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };
type TokenError = { error: string; error_description?: string };

function issue(rowId: number, scope: TokenScope): TokenResponse {
  const access = newToken(OAUTH_ACCESS_PREFIX);
  const refresh = newToken(OAUTH_REFRESH_PREFIX);
  getDb()
    .update(schema.apiTokens)
    .set({
      tokenHash: hashToken(access),
      refreshHash: hashToken(refresh),
      expiresAt: new Date(Date.now() + ACCESS_TTL),
      refreshExpiresAt: new Date(Date.now() + REFRESH_TTL),
    })
    .where(eq(schema.apiTokens.id, rowId))
    .run();
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL / 1000, refresh_token: refresh, scope: scopeString(scope) };
}

export function exchangeCode(p: { code: string; clientId: string; redirectUri: string; verifier: string }): TokenResponse | TokenError {
  const db = getDb();
  const row = db.select().from(schema.oauthCodes).where(eq(schema.oauthCodes.codeHash, hashToken(p.code))).get();
  // A code works once, whatever happens next.
  if (row) db.delete(schema.oauthCodes).where(eq(schema.oauthCodes.codeHash, row.codeHash)).run();
  if (!row || row.expiresAt.getTime() < Date.now()) return { error: "invalid_grant", error_description: "The code is invalid or has expired." };
  if (row.clientId !== p.clientId || row.redirectUri !== p.redirectUri) return { error: "invalid_grant", error_description: "The code was issued to another client or redirect URI." };
  const challenge = crypto.createHash("sha256").update(p.verifier).digest("base64url");
  if (!p.verifier || challenge !== row.codeChallenge) return { error: "invalid_grant", error_description: "PKCE verification failed." };
  const client = getClient(row.clientId);
  const user = db.select({ active: schema.users.active }).from(schema.users).where(eq(schema.users.id, row.userId)).get();
  if (!client || !user?.active) return { error: "invalid_grant" };
  const placeholder = crypto.randomBytes(16).toString("hex");
  const created = db
    .insert(schema.apiTokens)
    .values({ userId: row.userId, kind: "oauth", name: client.name, clientId: client.id, scope: row.scope, tokenHash: placeholder, prefix: OAUTH_ACCESS_PREFIX })
    .returning({ id: schema.apiTokens.id })
    .get();
  return issue(created.id, row.scope);
}

export function refreshTokens(p: { refreshToken: string; clientId: string | null }): TokenResponse | TokenError {
  const db = getDb();
  const row = db
    .select({ id: schema.apiTokens.id, clientId: schema.apiTokens.clientId, scope: schema.apiTokens.scope, refreshExpiresAt: schema.apiTokens.refreshExpiresAt, active: schema.users.active })
    .from(schema.apiTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.apiTokens.userId))
    .where(and(eq(schema.apiTokens.refreshHash, hashToken(p.refreshToken)), eq(schema.apiTokens.kind, "oauth")))
    .get();
  if (!row || !row.active || !row.refreshExpiresAt || row.refreshExpiresAt.getTime() < Date.now()) {
    return { error: "invalid_grant", error_description: "The refresh token is invalid or has expired. Connect again." };
  }
  if (p.clientId && p.clientId !== row.clientId) return { error: "invalid_grant" };
  return issue(row.id, row.scope);
}
