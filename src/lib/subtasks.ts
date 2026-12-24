import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "./db";

export type Subtask = { id: string; title: string; done: boolean };

/** A task's tick-list, in its saved order. */
export function listSubtasks(taskId: string): Subtask[] {
  return getDb()
    .select({ id: schema.subtasks.id, title: schema.subtasks.title, done: schema.subtasks.done })
    .from(schema.subtasks)
    .where(eq(schema.subtasks.taskId, taskId))
    .orderBy(asc(schema.subtasks.position), asc(schema.subtasks.createdAt))
    .all();
}

/** How far along each task's tick-list is. Tasks without subtasks are left out. */
export function subtaskProgress(taskIds: string[]) {
  const rows = taskIds.length
    ? getDb()
        .select({ taskId: schema.subtasks.taskId, total: sql<number>`count(*)`, done: sql<number>`sum(${schema.subtasks.done})` })
        .from(schema.subtasks)
        .where(inArray(schema.subtasks.taskId, taskIds))
        .groupBy(schema.subtasks.taskId)
        .all()
    : [];
  return new Map(rows.map((r) => [r.taskId, { total: r.total, done: r.done }]));
}
