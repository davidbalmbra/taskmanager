import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "./db";
import { listVisibleProjects, visibleProjectIds } from "./access";
import type { SessionUser } from "./auth";
import { listStatuses } from "./tasks";
import { localNow, timeZone } from "./email/notify";
import { PRIORITIES, type Priority } from "./task-meta";

export { RANGES, type Range } from "./reports-shared";

export type DayPoint = { date: string; created: number; completed: number; open: number };

export type ReportData = {
  days: number;
  from: string;
  to: string;
  projectId: string | null;
  projects: { id: string; name: string; color: string; icon: string }[];
  kpis: {
    created: number;
    completed: number;
    open: number;
    overdue: number;
    /** Median days from creation to completion, for tasks completed in range. */
    cycleDays: number | null;
    /** Share of tasks completed in range that had a due date and met it. */
    onTimeRate: number | null;
  };
  series: DayPoint[];
  byStatus: { id: number; name: string; color: string; count: number }[];
  byPriority: { priority: Priority; count: number }[];
  workload: { userId: number | null; name: string; open: number; overdue: number; completed: number }[];
  projectStats: { id: string; name: string; color: string; icon: string; total: number; open: number; overdue: number; completed: number; done: number }[];
};

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** YYYY-MM-DD of a timestamp in the workspace time zone. */
function dayOf(at: Date, tz: string) {
  return localNow(tz, at).date;
}

export type TaskRow = {
  id: string;
  title: string;
  projectId: string;
  statusId: number | null;
  priority: Priority;
  dueDate: string | null;
  createdAt: Date;
  completedAt: Date | null;
  createdById: number | null;
};

/** Tasks in the user's visible, non-archived team projects (never personal lists). */
export function loadTasks(user: SessionUser, projectId: string | null) {
  const projects = listVisibleProjects(user).filter((p) => !p.archived);
  const ids = projectId ? projects.filter((p) => p.id === projectId).map((p) => p.id) : projects.map((p) => p.id);
  const rows: TaskRow[] = ids.length
    ? getDb()
        .select({
          id: schema.tasks.id,
          title: schema.tasks.title,
          projectId: schema.tasks.projectId,
          statusId: schema.tasks.statusId,
          priority: schema.tasks.priority,
          dueDate: schema.tasks.dueDate,
          createdAt: schema.tasks.createdAt,
          completedAt: schema.tasks.completedAt,
          createdById: schema.tasks.createdById,
        })
        .from(schema.tasks)
        .where(inArray(schema.tasks.projectId, ids))
        .all()
    : [];
  return { projects, ids, rows };
}

export function buildReport(user: SessionUser, days: number, projectId: string | null): ReportData {
  const tz = timeZone();
  const today = localNow(tz).date;
  const from = addDays(today, -(days - 1));
  const statuses = listStatuses();
  const doneIds = new Set(statuses.filter((s) => s.isDone).map((s) => s.id));
  const { projects, ids, rows } = loadTasks(user, projectId);
  const isDone = (t: TaskRow) => t.statusId !== null && doneIds.has(t.statusId);

  const created = new Map<string, number>();
  const completed = new Map<string, number>();
  const createdDay = new Map<string, string>();
  const completedDay = new Map<string, string>();
  for (const t of rows) {
    const c = dayOf(t.createdAt, tz);
    createdDay.set(t.id, c);
    created.set(c, (created.get(c) ?? 0) + 1);
    if (isDone(t) && t.completedAt) {
      const d = dayOf(t.completedAt, tz);
      completedDay.set(t.id, d);
      completed.set(d, (completed.get(d) ?? 0) + 1);
    }
  }

  // Open at the end of each day: created by then and not yet completed by then.
  const series: DayPoint[] = [];
  for (let date = from; date <= today; date = addDays(date, 1)) {
    let open = 0;
    for (const t of rows) {
      if (createdDay.get(t.id)! > date) continue;
      const done = completedDay.get(t.id);
      if (done && done <= date) continue;
      if (isDone(t) && !done) continue; // done without a timestamp: treat as closed
      open++;
    }
    series.push({ date, created: created.get(date) ?? 0, completed: completed.get(date) ?? 0, open });
  }

  const inRange = (d: string | undefined) => !!d && d >= from && d <= today;
  const completedInRange = rows.filter((t) => inRange(completedDay.get(t.id)));
  const openRows = rows.filter((t) => !isDone(t));
  const overdue = (t: TaskRow) => !isDone(t) && !!t.dueDate && t.dueDate < today;

  const cycles = completedInRange
    .map((t) => (t.completedAt!.getTime() - t.createdAt.getTime()) / 86_400_000)
    .sort((a, b) => a - b);
  const median = cycles.length ? cycles[Math.floor((cycles.length - 1) / 2)] : null;
  const withDue = completedInRange.filter((t) => t.dueDate);
  const onTime = withDue.filter((t) => completedDay.get(t.id)! <= t.dueDate!);

  // Assignees, for the workload view.
  const assignees = ids.length
    ? getDb()
        .select({ taskId: schema.taskAssignees.taskId, userId: schema.users.id, name: schema.users.name })
        .from(schema.taskAssignees)
        .innerJoin(schema.users, eq(schema.users.id, schema.taskAssignees.userId))
        .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskAssignees.taskId))
        .where(inArray(schema.tasks.projectId, ids))
        .all()
    : [];
  const byTask = new Map<string, { userId: number; name: string }[]>();
  for (const a of assignees) byTask.set(a.taskId, [...(byTask.get(a.taskId) ?? []), a]);
  const load = new Map<number | null, { userId: number | null; name: string; open: number; overdue: number; completed: number }>();
  const bump = (userId: number | null, name: string, k: "open" | "overdue" | "completed") => {
    const e = load.get(userId) ?? { userId, name, open: 0, overdue: 0, completed: 0 };
    e[k]++;
    load.set(userId, e);
  };
  for (const t of rows) {
    const people = byTask.get(t.id) ?? [{ userId: null as unknown as number, name: "Unassigned" }];
    for (const p of people) {
      if (!isDone(t)) bump(p.userId ?? null, p.name, "open");
      if (overdue(t)) bump(p.userId ?? null, p.name, "overdue");
      if (inRange(completedDay.get(t.id))) bump(p.userId ?? null, p.name, "completed");
    }
  }
  const workload = [...load.values()].sort((a, b) => (a.userId === null ? 1 : b.userId === null ? -1 : b.open - a.open || a.name.localeCompare(b.name)));

  const scoped = projectId ? projects.filter((p) => p.id === projectId) : projects;
  return {
    days,
    from,
    to: today,
    projectId: ids.length === 1 && projectId ? projectId : null,
    projects: projects.map(({ id, name, color, icon }) => ({ id, name, color, icon })),
    kpis: {
      created: rows.filter((t) => inRange(createdDay.get(t.id))).length,
      completed: completedInRange.length,
      open: openRows.length,
      overdue: rows.filter(overdue).length,
      cycleDays: median === null ? null : Math.round(median * 10) / 10,
      onTimeRate: withDue.length ? onTime.length / withDue.length : null,
    },
    series,
    byStatus: statuses.map((s) => ({ id: s.id, name: s.name, color: s.color, count: rows.filter((t) => t.statusId === s.id).length })),
    byPriority: PRIORITIES.map((p) => ({ priority: p, count: openRows.filter((t) => t.priority === p).length })),
    workload,
    projectStats: scoped.map((p) => {
      const mine = rows.filter((t) => t.projectId === p.id);
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        icon: p.icon,
        total: mine.length,
        open: mine.filter((t) => !isDone(t)).length,
        overdue: mine.filter(overdue).length,
        completed: mine.filter((t) => inRange(completedDay.get(t.id))).length,
        done: mine.filter(isDone).length,
      };
    }),
  };
}

/** Rows for the CSV export: every task in scope, with its people and dates. */
export function exportRows(user: SessionUser, projectId: string | null) {
  const tz = timeZone();
  const statuses = new Map(listStatuses().map((s) => [s.id, s]));
  const { projects, ids, rows } = loadTasks(user, projectId);
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const people = new Map<string, string[]>();
  if (ids.length) {
    for (const a of getDb()
      .select({ taskId: schema.taskAssignees.taskId, name: schema.users.name })
      .from(schema.taskAssignees)
      .innerJoin(schema.users, eq(schema.users.id, schema.taskAssignees.userId))
      .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskAssignees.taskId))
      .where(inArray(schema.tasks.projectId, ids))
      .all())
      people.set(a.taskId, [...(people.get(a.taskId) ?? []), a.name]);
  }
  const header = ["Project", "Task", "Status", "Priority", "Assignees", "Due date", "Created", "Completed", "Task ID"];
  const body = rows
    .sort((a, b) => (names.get(a.projectId) ?? "").localeCompare(names.get(b.projectId) ?? "") || a.createdAt.getTime() - b.createdAt.getTime())
    .map((t) => [
      names.get(t.projectId) ?? "",
      t.title,
      t.statusId !== null ? (statuses.get(t.statusId)?.name ?? "") : "",
      t.priority,
      (people.get(t.id) ?? []).join("; "),
      t.dueDate ?? "",
      dayOf(t.createdAt, tz),
      t.completedAt ? dayOf(t.completedAt, tz) : "",
      t.id,
    ]);
  return [header, ...body];
}

export type ActivityItem = {
  id: number;
  type: string;
  data: Record<string, unknown>;
  at: string;
  actor: string | null;
  actorId: number | null;
  taskId: string | null;
  taskTitle: string | null;
  projectId: string;
  projectName: string;
  projectColor: string;
  personal: boolean;
};

/** Latest task activity the user can see, newest first. */
export function recentActivity(user: SessionUser, limit = 12): ActivityItem[] {
  const visible = visibleProjectIds(user);
  const db = getDb();
  const rows = db
    .select({
      id: schema.activity.id,
      type: schema.activity.type,
      data: schema.activity.data,
      at: schema.activity.createdAt,
      actor: schema.users.name,
      actorId: schema.activity.userId,
      taskId: schema.activity.taskId,
      taskTitle: schema.tasks.title,
      projectId: schema.projects.id,
      projectName: schema.projects.name,
      projectColor: schema.projects.color,
      archived: schema.projects.archived,
      owner: schema.projects.personalOwnerId,
    })
    .from(schema.activity)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.activity.projectId))
    .leftJoin(schema.users, eq(schema.users.id, schema.activity.userId))
    .leftJoin(schema.tasks, eq(schema.tasks.id, schema.activity.taskId))
    .where(visible === "all" ? undefined : inArray(schema.activity.projectId, visible.length ? visible : ["-"]))
    .orderBy(desc(schema.activity.id))
    .limit(limit * 4)
    .all();
  return rows
    // Only task events: project events (created, archived, restored…) have no task to show.
    .filter((r) => r.type.startsWith("task.") && (r.taskTitle || r.type === "task.deleted") && !r.archived && (r.owner === null || r.owner === user.id))
    .slice(0, limit)
    .map((r) => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(r.data);
      } catch {}
      return {
        id: r.id,
        type: r.type,
        data,
        at: r.at.toISOString(),
        actor: r.actor,
        actorId: r.actorId,
        taskId: r.taskId,
        taskTitle: r.taskTitle ?? (typeof data.title === "string" ? data.title : null),
        projectId: r.projectId,
        projectName: r.owner ? "Personal" : r.projectName,
        projectColor: r.projectColor,
        personal: r.owner !== null,
      };
    });
}

export type HeatDay = { date: string; count: number };

/**
 * Tasks completed per day for the last `weeks` weeks, in the workspace time zone, across the
 * user's visible team projects. Starts on a Monday so each column is one week.
 */
export function completionHeatmap(user: SessionUser, weeks = 26): { days: HeatDay[]; total: number; max: number } {
  const tz = timeZone();
  const today = localNow(tz).date;
  const [y, m, d] = today.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday = 0
  const from = addDays(today, -(weeks - 1) * 7 - weekday);
  const doneIds = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.id));
  const { rows } = loadTasks(user, null);
  const counts = new Map<string, number>();
  for (const t of rows) {
    if (t.statusId === null || !doneIds.has(t.statusId) || !t.completedAt) continue;
    const day = dayOf(t.completedAt, tz);
    if (day >= from && day <= today) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const days: HeatDay[] = [];
  for (let date = from; date <= today; date = addDays(date, 1)) days.push({ date, count: counts.get(date) ?? 0 });
  const values = days.map((x) => x.count);
  return { days, total: values.reduce((a, b) => a + b, 0), max: Math.max(0, ...values) };
}
