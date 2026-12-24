import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { publish } from "@/lib/realtime";
import { getDb, schema } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { canSeeProject, listProjectMembers } from "@/lib/access";
import { canDeleteTask, defaultStatusId, getTaskForUser, isDoneStatus, listStatuses, logActivity } from "@/lib/tasks";
import { PRIORITIES } from "@/lib/task-meta";
import { deleteUpload } from "@/lib/storage";
import { notifyAssigned, notifyComment, notifyStatus } from "@/lib/email/notify";
import { involvedIn, notifyInApp } from "@/lib/notifications";
import { requesterExists } from "@/lib/requesters";

/**
 * Task changes shared by the app's server actions and the MCP server, so both
 * follow the same rules, write the same activity and send the same emails.
 */

export type OpResult = { ok?: boolean; error?: string; id?: string };
type Upload = { fileName: string; storedName: string; mimeType: string; size: number };

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dates look like 2026-12-31").nullable();

const START_AFTER_DUE = "The start date can't be after the due date.";

/** Revalidates pages and tells everyone else looking at this project to refresh. */
export function refresh(projectId: string, actor?: { id: number; name: string }, text?: string, taskId?: string) {
  if (actor) publish({ scope: "project", projectId, taskId, actorId: actor.id, actorName: actor.name, text });
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/personal", "layout");
  revalidatePath("/dashboard");
}

/** Only people who are (or count as) project members can be assigned. */
export function validAssignees(projectId: string, ids: number[]) {
  const allowed = new Set(listProjectMembers(projectId).map((m) => m.id));
  return [...new Set(ids)].filter((id) => allowed.has(id));
}

export const createSchema = z.object({
  projectId: z.uuid(),
  title: z.string().trim().min(1, "Give the task a title").max(200),
  description: z.string().max(20000).default(""),
  statusId: z.coerce.number().int().optional(),
  priority: z.enum(PRIORITIES).default("medium"),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  assigneeIds: z.array(z.number().int()).default([]),
  requesterId: z.string().nullable().optional(),
});

export function createTask(
  me: SessionUser,
  input: z.input<typeof createSchema>,
  uploads: Upload[] = [],
  opts: { recurrenceId?: string; notify?: boolean; quiet?: boolean } = {},
): OpResult {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!canSeeProject(me, d.projectId)) return { error: "You can't add tasks to this project." };
  const statusId = d.statusId && listStatuses().some((s) => s.id === d.statusId) ? d.statusId : defaultStatusId();
  const due = d.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : null;
  const startsOn = d.startDate && /^\d{4}-\d{2}-\d{2}$/.test(d.startDate) ? d.startDate : null;
  if (startsOn && due && startsOn > due) return { error: START_AFTER_DUE };
  const assignees = validAssignees(d.projectId, d.assigneeIds);
  const requesterId = d.requesterId && requesterExists(d.requesterId) ? d.requesterId : null;

  const db = getDb();
  const taskId = db.transaction((tx) => {
    const t = tx.insert(schema.tasks).values({
      projectId: d.projectId,
      title: d.title,
      description: d.description,
      statusId,
      priority: d.priority,
      startDate: startsOn,
      dueDate: due,
      createdById: me.id,
      completedAt: isDoneStatus(statusId) ? new Date() : null,
      recurrenceId: opts.recurrenceId ?? null,
      requesterId,
    }).returning({ id: schema.tasks.id }).get();
    if (assignees.length) tx.insert(schema.taskAssignees).values(assignees.map((userId) => ({ taskId: t.id, userId }))).run();
    if (uploads.length) tx.insert(schema.attachments).values(uploads.map((u) => ({ ...u, taskId: t.id, userId: me.id }))).run();
    return t.id;
  });
  logActivity({ projectId: d.projectId, taskId, userId: me.id, type: "task.created", data: opts.recurrenceId ? { repeat: true } : undefined });
  if (assignees.length && opts.notify !== false) {
    after(() => notifyAssigned(me, taskId, assignees));
    notifyInApp(assignees, me, { type: "assigned", projectId: d.projectId, taskId, data: { title: d.title } });
  }
  if (!opts.quiet) refresh(d.projectId, me, `added “${d.title}”`, taskId);
  return { ok: true, id: taskId };
}

export const updateSchema = z.object({
  title: z.string().trim().min(1, "Title can't be empty").max(200).optional(),
  description: z.string().max(20000).optional(),
  statusId: z.number().int().nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  startDate: dateSchema.optional(),
  dueDate: dateSchema.optional(),
  assigneeIds: z.array(z.number().int()).optional(),
  requesterId: z.string().nullable().optional(),
});

export function updateTask(me: SessionUser, taskId: string, patch: z.input<typeof updateSchema>, opts: { quiet?: boolean } = {}): OpResult & { projectId?: string } {
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const parsed = updateSchema.safeParse(patch);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const db = getDb();
  const due = p.dueDate === undefined ? task.dueDate : p.dueDate;
  let startsOn = p.startDate === undefined ? task.startDate : p.startDate;
  if (startsOn && due && startsOn > due) {
    if (p.startDate) return { error: START_AFTER_DUE };
    // Only the due date moved, to before the start: bring the start along.
    startsOn = due;
  }
  if (task.recurrenceId && due && due !== task.dueDate) {
    const clash = db.select({ id: schema.tasks.id }).from(schema.tasks)
      .where(and(eq(schema.tasks.recurrenceId, task.recurrenceId), eq(schema.tasks.dueDate, due), ne(schema.tasks.id, taskId))).get();
    if (clash) return { error: "This repeating task already has a copy due that day." };
  }
  const statuses = listStatuses();
  const set: Partial<typeof schema.tasks.$inferInsert> = { updatedAt: new Date() };
  const log = (type: string, data: Record<string, unknown>) => logActivity({ projectId: task.projectId, taskId, userId: me.id, type, data });
  // Sent once everything is saved, to the people who were on the task before this change.
  const involved = involvedIn(taskId);
  const title = p.title ?? task.title;
  const notices: Parameters<typeof notifyInApp>[2][] = [];
  const notice = (type: (typeof notices)[number]["type"], data: (typeof notices)[number]["data"]) => notices.push({ type, projectId: task.projectId, taskId, data: { title, ...data } });
  let summary = `updated “${p.title ?? task.title}”`;

  if (p.title !== undefined && p.title !== task.title) {
    set.title = p.title;
    log("task.renamed", { from: task.title, to: p.title });
  }
  if (p.description !== undefined && p.description !== task.description) {
    set.description = p.description;
    log("task.description", {});
  }
  if (p.statusId !== undefined && p.statusId !== task.statusId) {
    const next = statuses.find((s) => s.id === p.statusId);
    if (!next) return { error: "Unknown status." };
    const prev = statuses.find((s) => s.id === task.statusId);
    set.statusId = next.id;
    set.completedAt = next.isDone ? (task.completedAt ?? new Date()) : null;
    log("task.status", { from: prev?.name ?? null, to: next.name });
    summary = `moved “${p.title ?? task.title}” to ${next.name}`;
    notice("status", { from: prev?.name ?? null, to: next.name, done: next.isDone });
    after(() => notifyStatus(me, taskId, prev?.name ?? null, next.name, next.isDone));
  }
  if (p.priority !== undefined && p.priority !== task.priority) {
    set.priority = p.priority;
    log("task.priority", { from: task.priority, to: p.priority });
    notice("priority", { from: task.priority, to: p.priority });
  }
  if (startsOn !== task.startDate) {
    set.startDate = startsOn;
    log("task.start", { from: task.startDate, to: startsOn });
  }
  if (p.dueDate !== undefined && p.dueDate !== task.dueDate) {
    // A repeating schedule has at most one task per day (a unique index), so don't stack two.
    const twin =
      task.recurrenceId && p.dueDate
        ? db.select({ id: schema.tasks.id }).from(schema.tasks).where(and(eq(schema.tasks.recurrenceId, task.recurrenceId), eq(schema.tasks.dueDate, p.dueDate))).get()
        : undefined;
    if (twin) return { error: "This repeating task already has a copy on that day." };
    set.dueDate = p.dueDate;
    log("task.due", { from: task.dueDate, to: p.dueDate });
    notice("due", { from: task.dueDate, to: p.dueDate });
  }
  if (p.requesterId !== undefined && p.requesterId !== task.requesterId) {
    const next = p.requesterId ? db.select({ name: schema.requesters.name }).from(schema.requesters).where(eq(schema.requesters.id, p.requesterId)).get() : null;
    if (p.requesterId && !next) return { error: "That requester no longer exists." };
    set.requesterId = p.requesterId;
    log("task.requester", { to: next?.name ?? null });
  }
  db.update(schema.tasks).set(set).where(eq(schema.tasks.id, taskId)).run();
  for (const n of notices) notifyInApp(involved, me, n);

  if (p.assigneeIds !== undefined) {
    const next = validAssignees(task.projectId, p.assigneeIds);
    const prev = db.select({ userId: schema.taskAssignees.userId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.taskId, taskId)).all().map((r) => r.userId);
    const added = next.filter((id) => !prev.includes(id));
    const removed = prev.filter((id) => !next.includes(id));
    if (removed.length) db.delete(schema.taskAssignees).where(and(eq(schema.taskAssignees.taskId, taskId), inArray(schema.taskAssignees.userId, removed))).run();
    if (added.length) {
      db.insert(schema.taskAssignees).values(added.map((userId) => ({ taskId, userId }))).run();
      after(() => notifyAssigned(me, taskId, added));
      notifyInApp(added, me, { type: "assigned", projectId: task.projectId, taskId, data: { title } });
    }
    notifyInApp(removed, me, { type: "unassigned", projectId: task.projectId, taskId, data: { title } });
    if (added.length || removed.length) {
      const names = (ids: number[]) =>
        ids.length ? db.select({ name: schema.users.name }).from(schema.users).where(inArray(schema.users.id, ids)).all().map((u) => u.name) : [];
      log("task.assignees", { added: names(added), removed: names(removed) });
    }
  }
  // Bulk edits refresh once at the end instead of once per task.
  if (!opts.quiet) refresh(task.projectId, me, summary, taskId);
  return { ok: true, projectId: task.projectId };
}

export function addComment(me: SessionUser, taskId: string, rawBody: string, uploads: Upload[] = []): OpResult {
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const body = rawBody.trim().slice(0, 20000);
  if (!body && uploads.length === 0) return { error: "Write a comment or attach a file." };
  const db = getDb();
  const id = db.transaction((tx) => {
    const c = tx.insert(schema.comments).values({ taskId, userId: me.id, body }).returning({ id: schema.comments.id }).get();
    if (uploads.length) tx.insert(schema.attachments).values(uploads.map((u) => ({ ...u, taskId, commentId: c.id, userId: me.id }))).run();
    return c.id;
  });
  db.update(schema.tasks).set({ updatedAt: new Date() }).where(eq(schema.tasks.id, taskId)).run();
  after(() => notifyComment(me, taskId, body, uploads.length));
  notifyInApp(involvedIn(taskId, { commenters: true }), me, {
    type: "comment",
    projectId: task.projectId,
    taskId,
    data: { title: task.title, excerpt: body.slice(0, 200), files: uploads.length },
  });
  refresh(task.projectId, me, `commented on “${task.title}”`, taskId);
  return { ok: true, id: String(id) };
}

/** Deletes a task with its comments and files, if the person may (creator or project admin). */
export async function deleteTask(me: SessionUser, taskId: string, opts: { quiet?: boolean } = {}): Promise<OpResult & { projectId?: string }> {
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  if (!canDeleteTask(me, task)) return { error: "Only the task's creator or a project admin can delete it." };
  const db = getDb();
  const stored = db.select({ s: schema.attachments.storedName }).from(schema.attachments).where(eq(schema.attachments.taskId, taskId)).all();
  const involved = involvedIn(taskId);
  db.delete(schema.tasks).where(eq(schema.tasks.id, taskId)).run();
  await Promise.all(stored.map((r) => deleteUpload(r.s)));
  logActivity({ projectId: task.projectId, userId: me.id, type: "task.deleted", data: { title: task.title } });
  notifyInApp(involved, me, { type: "deleted", projectId: task.projectId, data: { title: task.title } });
  if (!opts.quiet) refresh(task.projectId, me, `deleted “${task.title}”`);
  return { ok: true, projectId: task.projectId };
}
