import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { INVITE_DAYS, RESET_HOURS, createResetLink, projectNames, refreshLink } from "@/lib/invites";
import type { TemplateId } from "./config-types";
import { digestFor, localNow } from "./notify";
import { emailReady, sendRendered, sendTemplate } from "./send";

type LogRow = typeof schema.emailLog.$inferSelect;

/** These are written afresh on a retry; the others need the content saved when they failed. */
const REBUILT = ["invite", "reset", "digest"];

export function canRetry(row: LogRow) {
  return row.status === "failed" && (REBUILT.includes(row.template) || row.html !== null);
}

/** Retries still waiting or sending, so a second click (or a second admin) can't send twice. */
const inFlight = new Set<number>();

/** Sends a failed email from the log again, and updates its row with the result. */
export async function retryEmail(id: number, me: SessionUser): Promise<{ ok: boolean; error?: string }> {
  if (inFlight.has(id)) return { ok: false, error: "Already retrying this email." };
  inFlight.add(id);
  try {
    const row = getDb().select().from(schema.emailLog).where(eq(schema.emailLog.id, id)).get();
    if (!row) return { ok: false, error: "That email is no longer in the log." };
    if (row.status === "sent") return { ok: true };
    if (!canRetry(row)) return { ok: false, error: "This email can't be retried." };
    if (!emailReady()) return { ok: false, error: "Email isn't set up yet." };
    return await resend(row, me);
  } finally {
    inFlight.delete(id);
  }
}

async function resend(row: LogRow, me: SessionUser) {
  const db = getDb();
  if (row.template === "invite") {
    const inv = db
      .select({ id: schema.invites.id })
      .from(schema.invites)
      .where(and(eq(schema.invites.email, row.to), eq(schema.invites.kind, "invite"), isNull(schema.invites.usedAt)))
      .get();
    const link = inv && (await refreshLink(inv.id));
    if (!link) return { ok: false, error: "That invite was already accepted or revoked." };
    let ids: string[] = [];
    try {
      ids = JSON.parse(link.row.projectIds);
    } catch {}
    const data = { inviterName: me.name, email: row.to, url: link.url, role: link.row.role, projects: projectNames(ids), expiresDays: INVITE_DAYS };
    return sendTemplate(row.to, "invite", data, undefined, row.id);
  }

  const user = db.select().from(schema.users).where(eq(schema.users.email, row.to.toLowerCase())).get();
  if (user && !user.active) return { ok: false, error: "This person's account is disabled." };
  if (row.template === "reset") {
    if (!user) return { ok: false, error: "This person no longer has an account." };
    const url = await createResetLink(user.id, user.email, me.id);
    return sendTemplate(user.email, "reset", { recipientName: user.name, actorName: me.name, url, expiresHours: RESET_HOURS }, undefined, row.id);
  }
  if (row.template === "digest") {
    if (!user) return { ok: false, error: "This person no longer has an account." };
    const digest = digestFor(user, localNow().date);
    if (!digest) return { ok: false, error: "They have no open tasks now, so there's nothing to send." };
    return sendTemplate(user.email, "digest", digest, undefined, row.id);
  }
  if (row.template === "requester") {
    const r = db.select({ off: schema.requesters.unsubscribedAt }).from(schema.requesters).where(eq(schema.requesters.email, row.to.toLowerCase())).get();
    if (r?.off) return { ok: false, error: "This person has unsubscribed." };
  }
  return sendRendered(row.to, row.template as TemplateId, { subject: row.subject, html: row.html!, text: row.text ?? "" }, undefined, row.id);
}
