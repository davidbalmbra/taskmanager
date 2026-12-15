"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { emailReady, sendTemplate } from "@/lib/email/send";
import { INVITE_DAYS, RESET_HOURS, createInvite, createResetLink, refreshLink } from "@/lib/invites";
import type { FormState } from "./auth";

type LinkResult = { ok?: boolean; error?: string; url?: string; emailed?: boolean; emailError?: string };

const inviteSchema = z.object({
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(["admin", "user"]),
  projectIds: z.array(z.uuid()).max(500),
});

/** Names of shared projects among these ids, for the invite email. */
function projectNames(ids: string[]) {
  if (!ids.length) return [];
  return getDb()
    .select({ name: schema.projects.name })
    .from(schema.projects)
    .where(and(inArray(schema.projects.id, ids), isNull(schema.projects.personalOwnerId)))
    .all()
    .map((p) => p.name);
}

async function mailInvite(me: { name: string }, to: string, role: "admin" | "user", ids: string[], url: string) {
  if (!emailReady()) return { emailed: false };
  const r = await sendTemplate(to, "invite", { inviterName: me.name, email: to, url, role, projects: projectNames(ids), expiresDays: INVITE_DAYS });
  return r.ok ? { emailed: true } : { emailed: false, emailError: r.error };
}

/** Admins invite by email; the person picks their own name and password from the link. */
export async function inviteUserAction(input: z.input<typeof inviteSchema>): Promise<LinkResult> {
  const me = await requireAdmin();
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, role, projectIds } = parsed.data;
  const exists = getDb().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).get();
  if (exists) return { error: "Someone with that email already has an account." };
  const { url } = await createInvite({ email, role, projectIds, by: me.id });
  const mail = await mailInvite(me, email, role, projectIds, url);
  revalidatePath("/admin/users");
  return { ok: true, url, ...mail };
}

/** New link for a pending invite (the old one stops working), emailed again when email is on. */
export async function resendInviteAction(id: string, send: boolean): Promise<LinkResult> {
  const me = await requireAdmin();
  const r = await refreshLink(id);
  if (!r || r.row.kind !== "invite") return { error: "That invite no longer exists." };
  let ids: string[] = [];
  try {
    ids = JSON.parse(r.row.projectIds);
  } catch {}
  const mail = send ? await mailInvite(me, r.row.email, r.row.role, ids, r.url) : { emailed: false };
  revalidatePath("/admin/users");
  return { ok: true, url: r.url, ...mail };
}

export async function revokeInviteAction(id: string) {
  await requireAdmin();
  getDb().delete(schema.invites).where(and(eq(schema.invites.id, id), isNull(schema.invites.usedAt))).run();
  revalidatePath("/admin/users");
}

/** Admins never see or set passwords: they send a one-time link instead. */
export async function passwordResetLinkAction(userId: number): Promise<LinkResult> {
  const me = await requireAdmin();
  const user = getDb().select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!user) return { error: "User not found." };
  if (!user.active) return { error: "Enable the account first." };
  const url = await createResetLink(user.id, user.email, me.id);
  let mail: { emailed: boolean; emailError?: string } = { emailed: false };
  if (emailReady()) {
    const r = await sendTemplate(user.email, "reset", { recipientName: user.name, actorName: me.name, url, expiresHours: RESET_HOURS });
    mail = r.ok ? { emailed: true } : { emailed: false, emailError: r.error };
  }
  return { ok: true, url, ...mail };
}

function otherActiveAdmins(userId: number) {
  return getDb()
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.role, "admin"), eq(schema.users.active, true), ne(schema.users.id, userId)))
    .all().length;
}

const updateSchema = z.object({
  id: z.coerce.number().int(),
  name: z.string().trim().min(1, "Enter a name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(["admin", "user"]),
  active: z.enum(["on"]).optional(),
});

export async function updateUserAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, name, email, role } = parsed.data;
  const active = parsed.data.active === "on";
  const db = getDb();

  if ((role !== "admin" || !active) && otherActiveAdmins(id) === 0) {
    return { error: "There must always be at least one active admin." };
  }
  if (id === me.id && !active) return { error: "You can't disable your own account." };
  const clash = db.select({ id: schema.users.id }).from(schema.users)
    .where(and(eq(schema.users.email, email), ne(schema.users.id, id))).get();
  if (clash) return { error: "Another user already has that email." };

  db.update(schema.users)
    .set({ name, email, role, active })
    .where(eq(schema.users.id, id))
    .run();
  // Sign a disabled user out everywhere.
  if (!active) db.delete(schema.sessions).where(eq(schema.sessions.userId, id)).run();
  revalidatePath("/admin/users");
  return { ok: true, message: "Saved." };
}
