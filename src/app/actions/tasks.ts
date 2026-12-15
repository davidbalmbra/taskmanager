"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { publish } from "@/lib/realtime";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canManageProject, canSeeProject, listProjectMembers } from "@/lib/access";
import { canDeleteTask, defaultStatusId, getTaskForUser, isDoneStatus, listStatuses, logActivity } from "@/lib/tasks";
import { deleteUpload, saveUpload } from "@/lib/storage";
import { PRIORITIES } from "@/lib/task-meta";
import { notifyAssigned, notifyComment, notifyStatus } from "@/lib/email/notify";

type Result = { ok?: boolean; error?: string; id?: string };

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

/** Revalidates pages and tells everyone else looking at this project to refresh. */
function refresh(projectId: string, actor?: { id: number; name: string }, text?: string, taskId?: string) {
  if (actor) publish({ scope: "project", projectId, taskId, actorId: actor.id, actorName: actor.name, text });
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/personal", "layout");
  revalidatePath("/dashboard");
}

/** Only people who are (or count as) project members can be assigned. */
function validAssignees(projectId: string, ids: number[]) {
  const allowed = new Set(listProjectMembers(projectId).map((m) => m.id));
  return [...new Set(ids)].filter((id) => allowed.has(id));
}

function files(form: FormData) {
  return form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
}

const createSchema = z.object({
  projectId: z.uuid(),
  title: z.string().trim().min(1, "Give the task a title").max(200),
  description: z.string().max(20000).default(""),
  statusId: z.coerce.number().int().optional(),
  priority: z.enum(PRIORITIES).default("medium"),
  dueDate: z.string().optional(),
});

export async function createTaskAction(form: FormData): Promise<Result> {
  const me = await requireUser();
  const parsed = createSchema.safeParse({
    projectId: form.get("projectId"),
    title: form.get("title"),
    description: form.get("description") ?? "",
    statusId: form.get("statusId") || undefined,
    priority: form.get("priority") || undefined,
    dueDate: form.get("dueDate") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!canSeeProject(me, d.projectId)) return { error: "You can't add tasks to this project." };
  const statusId = d.statusId && listStatuses().some((s) => s.id === d.statusId) ? d.statusId : defaultStatusId();
  const due = d.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : null;
  const assignees = validAssignees(d.projectId, form.getAll("assignees").map(Number));
  const uploads = await Promise.all(files(form).map(saveUpload));

  const db = getDb();
  const taskId = db.transaction((tx) => {
    const t = tx.insert(schema.tasks).values({
      projectId: d.projectId,
      title: d.title,
      description: d.description,
      statusId,
      priority: d.priority,
      dueDate: due,
      createdById: me.id,
      completedAt: isDoneStatus(statusId) ? new Date() : null,
    }).returning({ id: schema.tasks.id }).get();
    if (assignees.length) tx.insert(schema.taskAssignees).values(assignees.map((userId) => ({ taskId: t.id, userId }))).run();
    if (uploads.length) tx.insert(schema.attachments).values(uploads.map((u) => ({ ...u, taskId: t.id, userId: me.id }))).run();
    return t.id;
  });
  logActivity({ projectId: d.projectId, taskId, userId: me.id, type: "task.created" });
  if (assignees.length) after(() => notifyAssigned(me, taskId, assignees));
  refresh(d.projectId, me, `added “${d.title}”`, taskId);
  return { ok: true, id: taskId };
}

const updateSchema = z.object({
  title: z.string().trim().min(1, "Title can't be empty").max(200).optional(),
  description: z.string().max(20000).optional(),
  statusId: z.number().int().nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  dueDate: dateSchema.optional(),
  assigneeIds: z.array(z.number().int()).optional(),
});

export async function updateTaskAction(taskId: string, patch: z.input<typeof updateSchema>): Promise<Result> {
  const me = await requireUser();
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const parsed = updateSchema.safeParse(patch);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const db = getDb();
  const statuses = listStatuses();
  const set: Partial<typeof schema.tasks.$inferInsert> = { updatedAt: new Date() };
  const log = (type: string, data: Record<string, unknown>) => logActivity({ projectId: task.projectId, taskId, userId: me.id, type, data });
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
    after(() => notifyStatus(me, taskId, prev?.name ?? null, next.name));
  }
  if (p.priority !== undefined && p.priority !== task.priority) {
    set.priority = p.priority;
    log("task.priority", { from: task.priority, to: p.priority });
  }
  if (p.dueDate !== undefined && p.dueDate !== task.dueDate) {
    set.dueDate = p.dueDate;
    log("task.due", { from: task.dueDate, to: p.dueDate });
  }
  db.update(schema.tasks).set(set).where(eq(schema.tasks.id, taskId)).run();

  if (p.assigneeIds !== undefined) {
    const next = validAssignees(task.projectId, p.assigneeIds);
    const prev = db.select({ userId: schema.taskAssignees.userId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.taskId, taskId)).all().map((r) => r.userId);
    const added = next.filter((id) => !prev.includes(id));
    const removed = prev.filter((id) => !next.includes(id));
    if (removed.length) db.delete(schema.taskAssignees).where(and(eq(schema.taskAssignees.taskId, taskId), inArray(schema.taskAssignees.userId, removed))).run();
    if (added.length) {
      db.insert(schema.taskAssignees).values(added.map((userId) => ({ taskId, userId }))).run();
      after(() => notifyAssigned(me, taskId, added));
    }
    if (added.length || removed.length) {
      const names = (ids: number[]) =>
        ids.length ? db.select({ name: schema.users.name }).from(schema.users).where(inArray(schema.users.id, ids)).all().map((u) => u.name) : [];
      log("task.assignees", { added: names(added), removed: names(removed) });
    }
  }
  refresh(task.projectId, me, summary, taskId);
  return { ok: true };
}

/** Tick a task done (first "done" status) or reopen it (default status). */
export async function toggleTaskDoneAction(taskId: string): Promise<Result> {
  const me = await requireUser();
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const statuses = listStatuses();
  const done = isDoneStatus(task.statusId);
  const target = done ? defaultStatusId() : statuses.find((s) => s.isDone)?.id;
  if (!target) return { error: "No status is marked as done. An admin can set one in Settings." };
  return updateTaskAction(taskId, { statusId: target });
}

export async function deleteTaskAction(taskId: string): Promise<Result> {
  const me = await requireUser();
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  if (!canDeleteTask(me, task)) return { error: "Only the task's creator or a project admin can delete it." };
  const db = getDb();
  const stored = db.select({ s: schema.attachments.storedName }).from(schema.attachments).where(eq(schema.attachments.taskId, taskId)).all();
  db.delete(schema.tasks).where(eq(schema.tasks.id, taskId)).run();
  await Promise.all(stored.map((r) => deleteUpload(r.s)));
  logActivity({ projectId: task.projectId, userId: me.id, type: "task.deleted", data: { title: task.title } });
  refresh(task.projectId, me, `deleted “${task.title}”`);
  return { ok: true };
}

export async function addCommentAction(taskId: string, form: FormData): Promise<Result> {
  const me = await requireUser();
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const body = String(form.get("body") ?? "").trim().slice(0, 20000);
  const uploads = await Promise.all(files(form).map(saveUpload));
  if (!body && uploads.length === 0) return { error: "Write a comment or attach a file." };
  const db = getDb();
  db.transaction((tx) => {
    const c = tx.insert(schema.comments).values({ taskId, userId: me.id, body }).returning({ id: schema.comments.id }).get();
    if (uploads.length) tx.insert(schema.attachments).values(uploads.map((u) => ({ ...u, taskId, commentId: c.id, userId: me.id }))).run();
  });
  db.update(schema.tasks).set({ updatedAt: new Date() }).where(eq(schema.tasks.id, taskId)).run();
  after(() => notifyComment(me, taskId, body, uploads.length));
  refresh(task.projectId, me, `commented on “${task.title}”`, taskId);
  return { ok: true };
}

export async function editCommentAction(commentId: number, body: string): Promise<Result> {
  const me = await requireUser();
  const db = getDb();
  const c = db.select().from(schema.comments).where(eq(schema.comments.id, commentId)).get();
  if (!c || c.userId !== me.id) return { error: "You can only edit your own comments." };
  const task = getTaskForUser(me, c.taskId);
  if (!task) return { error: "Task not found." };
  const text = body.trim().slice(0, 20000);
  if (!text) return { error: "Comment can't be empty." };
  db.update(schema.comments).set({ body: text, updatedAt: new Date() }).where(eq(schema.comments.id, commentId)).run();
  refresh(task.projectId, me, undefined, task.id);
  return { ok: true };
}

export async function deleteCommentAction(commentId: number): Promise<Result> {
  const me = await requireUser();
  const db = getDb();
  const c = db.select().from(schema.comments).where(eq(schema.comments.id, commentId)).get();
  if (!c) return { ok: true };
  const task = getTaskForUser(me, c.taskId);
  if (!task) return { error: "Task not found." };
  if (c.userId !== me.id && !canManageProject(me, task.projectId)) return { error: "You can't delete this comment." };
  const stored = db.select({ s: schema.attachments.storedName }).from(schema.attachments).where(eq(schema.attachments.commentId, commentId)).all();
  db.delete(schema.attachments).where(eq(schema.attachments.commentId, commentId)).run();
  db.delete(schema.comments).where(eq(schema.comments.id, commentId)).run();
  await Promise.all(stored.map((r) => deleteUpload(r.s)));
  refresh(task.projectId, me, undefined, task.id);
  return { ok: true };
}

export async function uploadAttachmentsAction(taskId: string, form: FormData): Promise<Result> {
  const me = await requireUser();
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const list = files(form);
  if (!list.length) return { error: "Choose a file to upload." };
  let uploads;
  try {
    uploads = await Promise.all(list.map(saveUpload));
  } catch (e) {
    return { error: (e as Error).message };
  }
  getDb().insert(schema.attachments).values(uploads.map((u) => ({ ...u, taskId, userId: me.id }))).run();
  logActivity({ projectId: task.projectId, taskId, userId: me.id, type: "task.attached", data: { files: uploads.map((u) => u.fileName) } });
  refresh(task.projectId, me, `attached files to “${task.title}”`, taskId);
  return { ok: true };
}

export async function deleteAttachmentAction(attachmentId: string): Promise<Result> {
  const me = await requireUser();
  const db = getDb();
  const a = db.select().from(schema.attachments).where(eq(schema.attachments.id, attachmentId)).get();
  if (!a) return { ok: true };
  const task = getTaskForUser(me, a.taskId);
  if (!task) return { error: "Task not found." };
  if (a.userId !== me.id && !canManageProject(me, task.projectId)) return { error: "You can't delete this file." };
  db.delete(schema.attachments).where(eq(schema.attachments.id, attachmentId)).run();
  await deleteUpload(a.storedName);
  logActivity({ projectId: task.projectId, taskId: a.taskId, userId: me.id, type: "task.detached", data: { file: a.fileName } });
  refresh(task.projectId, me, undefined, a.taskId);
  return { ok: true };
}
