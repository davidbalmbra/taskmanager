"use server";

import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canManageProject } from "@/lib/access";
import { defaultStatusId, getTaskForUser, isDoneStatus, listStatuses, logActivity } from "@/lib/tasks";
import { deleteUpload, saveUpload } from "@/lib/storage";
import { PRIORITIES, type Priority } from "@/lib/task-meta";
import { involvedIn, notifyInApp } from "@/lib/notifications";
import { addComment, createTask, deleteTask, refresh, updateTask } from "@/lib/task-ops";
import { z } from "zod";

type Result = { ok?: boolean; error?: string; id?: string };

function files(form: FormData) {
  return form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
}

export async function createTaskAction(form: FormData): Promise<Result> {
  const me = await requireUser();
  const uploads = await Promise.all(files(form).map(saveUpload));
  const r = createTask(me, {
    projectId: String(form.get("projectId") ?? ""),
    title: String(form.get("title") ?? ""),
    description: String(form.get("description") ?? ""),
    statusId: form.get("statusId") ? Number(form.get("statusId")) : undefined,
    priority: (form.get("priority") || undefined) as Priority | undefined,
    startDate: form.get("startDate") ? String(form.get("startDate")) : undefined,
    dueDate: form.get("dueDate") ? String(form.get("dueDate")) : undefined,
    assigneeIds: form.getAll("assignees").map(Number),
    requesterId: form.get("requesterId") ? String(form.get("requesterId")) : null,
  }, uploads);
  if (r.error) await Promise.all(uploads.map((u) => deleteUpload(u.storedName)));
  return r;
}

export async function updateTaskAction(taskId: string, patch: Parameters<typeof updateTask>[2]): Promise<Result> {
  const me = await requireUser();
  return updateTask(me, taskId, patch);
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
  return deleteTask(me, taskId);
}

const bulkSchema = z.object({
  ids: z.array(z.string()).min(1).max(500),
  statusId: z.number().int().optional(),
  /** true = move to the first done status, false = back to the default status. */
  done: z.boolean().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  addAssignee: z.number().int().optional(),
  removeAssignee: z.number().int().optional(),
  clearAssignees: z.boolean().optional(),
});

type BulkResult = { ok?: boolean; error?: string; changed?: number; skipped?: number };

/** Applies one change to many tasks, with the same checks, activity and emails as editing them one by one. */
export async function bulkUpdateTasksAction(input: z.input<typeof bulkSchema>): Promise<BulkResult> {
  const me = await requireUser();
  const parsed = bulkSchema.safeParse(input);
  if (!parsed.success) return { error: "That change isn't valid." };
  const b = parsed.data;
  const statuses = listStatuses();
  const doneTarget = b.done === undefined ? undefined : b.done ? statuses.find((s) => s.isDone)?.id : defaultStatusId();
  if (b.done !== undefined && !doneTarget) return { error: "No status is marked as done. An admin can set one in Settings." };
  const db = getDb();
  const projects = new Set<string>();
  let changed = 0;
  let skipped = 0;
  for (const id of new Set(b.ids)) {
    const patch: Parameters<typeof updateTask>[2] = {};
    if (b.statusId !== undefined) patch.statusId = b.statusId;
    if (doneTarget) patch.statusId = doneTarget;
    if (b.dueDate !== undefined) patch.dueDate = b.dueDate;
    if (b.priority !== undefined) patch.priority = b.priority;
    if (b.addAssignee !== undefined || b.removeAssignee !== undefined || b.clearAssignees) {
      const current = db.select({ u: schema.taskAssignees.userId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.taskId, id)).all().map((r) => r.u);
      let next = b.clearAssignees ? [] : current;
      if (b.addAssignee !== undefined && !next.includes(b.addAssignee)) next = [...next, b.addAssignee];
      if (b.removeAssignee !== undefined) next = next.filter((u) => u !== b.removeAssignee);
      patch.assigneeIds = next;
    }
    const r = updateTask(me, id, patch, { quiet: true });
    if (r.ok && r.projectId) {
      changed++;
      projects.add(r.projectId);
    } else skipped++;
  }
  for (const p of projects) refresh(p, me, `updated ${changed} task${changed === 1 ? "" : "s"}`);
  return { ok: true, changed, skipped };
}

export async function bulkDeleteTasksAction(ids: string[]): Promise<BulkResult> {
  const me = await requireUser();
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) return { error: "Pick between 1 and 500 tasks." };
  const projects = new Set<string>();
  let changed = 0;
  let skipped = 0;
  for (const id of new Set(ids.map(String))) {
    const r = await deleteTask(me, id, { quiet: true });
    if (r.ok && r.projectId) {
      changed++;
      projects.add(r.projectId);
    } else skipped++;
  }
  for (const p of projects) refresh(p, me, `deleted ${changed} task${changed === 1 ? "" : "s"}`);
  return { ok: true, changed, skipped };
}

export async function addCommentAction(taskId: string, form: FormData): Promise<Result> {
  const me = await requireUser();
  if (!getTaskForUser(me, taskId)) return { error: "Task not found." };
  const uploads = await Promise.all(files(form).map(saveUpload));
  return addComment(me, taskId, String(form.get("body") ?? ""), uploads);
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
  notifyInApp(involvedIn(taskId), me, { type: "attached", projectId: task.projectId, taskId, data: { title: task.title, files: uploads.length } });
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
