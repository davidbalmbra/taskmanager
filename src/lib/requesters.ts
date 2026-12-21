import "server-only";
import { asc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";

export type RequesterLite = { id: string; name: string; email: string; unsubscribed: boolean };

export function listRequesters(): RequesterLite[] {
  return getDb()
    .select({ id: schema.requesters.id, name: schema.requesters.name, email: schema.requesters.email, unsubscribedAt: schema.requesters.unsubscribedAt })
    .from(schema.requesters)
    .orderBy(asc(schema.requesters.name))
    .all()
    .map(({ unsubscribedAt, ...r }) => ({ ...r, unsubscribed: !!unsubscribedAt }));
}

export function requesterExists(id: string) {
  return !!getDb().select({ id: schema.requesters.id }).from(schema.requesters).where(eq(schema.requesters.id, id)).get();
}

export const requesterSchema = z.object({
  name: z.string().trim().min(1, "Enter their name").max(120),
  email: z.email("Enter a valid email address").trim().toLowerCase(),
});

/** Adds a requester, or returns the existing one with that email (keeping its name). */
export function addRequester(input: z.input<typeof requesterSchema>, createdById: number): { requester?: RequesterLite; error?: string } {
  const parsed = requesterSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  const existing = db.select().from(schema.requesters).where(eq(schema.requesters.email, parsed.data.email)).get();
  const row = existing ?? db.insert(schema.requesters).values({ ...parsed.data, createdById }).returning().get();
  return { requester: { id: row.id, name: row.name, email: row.email, unsubscribed: !!row.unsubscribedAt } };
}

export function findByUnsubscribeToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return getDb().select().from(schema.requesters).where(eq(schema.requesters.unsubscribeToken, token)).get() ?? null;
}

export function setUnsubscribed(token: string, off: boolean) {
  const r = findByUnsubscribeToken(token);
  if (!r) return false;
  getDb().update(schema.requesters).set({ unsubscribedAt: off ? new Date() : null }).where(eq(schema.requesters.id, r.id)).run();
  return true;
}

/** Changes a requester's details. Email updates keep the address unique. */
export function updateRequester(id: string, input: z.input<typeof requesterSchema> & { emailsOn: boolean }): { requester?: RequesterLite; error?: string } {
  const parsed = requesterSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  const row = db.select().from(schema.requesters).where(eq(schema.requesters.id, id)).get();
  if (!row) return { error: "That person no longer exists." };
  const clash = db.select({ id: schema.requesters.id }).from(schema.requesters).where(eq(schema.requesters.email, parsed.data.email)).get();
  if (clash && clash.id !== id) return { error: "Someone else already has that email address." };
  const unsubscribedAt = input.emailsOn ? null : (row.unsubscribedAt ?? new Date());
  db.update(schema.requesters).set({ ...parsed.data, unsubscribedAt }).where(eq(schema.requesters.id, id)).run();
  return { requester: { id, ...parsed.data, unsubscribed: !!unsubscribedAt } };
}

/** People with how many tasks they've requested, for the People settings tab. */
export function listRequestersWithCounts() {
  const counts = new Map(
    getDb()
      .select({ id: schema.tasks.requesterId, n: sql<number>`count(*)` })
      .from(schema.tasks)
      .where(isNotNull(schema.tasks.requesterId))
      .groupBy(schema.tasks.requesterId)
      .all()
      .map((r) => [r.id, r.n]),
  );
  return listRequesters().map((r) => ({ ...r, tasks: counts.get(r.id) ?? 0 }));
}

export function deleteRequester(id: string) {
  getDb().delete(schema.requesters).where(eq(schema.requesters.id, id)).run();
}
