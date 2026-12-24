import "server-only";
import { describeDays } from "./recurring-shared";
import { localNow } from "./email/notify";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { getDb, schema } from "./db";
import { listSubtasks, subtaskProgress } from "./subtasks";
import { canManageProject, canSeeProject, visibleProjectIds } from "./access";
import type { SessionUser } from "./auth";

export function listStatuses() {
  return getDb().select().from(schema.statuses).orderBy(asc(schema.statuses.position), asc(schema.statuses.id)).all();
}

export function defaultStatusId() {
  const all = listStatuses();
  return (all.find((s) => s.isDefault) ?? all.find((s) => !s.isDone) ?? all[0])?.id ?? null;
}

export function isDoneStatus(statusId: number | null) {
  if (!statusId) return false;
  return Boolean(getDb().select({ d: schema.statuses.isDone }).from(schema.statuses).where(eq(schema.statuses.id, statusId)).get()?.d);
}

export function logActivity(entry: { projectId: string; taskId?: string | null; userId: number | null; type: string; data?: Record<string, unknown> }) {
  getDb()
    .insert(schema.activity)
    .values({ ...entry, taskId: entry.taskId ?? null, data: JSON.stringify(entry.data ?? {}) })
    .run();
}

export type TaskListItem = {
  id: string;
  title: string;
  /** Name of the person who requested it, if anyone. */
  requesterName: string | null;
  statusId: number | null;
  priority: "low" | "medium" | "high" | "urgent";
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  completedAt: string | null;
  assigneeIds: number[];
  commentCount: number;
  attachmentCount: number;
  /** Size of the tick-list inside the task, and how much of it is ticked. */
  subtaskCount: number;
  subtaskDone: number;
  /** Made by a repeating schedule that still exists. */
  repeats: boolean;
  /** A repeating task that wasn't done on its day (done later, or still open). */
  late: boolean;
};

/** Whether a repeating task missed its day. Dates are in the app's time zone. */
export function isLate(t: { recurrenceId: string | null; dueDate: string | null; completedAt: Date | null }, today = localNow().date) {
  if (!t.recurrenceId || !t.dueDate) return false;
  const doneDay = t.completedAt ? localNow(undefined, t.completedAt).date : today;
  return doneDay > t.dueDate;
}

export function listProjectTasks(projectId: string): TaskListItem[] {
  const db = getDb();
  const rows = db.select().from(schema.tasks).where(eq(schema.tasks.projectId, projectId)).orderBy(desc(schema.tasks.createdAt)).all();
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const assignees = db.select().from(schema.taskAssignees).where(inArray(schema.taskAssignees.taskId, ids)).all();
  const comments = db.select({ taskId: schema.comments.taskId }).from(schema.comments).where(inArray(schema.comments.taskId, ids)).all();
  const files = db.select({ taskId: schema.attachments.taskId }).from(schema.attachments).where(inArray(schema.attachments.taskId, ids)).all();
  const countBy = (list: { taskId: string }[]) => list.reduce<Record<string, number>>((m, r) => ((m[r.taskId] = (m[r.taskId] ?? 0) + 1), m), {});
  const c = countBy(comments);
  const f = countBy(files);
  const progress = subtaskProgress(ids);
  const today = localNow().date;
  const reqIds = [...new Set(rows.flatMap((r) => (r.requesterId ? [r.requesterId] : [])))];
  const reqNames = new Map(
    reqIds.length ? db.select({ id: schema.requesters.id, name: schema.requesters.name }).from(schema.requesters).where(inArray(schema.requesters.id, reqIds)).all().map((r) => [r.id, r.name]) : [],
  );
  return rows.map((t) => ({
    id: t.id,
    title: t.title,
    requesterName: t.requesterId ? (reqNames.get(t.requesterId) ?? null) : null,
    statusId: t.statusId,
    priority: t.priority,
    startDate: t.startDate,
    dueDate: t.dueDate,
    createdAt: t.createdAt.toISOString(),
    completedAt: t.completedAt?.toISOString() ?? null,
    assigneeIds: assignees.filter((a) => a.taskId === t.id).map((a) => a.userId),
    commentCount: c[t.id] ?? 0,
    attachmentCount: f[t.id] ?? 0,
    subtaskCount: progress.get(t.id)?.total ?? 0,
    subtaskDone: progress.get(t.id)?.done ?? 0,
    repeats: t.recurrenceId != null,
    late: isLate(t, today),
  }));
}

/** Loads a task and checks the user may see it. Returns null if not. */
export function getTaskForUser(user: SessionUser, taskId: string) {
  const task = getDb().select().from(schema.tasks).where(eq(schema.tasks.id, taskId)).get();
  if (!task || !canSeeProject(user, task.projectId)) return null;
  return task;
}

export function canDeleteTask(user: SessionUser, task: { projectId: string; createdById: number | null }) {
  return task.createdById === user.id || canManageProject(user, task.projectId);
}

export type TaskDetail = NonNullable<ReturnType<typeof getTaskDetail>>;

export function getTaskDetail(user: SessionUser, taskId: string) {
  const task = getTaskForUser(user, taskId);
  if (!task) return null;
  const db = getDb();
  const author = (id: number | null) =>
    id ? db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, id)).get() ?? null : null;

  const comments = db
    .select({ id: schema.comments.id, body: schema.comments.body, createdAt: schema.comments.createdAt, updatedAt: schema.comments.updatedAt, userId: schema.comments.userId, userName: schema.users.name })
    .from(schema.comments)
    .leftJoin(schema.users, eq(schema.comments.userId, schema.users.id))
    .where(eq(schema.comments.taskId, taskId))
    .orderBy(asc(schema.comments.createdAt), asc(schema.comments.id))
    .all();
  const attachments = db
    .select({ id: schema.attachments.id, fileName: schema.attachments.fileName, mimeType: schema.attachments.mimeType, size: schema.attachments.size, commentId: schema.attachments.commentId, userId: schema.attachments.userId, userName: schema.users.name, createdAt: schema.attachments.createdAt })
    .from(schema.attachments)
    .leftJoin(schema.users, eq(schema.attachments.userId, schema.users.id))
    .where(eq(schema.attachments.taskId, taskId))
    .orderBy(asc(schema.attachments.createdAt))
    .all();
  const activity = db
    .select({ id: schema.activity.id, type: schema.activity.type, data: schema.activity.data, createdAt: schema.activity.createdAt, userName: schema.users.name })
    .from(schema.activity)
    .leftJoin(schema.users, eq(schema.activity.userId, schema.users.id))
    .where(and(eq(schema.activity.taskId, taskId)))
    .orderBy(asc(schema.activity.createdAt), asc(schema.activity.id))
    .all();
  const assigneeIds = db.select({ userId: schema.taskAssignees.userId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.taskId, taskId)).all().map((r) => r.userId);

  const rec = task.recurrenceId
    ? db.select({ days: schema.recurrences.days, endDate: schema.recurrences.endDate, paused: schema.recurrences.paused, waitForDone: schema.recurrences.waitForDone }).from(schema.recurrences).where(eq(schema.recurrences.id, task.recurrenceId)).get()
    : undefined;
  let recDays: number[] = [];
  try {
    recDays = rec ? JSON.parse(rec.days) : [];
  } catch {}

  return {
    id: task.id,
    projectId: task.projectId,
    title: task.title,
    repeat: rec ? { summary: describeDays(recDays), endDate: rec.endDate, paused: rec.paused, waitForDone: rec.waitForDone } : null,
    late: isLate(task),
    description: task.description,
    statusId: task.statusId,
    priority: task.priority,
    startDate: task.startDate,
    dueDate: task.dueDate,
    assigneeIds,
    requesterId: task.requesterId,
    requester: task.requesterId
      ? (db.select({ id: schema.requesters.id, name: schema.requesters.name, email: schema.requesters.email, unsubscribedAt: schema.requesters.unsubscribedAt }).from(schema.requesters).where(eq(schema.requesters.id, task.requesterId)).get() ?? null)
      : null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: (task.updatedAt ?? task.createdAt).toISOString(),
    completedAt: task.completedAt?.toISOString() ?? null,
    createdBy: author(task.createdById),
    canDelete: canDeleteTask(user, task),
    subtasks: listSubtasks(taskId),
    comments: comments.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt?.toISOString() ?? null,
      canEdit: c.userId === user.id,
      canDelete: c.userId === user.id || canManageProject(user, task.projectId),
    })),
    attachments: attachments.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
      canDelete: a.userId === user.id || canManageProject(user, task.projectId),
    })),
    activity: activity.map((a) => ({ ...a, data: JSON.parse(a.data) as Record<string, unknown>, createdAt: a.createdAt.toISOString() })),
  };
}

export type MyTask = {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  /** True for tasks on the user's own personal list. */
  personal: boolean;
  statusId: number | null;
  priority: TaskListItem["priority"];
  dueDate: string | null;
  /** Made by a repeating schedule. */
  repeats: boolean;
  requesterName: string | null;
  subtaskCount: number;
  subtaskDone: number;
};

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;

/**
 * Open tasks assigned to the user, plus everything open on their personal list.
 * Projects they can't see and archived projects are skipped.
 * Sorted by due date (soonest first, no date last), then priority, then oldest first.
 */
export function listMyTasks(user: SessionUser): MyTask[] {
  const db = getDb();
  const doneIds = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.id));
  const visible = visibleProjectIds(user);
  const assigned = db.select({ id: schema.taskAssignees.taskId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.userId, user.id));
  const rows = db
    .select({
      id: schema.tasks.id,
      title: schema.tasks.title,
      projectId: schema.tasks.projectId,
      projectName: schema.projects.name,
      projectColor: schema.projects.color,
      owner: schema.projects.personalOwnerId,
      archived: schema.projects.archived,
      statusId: schema.tasks.statusId,
      priority: schema.tasks.priority,
      dueDate: schema.tasks.dueDate,
      recurrenceId: schema.tasks.recurrenceId,
      createdAt: schema.tasks.createdAt,
      requesterName: schema.requesters.name,
    })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .leftJoin(schema.requesters, eq(schema.requesters.id, schema.tasks.requesterId))
    .where(or(eq(schema.projects.personalOwnerId, user.id), inArray(schema.tasks.id, assigned)))
    .all()
    .filter(
      (t) =>
        !t.archived &&
        !(t.statusId && doneIds.has(t.statusId)) &&
        (t.owner === user.id || (t.owner === null && (visible === "all" || visible.includes(t.projectId)))),
    );
  rows.sort(
    (a, b) =>
      (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99") ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const progress = subtaskProgress(rows.map((t) => t.id));
  return rows.map((t) => ({
    id: t.id,
    title: t.title,
    projectId: t.projectId,
    projectName: t.owner ? "Personal" : t.projectName,
    projectColor: t.projectColor,
    personal: t.owner !== null,
    statusId: t.statusId,
    priority: t.priority,
    dueDate: t.dueDate,
    repeats: t.recurrenceId != null,
    requesterName: t.requesterName,
    subtaskCount: progress.get(t.id)?.total ?? 0,
    subtaskDone: progress.get(t.id)?.done ?? 0,
  }));
}

/** Open (not done) task counts per project, for the sidebar badges. */
export function openTaskCounts(projectIds: string[]): Record<string, number> {
  if (!projectIds.length) return {};
  const doneIds = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.id));
  const rows = getDb()
    .select({ projectId: schema.tasks.projectId, statusId: schema.tasks.statusId })
    .from(schema.tasks)
    .where(inArray(schema.tasks.projectId, projectIds))
    .all();
  const counts: Record<string, number> = {};
  for (const r of rows) {
    if (r.statusId !== null && doneIds.has(r.statusId)) continue;
    counts[r.projectId] = (counts[r.projectId] ?? 0) + 1;
  }
  return counts;
}
