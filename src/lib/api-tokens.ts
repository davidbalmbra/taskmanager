import "server-only";
import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { SessionUser } from "./auth";

export type TokenScope = "read" | "write";
export type TokenUser = SessionUser & { scope: TokenScope; tokenId: number };

const PREFIX = "tm_";
/** OAuth access and refresh tokens, so they're easy to tell apart from personal ones. */
export const OAUTH_ACCESS_PREFIX = "tmo_";
export const OAUTH_REFRESH_PREFIX = "tmr_";
export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const hash = hashToken;
export const newToken = (prefix: string) => prefix + crypto.randomBytes(32).toString("base64url");

/** Makes a token and returns it in full. This is the only time it can be shown. */
export function createApiToken(userId: number, input: { name: string; scope: TokenScope; expiresDays: number | null }) {
  const token = newToken(PREFIX);
  const expiresAt = input.expiresDays ? new Date(Date.now() + input.expiresDays * 86400_000) : null;
  const row = getDb()
    .insert(schema.apiTokens)
    .values({ userId, name: input.name, scope: input.scope, tokenHash: hash(token), prefix: token.slice(0, 10), expiresAt })
    .returning({ id: schema.apiTokens.id })
    .get();
  return { id: row.id, token };
}

export function listApiTokens(userId: number) {
  return getDb()
    .select({
      id: schema.apiTokens.id,
      kind: schema.apiTokens.kind,
      name: schema.apiTokens.name,
      prefix: schema.apiTokens.prefix,
      scope: schema.apiTokens.scope,
      createdAt: schema.apiTokens.createdAt,
      lastUsedAt: schema.apiTokens.lastUsedAt,
      expiresAt: schema.apiTokens.expiresAt,
      refreshExpiresAt: schema.apiTokens.refreshExpiresAt,
    })
    .from(schema.apiTokens)
    .where(eq(schema.apiTokens.userId, userId))
    .orderBy(desc(schema.apiTokens.id))
    .all();
}

export function revokeApiToken(userId: number, id: number) {
  return getDb().delete(schema.apiTokens).where(and(eq(schema.apiTokens.id, id), eq(schema.apiTokens.userId, userId))).run().changes > 0;
}

/** Reads "Authorization: Bearer tm_…" (or an OAuth access token) and returns the token's user, or null. */
export function userFromApiToken(authorization: string | null): TokenUser | null {
  const m = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!m || !(m[1].startsWith(PREFIX) || m[1].startsWith(OAUTH_ACCESS_PREFIX))) return null;
  const db = getDb();
  const row = db
    .select({
      tokenId: schema.apiTokens.id,
      scope: schema.apiTokens.scope,
      expiresAt: schema.apiTokens.expiresAt,
      lastUsedAt: schema.apiTokens.lastUsedAt,
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      role: schema.users.role,
      active: schema.users.active,
    })
    .from(schema.apiTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.apiTokens.userId))
    .where(eq(schema.apiTokens.tokenHash, hash(m[1])))
    .get();
  if (!row || !row.active) return null;
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return null;
  // Recording every call would mean a write per request; once a minute is plenty.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    db.update(schema.apiTokens).set({ lastUsedAt: new Date() }).where(eq(schema.apiTokens.id, row.tokenId)).run();
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role, scope: row.scope, tokenId: row.tokenId };
}
