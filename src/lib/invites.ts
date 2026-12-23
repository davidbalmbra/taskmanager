import "server-only";
import crypto from "node:crypto";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb, schema } from "./db";
import { hashPassword } from "./auth";
import { appUrl } from "./email/send";

export const INVITE_DAYS = 7;
export const RESET_HOURS = 24;

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");

/** The app's public address: the saved App address, else the address this request came in on. */
export async function baseUrl() {
  const saved = appUrl();
  if (saved) return saved;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

type Kind = "invite" | "reset";
const path = (kind: Kind, token: string) => `/${kind === "invite" ? "invite" : "reset"}/${token}`;

/** Creates an invite, replacing any earlier unused one for the same email. Returns the link. */
export async function createInvite(o: { email: string; role: "admin" | "user"; projectIds: string[]; by: number }) {
  const db = getDb();
  db.delete(schema.invites).where(and(eq(schema.invites.email, o.email), eq(schema.invites.kind, "invite"), isNull(schema.invites.usedAt))).run();
  const token = newToken();
  const row = db
    .insert(schema.invites)
    .values({
      tokenHash: hash(token),
      kind: "invite",
      email: o.email,
      role: o.role,
      projectIds: JSON.stringify(o.projectIds),
      invitedById: o.by,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000),
    })
    .returning({ id: schema.invites.id })
    .get();
  return { id: row.id, url: `${await baseUrl()}${path("invite", token)}` };
}

/** Issues a fresh token (and expiry) for an existing link. The old link stops working. */
export async function refreshLink(id: string) {
  const db = getDb();
  const row = db.select().from(schema.invites).where(and(eq(schema.invites.id, id), isNull(schema.invites.usedAt))).get();
  if (!row) return null;
  const token = newToken();
  const ms = row.kind === "invite" ? INVITE_DAYS * 86400_000 : RESET_HOURS * 3600_000;
  db.update(schema.invites).set({ tokenHash: hash(token), expiresAt: new Date(Date.now() + ms) }).where(eq(schema.invites.id, id)).run();
  return { row, url: `${await baseUrl()}${path(row.kind, token)}` };
}

export async function createResetLink(userId: number, email: string, by: number) {
  const db = getDb();
  db.delete(schema.invites).where(and(eq(schema.invites.userId, userId), eq(schema.invites.kind, "reset"), isNull(schema.invites.usedAt))).run();
  const token = newToken();
  db.insert(schema.invites)
    .values({ tokenHash: hash(token), kind: "reset", email, userId, invitedById: by, expiresAt: new Date(Date.now() + RESET_HOURS * 3600_000) })
    .run();
  return `${await baseUrl()}${path("reset", token)}`;
}

type Found = { row: typeof schema.invites.$inferSelect; error?: undefined } | { row?: undefined; error: string };

/** A usable link, or why it isn't. */
export function findLink(token: string, kind: Kind): Found {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { error: "This link isn't valid." };
  const row = getDb().select().from(schema.invites).where(eq(schema.invites.tokenHash, hash(token))).get();
  if (!row || row.kind !== kind) return { error: "This link isn't valid. Ask an admin for a new one." };
  if (row.usedAt) return { error: "This link has already been used." };
  if (row.expiresAt < new Date()) return { error: "This link has expired. Ask an admin for a new one." };
  return { row };
}

/** Creates the account and project memberships, and uses up the invite. Returns the new user id. */
export async function acceptInvite(token: string, name: string, password: string) {
  const found = findLink(token, "invite");
  if (!found.row) return { error: found.error };
  const inv = found.row;
  const db = getDb();
  if (db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, inv.email)).get()) {
    return { error: "An account with this email already exists. Try signing in." };
  }
  const passwordHash = await hashPassword(password);
  let ids: string[] = [];
  try {
    ids = JSON.parse(inv.projectIds);
  } catch {}
  const userId = db.transaction((tx) => {
    const u = tx.insert(schema.users).values({ email: inv.email, name, role: inv.role, passwordHash }).returning({ id: schema.users.id }).get();
    // Only projects that still exist and are shared (never someone's personal list).
    const projects = ids.length
      ? tx.select({ id: schema.projects.id }).from(schema.projects).where(and(inArray(schema.projects.id, ids), isNull(schema.projects.personalOwnerId))).all()
      : [];
    if (projects.length) tx.insert(schema.projectMembers).values(projects.map((p) => ({ projectId: p.id, userId: u.id }))).run();
    tx.update(schema.invites).set({ usedAt: new Date() }).where(eq(schema.invites.id, inv.id)).run();
    return u.id;
  });
  return { userId };
}

export async function acceptReset(token: string, password: string) {
  const found = findLink(token, "reset");
  if (!found.row) return { error: found.error };
  const inv = found.row;
  if (!inv.userId) return { error: "This link isn't valid." };
  const db = getDb();
  const user = db.select({ id: schema.users.id, active: schema.users.active }).from(schema.users).where(eq(schema.users.id, inv.userId)).get();
  if (!user || !user.active) return { error: "This account is disabled." };
  const passwordHash = await hashPassword(password);
  db.transaction((tx) => {
    tx.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, user.id)).run();
    tx.delete(schema.sessions).where(eq(schema.sessions.userId, user.id)).run();
    tx.update(schema.invites).set({ usedAt: new Date() }).where(eq(schema.invites.id, inv.id)).run();
  });
  return { userId: user.id };
}

/** Unused invites (including ones that expired in the last 30 days), newest first. */
export function listPendingInvites(names: Map<string, string>) {
  return getDb()
    .select()
    .from(schema.invites)
    .where(and(eq(schema.invites.kind, "invite"), isNull(schema.invites.usedAt), gt(schema.invites.expiresAt, new Date(Date.now() - 30 * 86400_000))))
    .orderBy(desc(schema.invites.createdAt))
    .all()
    .map((i) => {
      let ids: string[] = [];
      try {
        ids = JSON.parse(i.projectIds);
      } catch {}
      return {
        id: i.id,
        email: i.email,
        role: i.role,
        projects: ids.flatMap((id) => (names.has(id) ? [names.get(id)!] : [])),
        expiresAt: i.expiresAt.toISOString(),
        expired: i.expiresAt < new Date(),
      };
    });

}

/** Names of shared projects among these ids, for the invite email. */
export function projectNames(ids: string[]) {
  if (!ids.length) return [];
  return getDb()
    .select({ name: schema.projects.name })
    .from(schema.projects)
    .where(and(inArray(schema.projects.id, ids), isNull(schema.projects.personalOwnerId)))
    .all()
    .map((p) => p.name);
}
