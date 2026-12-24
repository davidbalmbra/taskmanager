import "server-only";
import { eq, max } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { getTaskForUser, logActivity } from "@/lib/tasks";
import { refresh, type OpResult } from "@/lib/task-ops";
import { involvedIn, notifyInApp } from "@/lib/notifications";
import { listSubtasks } from "@/lib/subtasks";
import { MAX_SUBTASKS } from "@/lib/task-meta";

/** Changes to a task's tick-list. Anyone who can see the task can make them, like other task edits. */

const titleSchema = z.string().trim().min(1, "Give the subtask a name").max(200, "Subtask names can be up to 200 characters");

/** The subtask and its task, if this person may see it. */
function load(me: SessionUser, id: string) {
  const sub = getDb().select().from(schema.subtasks).where(eq(schema.subtasks.id, id)).get();
  const task = sub && getTaskForUser(me, sub.taskId);
  return sub && task ? { sub, task } : null;
}

function touch(taskId: string) {
  getDb().update(schema.tasks).set({ updatedAt: new Date() }).where(eq(schema.tasks.id, taskId)).run();
}

export function addSubtasks(me: SessionUser, taskId: string, titles: string[]): OpResult {
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const parsed = z.array(titleSchema).min(1).safeParse(titles);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  if (listSubtasks(taskId).length + parsed.data.length > MAX_SUBTASKS) return { error: `A task can have up to ${MAX_SUBTASKS} subtasks.` };
  const last = db.select({ p: max(schema.subtasks.position) }).from(schema.subtasks).where(eq(schema.subtasks.taskId, taskId)).get()?.p ?? -1;
  db.insert(schema.subtasks).values(parsed.data.map((title, i) => ({ taskId, title, position: last + 1 + i, createdById: me.id }))).run();
  touch(taskId);
  logActivity({ projectId: task.projectId, taskId, userId: me.id, type: "task.subtask.added", data: { titles: parsed.data } });
  notifyInApp(involvedIn(taskId), me, { type: "subtasks.added", projectId: task.projectId, taskId, data: { title: task.title, titles: parsed.data } });
  const what = parsed.data.length === 1 ? "a subtask" : `${parsed.data.length} subtasks`;
  refresh(task.projectId, me, `added ${what} to “${task.title}”`, taskId);
  return { ok: true };
}

export function updateSubtask(me: SessionUser, id: string, patch: { title?: string; done?: boolean }): OpResult {
  const found = load(me, id);
  if (!found) return { error: "That subtask no longer exists." };
  const { sub, task } = found;
  const parsed = z.object({ title: titleSchema.optional(), done: z.boolean().optional() }).safeParse(patch);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const set: Partial<typeof schema.subtasks.$inferInsert> = {};
  const { title, done } = parsed.data;
  if (title !== undefined && title !== sub.title) set.title = title;
  if (done !== undefined && done !== sub.done) {
    set.done = done;
    set.completedAt = done ? new Date() : null;
    set.completedById = done ? me.id : null;
  }
  if (!Object.keys(set).length) return { ok: true };
  getDb().update(schema.subtasks).set(set).where(eq(schema.subtasks.id, id)).run();
  touch(task.id);
  const name = title ?? sub.title;
  if (set.title) logActivity({ projectId: task.projectId, taskId: task.id, userId: me.id, type: "task.subtask.renamed", data: { from: sub.title, to: name } });
  if (set.done !== undefined) logActivity({ projectId: task.projectId, taskId: task.id, userId: me.id, type: set.done ? "task.subtask.done" : "task.subtask.reopened", data: { subtask: name } });
  // Ticking each one would be noise, so people only hear when the whole list is done.
  if (set.done && listSubtasks(task.id).every((s) => s.done)) notifyInApp(involvedIn(task.id), me, { type: "subtasks.done", projectId: task.projectId, taskId: task.id, data: { title: task.title } });
  const verb = set.done === undefined ? "renamed" : set.done ? "ticked off" : "reopened";
  refresh(task.projectId, me, `${verb} “${name}” in “${task.title}”`, task.id);
  return { ok: true };
}

export function deleteSubtask(me: SessionUser, id: string): OpResult {
  const found = load(me, id);
  if (!found) return { ok: true };
  const { sub, task } = found;
  getDb().delete(schema.subtasks).where(eq(schema.subtasks.id, id)).run();
  touch(task.id);
  logActivity({ projectId: task.projectId, taskId: task.id, userId: me.id, type: "task.subtask.removed", data: { subtask: sub.title } });
  refresh(task.projectId, me, undefined, task.id);
  return { ok: true };
}

/** Saves a new order. Subtasks missing from `ids` (someone just added one) go after the rest. */
export function reorderSubtasks(me: SessionUser, taskId: string, ids: string[]): OpResult {
  const task = getTaskForUser(me, taskId);
  if (!task) return { error: "Task not found." };
  const current = listSubtasks(taskId).map((s) => s.id);
  const order = [...new Set(ids)].filter((id) => current.includes(id));
  order.push(...current.filter((id) => !order.includes(id)));
  getDb().transaction((tx) => {
    order.forEach((id, position) => tx.update(schema.subtasks).set({ position }).where(eq(schema.subtasks.id, id)).run());
  });
  refresh(task.projectId, me, undefined, taskId);
  return { ok: true };
}
