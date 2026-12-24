import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { newPageToken } from "@/lib/db/schema";
import { getSetting, setSetting } from "@/lib/settings";
import { defaultStatusId, listStatuses, logActivity } from "@/lib/tasks";
import { validAssignees } from "@/lib/task-ops";
import { emailReady } from "@/lib/email/send";
import { localNow, notifyAssigned } from "@/lib/email/notify";
import { notifyInApp } from "@/lib/notifications";
import { listProjectMembers } from "@/lib/access";
import { publish } from "@/lib/realtime";
import { PRIORITIES } from "@/lib/task-meta";
import type { saveUpload } from "@/lib/storage";
import type { PersonPage, RequestItem, RequestPageData } from "./request-pages-shared";

/**
 * Request pages: every person in Settings > People has their own page at /r/{token}, with no
 * sign-in. The token is the only key, so everything here starts from it, and the page only ever
 * shows what is meant for them: no comments, team names, project names or team descriptions.
 */

type Person = typeof schema.requesters.$inferSelect;
type Upload = Awaited<ReturnType<typeof saveUpload>>;

const DAY = 86400_000;
const MAX_PER_HOUR = 20;

/** The person behind a page link, or null if the link is wrong, replaced or switched off. */
export function personForPage(token: string): Person | null {
  if (!/^[a-f0-9]{96}$/.test(token)) return null;
  const p = getDb().select().from(schema.requesters).where(eq(schema.requesters.pageToken, token)).get();
  return p?.pageEnabled ? p : null;
}

/** Notes that the page was opened, at most once a minute. */
export function markViewed(p: Person) {
  if (p.pageViewedAt && Date.now() - p.pageViewedAt.getTime() < 60_000) return;
  getDb().update(schema.requesters).set({ pageViewedAt: new Date() }).where(eq(schema.requesters.id, p.id)).run();
}

/** Their tasks. Open tasks in archived projects are hidden, since nobody is working on them. */
function tasksOf(personId: string) {
  return getDb()
    .select({ task: schema.tasks, archived: schema.projects.archived })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .where(eq(schema.tasks.requesterId, personId))
    .orderBy(desc(schema.tasks.createdAt))
    .all()
    .filter((r) => !r.archived || r.task.completedAt)
    .map((r) => r.task);
}

/** Projects holding their tasks, to know which live changes concern them. */
export function projectIdsOf(personId: string) {
  return getDb().selectDistinct({ id: schema.tasks.projectId }).from(schema.tasks).where(eq(schema.tasks.requesterId, personId)).all().map((r) => r.id);
}

export function requestPageData(p: Person): RequestPageData {
  const db = getDb();
  const tasks = tasksOf(p.id);
  const ids = tasks.map((t) => t.id);
  const statuses = listStatuses();
  const open = statuses.filter((s) => !s.isDone);
  const firstDone = statuses.find((s) => s.isDone);
  const startId = defaultStatusId();
  const lite = (s: { name: string; color: string }) => ({ name: s.name, color: s.color });

  const activity = ids.length
    ? db.select().from(schema.activity)
        .where(and(inArray(schema.activity.taskId, ids), inArray(schema.activity.type, ["task.requested", "task.status"])))
        .orderBy(asc(schema.activity.createdAt), asc(schema.activity.id)).all()
    : [];
  // Files they sent with the request: no comment and no team member behind them.
  const files = ids.length
    ? db.select().from(schema.attachments)
        .where(and(inArray(schema.attachments.taskId, ids), isNull(schema.attachments.commentId), isNull(schema.attachments.userId))).all()
    : [];

  const details = new Map<string, string>();
  const history = new Map<string, RequestItem["history"]>();
  for (const a of activity) {
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(a.data);
    } catch {}
    if (a.type === "task.requested") {
      // Only if it's their own words: the task may have been handed to someone else since.
      if (data.person === p.id) details.set(a.taskId!, String(data.details ?? ""));
      continue;
    }
    const s = statuses.find((x) => x.name === data.to);
    const list = history.get(a.taskId!) ?? [];
    list.push({ id: a.id, at: a.createdAt.toISOString(), to: String(data.to ?? ""), color: s?.color ?? "slate", done: s?.isDone ?? false });
    history.set(a.taskId!, list);
  }

  const requests = tasks.map((t): RequestItem => {
    const status = statuses.find((s) => s.id === t.statusId);
    const done = status?.isDone ?? false;
    const end = done ? status! : firstDone;
    const steps = [...open, ...(end ? [end] : [])];
    return {
      id: t.id,
      title: t.title,
      details: details.get(t.id) ?? "",
      files: details.has(t.id) ? files.filter((f) => f.taskId === t.id).map((f) => ({ name: f.fileName, size: f.size })) : [],
      status: status ? lite(status) : { name: "Received", color: "slate" },
      done,
      waiting: !done && (t.statusId === null || t.statusId === startId),
      steps: steps.map(lite),
      step: Math.max(0, steps.findIndex((s) => s.id === t.statusId)),
      priority: t.priority,
      dueDate: t.dueDate,
      createdAt: t.createdAt.toISOString(),
      completedAt: t.completedAt?.toISOString() ?? null,
      history: history.get(t.id) ?? [],
    };
  });

  const took = tasks.filter((t) => t.completedAt).map((t) => Math.max(0, t.completedAt!.getTime() - t.createdAt.getTime()) / DAY).sort((a, b) => a - b);
  const mid = took.length >> 1;
  const typicalDays = took.length ? (took.length % 2 ? took[mid] : (took[mid - 1] + took[mid]) / 2) : null;

  // The last six months, in the app's time zone.
  const month = (d: Date) => localNow(undefined, d).date.slice(0, 7);
  const [y, m] = localNow().date.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 1 - (5 - i), 1)).toISOString().slice(0, 7)).map((key) => ({
    month: key,
    asked: tasks.filter((t) => month(t.createdAt) === key).length,
    done: tasks.filter((t) => t.completedAt && month(t.completedAt) === key).length,
  }));

  return {
    name: p.name,
    email: p.email,
    emailsOn: !p.unsubscribedAt,
    emailReady: emailReady() && getSetting("email.events").requester,
    message: p.pageMessage,
    requests,
    typicalDays,
    months,
  };
}

/* ------------------------------ new requests ------------------------------ */

function openProject(id: string | null) {
  if (!id) return null;
  return getDb().select({ id: schema.projects.id }).from(schema.projects)
    .where(and(eq(schema.projects.id, id), eq(schema.projects.archived, false), isNull(schema.projects.personalOwnerId))).get()?.id ?? null;
}

/**
 * Where a person's new request goes: their own project if set, else the workspace choice. With
 * neither, a "Requests" project is made, so pages work before anyone has set them up.
 */
function targetProject(p: Person) {
  const config = getSetting("requests.config");
  const found = openProject(p.pageProjectId) ?? openProject(config.projectId);
  if (found) return found;
  const db = getDb();
  const made = db.insert(schema.projects)
    .values({ name: "Requests", description: "New requests from people's own pages land here.", color: "cyan", icon: "inbox" })
    .returning({ id: schema.projects.id }).get();
  db.insert(schema.activity).values({ projectId: made.id, userId: null, type: "project.created" }).run();
  setSetting("requests.config", { ...config, projectId: made.id });
  publish({ scope: "workspace", actorId: 0, actorName: p.name });
  return made.id;
}

/** True once someone has sent a lot in the last hour, in case a link gets into the wrong hands. */
export function tooManyRequests(p: Person) {
  return getDb().select({ id: schema.activity.id }).from(schema.activity)
    .innerJoin(schema.tasks, eq(schema.tasks.id, schema.activity.taskId))
    .where(and(eq(schema.tasks.requesterId, p.id), eq(schema.activity.type, "task.requested"), gt(schema.activity.createdAt, new Date(Date.now() - 3600_000))))
    .all().length >= MAX_PER_HOUR;
}

export const requestSchema = z.object({
  title: z.string().trim().min(1, "Tell us what you need").max(200, "Keep the title under 200 characters"),
  details: z.string().trim().max(10000, "That's a lot of detail! Keep it under 10,000 characters"),
  priority: z.enum(PRIORITIES).catch("medium"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
});

export function createRequest(p: Person, d: z.infer<typeof requestSchema>, uploads: Upload[]) {
  const db = getDb();
  const projectId = targetProject(p);
  const { assigneeId } = getSetting("requests.config");
  const assignees = assigneeId ? validAssignees(projectId, [assigneeId]) : [];
  const taskId = db.transaction((tx) => {
    const t = tx.insert(schema.tasks).values({
      projectId,
      title: d.title,
      description: d.details,
      statusId: defaultStatusId(),
      priority: d.priority,
      dueDate: d.dueDate,
      requesterId: p.id,
    }).returning({ id: schema.tasks.id }).get();
    if (assignees.length) tx.insert(schema.taskAssignees).values(assignees.map((userId) => ({ taskId: t.id, userId }))).run();
    if (uploads.length) tx.insert(schema.attachments).values(uploads.map((u) => ({ ...u, taskId: t.id }))).run();
    return t.id;
  });
  // Their own words are kept here, so the team can rewrite the task without changing what they see.
  logActivity({ projectId, taskId, userId: null, type: "task.requested", data: { by: p.name, person: p.id, details: d.details } });
  if (assignees.length) after(() => notifyAssigned({ id: 0, name: p.name, email: p.email, role: "user" }, taskId, assignees));
  notifyInApp(listProjectMembers(projectId).map((m) => m.id), null, { type: "requested", projectId, taskId, data: { title: d.title, by: p.name, excerpt: d.details.slice(0, 200) } });
  publish({ scope: "project", projectId, taskId, actorId: 0, actorName: p.name, text: `requested “${d.title}”` });
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/dashboard");
  return taskId;
}

export function setPageEmails(p: Person, on: boolean) {
  getDb().update(schema.requesters).set({ unsubscribedAt: on ? null : new Date() }).where(eq(schema.requesters.id, p.id)).run();
}

/* ------------------------------ for admins ------------------------------ */

/** Every person's page link and choices. Admins only: a link shows that person's requests from every project. */
export function listPersonPages(): Record<string, PersonPage> {
  const rows = getDb().select().from(schema.requesters).all();
  return Object.fromEntries(rows.map((r) => [r.id, {
    token: r.pageToken ?? resetPageLink(r.id),
    enabled: r.pageEnabled,
    message: r.pageMessage,
    theme: r.pageTheme,
    projectId: openProject(r.pageProjectId),
    viewedAt: r.pageViewedAt?.toISOString() ?? null,
  }]));
}

/** Gives the page a new address; the old one stops working straight away. */
export function resetPageLink(id: string) {
  const token = newPageToken();
  getDb().update(schema.requesters).set({ pageToken: token, pageViewedAt: null }).where(eq(schema.requesters.id, id)).run();
  return token;
}
