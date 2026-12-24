import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/settings";
import { canSeeProject } from "@/lib/access";
import { listMyTasks } from "@/lib/tasks";
import type { SessionUser } from "@/lib/auth";
import { parsePrefs, type NotifyPrefs } from "./config-types";
import { appUrl, emailReady, sendTemplate } from "./send";
import type { TaskRef } from "./templates";

type Kind = keyof NotifyPrefs;

function taskRef(taskId: string): (TaskRef & { projectId: string; createdById: number | null }) | null {
  const row = getDb()
    .select({
      title: schema.tasks.title,
      description: schema.tasks.description,
      priority: schema.tasks.priority,
      dueDate: schema.tasks.dueDate,
      projectId: schema.tasks.projectId,
      createdById: schema.tasks.createdById,
      projectName: schema.projects.name,
      archived: schema.projects.archived,
      statusName: schema.statuses.name,
    })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .leftJoin(schema.statuses, eq(schema.statuses.id, schema.tasks.statusId))
    .where(eq(schema.tasks.id, taskId))
    .get();
  if (!row || row.archived) return null;
  return { ...row, url: `${appUrl()}/projects/${row.projectId}/${taskId}` };
}

/** Active users who want this kind of email and can still see the project. Never the person who acted. */
function recipients(kind: Kind, ids: Iterable<number>, actorId: number, projectId: string) {
  const unique = [...new Set(ids)].filter((id) => id !== actorId);
  if (!unique.length || !getSetting("email.events")[kind] || !emailReady()) return [];
  return getDb()
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role, prefs: schema.users.notifyPrefs })
    .from(schema.users)
    .where(and(inArray(schema.users.id, unique), eq(schema.users.active, true)))
    .all()
    .filter((u) => parsePrefs(u.prefs)[kind] && canSeeProject(u, projectId));
}

function assigneeIds(taskId: string) {
  return getDb().select({ id: schema.taskAssignees.userId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.taskId, taskId)).all().map((r) => r.id);
}

export async function notifyAssigned(actor: SessionUser, taskId: string, userIds: number[]) {
  const t = taskRef(taskId);
  if (!t) return;
  for (const u of recipients("assigned", userIds, actor.id, t.projectId)) {
    await sendTemplate(u.email, "assigned", { recipientName: u.name, actorName: actor.name, task: t });
  }
}

export async function notifyStatus(actor: SessionUser, taskId: string, from: string | null, to: string, done = false) {
  const t = taskRef(taskId);
  if (!t) return;
  await notifyRequester(actor, taskId, from, to, done);
  const ids = [...assigneeIds(taskId), ...(t.createdById ? [t.createdById] : [])];
  for (const u of recipients("status", ids, actor.id, t.projectId)) {
    await sendTemplate(u.email, "status", { recipientName: u.name, actorName: actor.name, task: t, from, to });
  }
}

/** Emails the person who asked for the task, unless they unsubscribed or the workspace turned it off. */
async function notifyRequester(actor: SessionUser, taskId: string, from: string | null, to: string, done: boolean) {
  if (!getSetting("email.events").requester || !emailReady()) return;
  const r = getDb()
    .select({ name: schema.requesters.name, email: schema.requesters.email, token: schema.requesters.unsubscribeToken, off: schema.requesters.unsubscribedAt, pageToken: schema.requesters.pageToken, pageOn: schema.requesters.pageEnabled, bell: schema.statuses.notifyRequester })
    .from(schema.tasks)
    .innerJoin(schema.requesters, eq(schema.requesters.id, schema.tasks.requesterId))
    .leftJoin(schema.statuses, eq(schema.statuses.id, schema.tasks.statusId))
    .where(eq(schema.tasks.id, taskId))
    .get();
  // Only for statuses with the bell on (Settings > Statuses).
  if (!r || !r.bell || r.off || r.email === actor.email.toLowerCase()) return;
  const t = taskRef(taskId);
  if (!t) return;
  await sendTemplate(r.email, "requester", {
    recipientName: r.name,
    actorName: actor.name,
    task: { ...t, url: "", description: "" },
    from,
    to,
    done,
    unsubscribeUrl: `${appUrl()}/unsubscribe/${r.token}`,
    pageUrl: r.pageOn && r.pageToken && appUrl() && getSetting("requests.config").linkInEmails ? `${appUrl()}/r/${r.pageToken}` : undefined,
  });
}

export async function notifyComment(actor: SessionUser, taskId: string, comment: string, files: number) {
  const t = taskRef(taskId);
  if (!t) return;
  const commenters = getDb().selectDistinct({ id: schema.comments.userId }).from(schema.comments).where(eq(schema.comments.taskId, taskId)).all();
  const ids = [...assigneeIds(taskId), ...(t.createdById ? [t.createdById] : []), ...commenters.flatMap((c) => (c.id ? [c.id] : []))];
  for (const u of recipients("comment", ids, actor.id, t.projectId)) {
    await sendTemplate(u.email, "comment", { recipientName: u.name, actorName: actor.name, task: t, comment, files });
  }
}

/* ------------------------------ daily digest ------------------------------ */

export function timeZone() {
  return getSetting("app.timezone") || Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Local date (YYYY-MM-DD) and hour in the workspace time zone. */
export function localNow(tz = timeZone(), at = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** 0 = Sunday … 6 = Saturday, for a YYYY-MM-DD date. */
export function weekday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Builds one user's digest: every open task of theirs, whenever it's due. listMyTasks sorts by
 * due date (undated last), so each group is already soonest first. Returns null with no open tasks.
 */
export function digestFor(user: SessionUser, today: string) {
  const soonUntil = addDays(today, 3);
  const base = appUrl();
  const refs = listMyTasks(user)
    .map((t) => ({ ...t, url: t.personal ? `${base}/personal/${t.id}` : `${base}/projects/${t.projectId}/${t.id}` }));
  if (!refs.length) return null;
  // Repeating tasks whose day has passed and are still open: called out on their own at the top.
  const isMissed = (t: (typeof refs)[number]) => t.repeats && !!t.dueDate && t.dueDate < today;
  const missed = refs.filter(isMissed);
  const overdue = refs.filter((t) => t.dueDate && t.dueDate < today && !isMissed(t));
  const dueToday = refs.filter((t) => t.dueDate === today);
  const soon = refs.filter((t) => t.dueDate && t.dueDate > today && t.dueDate <= soonUntil);
  const later = refs.filter((t) => t.dueDate && t.dueDate > soonUntil);
  const undated = refs.filter((t) => !t.dueDate);
  return { recipientName: user.name, missed, overdue, today: dueToday, soon, later, undated };
}

/** Sends the digest to everyone who wants it. Called by the scheduler once a day. */
export async function sendDigests(today = localNow().date) {
  const users = getDb()
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role, prefs: schema.users.notifyPrefs })
    .from(schema.users)
    .where(eq(schema.users.active, true))
    .all()
    .filter((u) => parsePrefs(u.prefs).digest);
  let sent = 0;
  for (const u of users) {
    const d = digestFor(u, today);
    if (d && (await sendTemplate(u.email, "digest", d)).ok) sent++;
  }
  return sent;
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Checks every few minutes whether today's digest is due. Started once from instrumentation. */
export function startDigestScheduler() {
  if (timer) return;
  const tick = async () => {
    try {
      if (!getSetting("app.setupCompletedAt") || !getSetting("email.events").digest || !emailReady()) return;
      const { date, hour } = localNow();
      if (hour < getSetting("email.digestHour") || getSetting("email.lastDigest") === date) return;
      if (!getSetting("email.digestDays").includes(weekday(date))) return;
      setSetting("email.lastDigest", date); // claim the day first so a slow send can't double up
      const n = await sendDigests(date);
      console.log(`[email] daily digest sent to ${n} people`);
    } catch (e) {
      console.error("[email] digest failed", e);
    }
  };
  timer = setInterval(tick, 5 * 60 * 1000);
  setTimeout(tick, 15 * 1000);
}
