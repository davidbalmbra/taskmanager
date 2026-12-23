import "server-only";
import { and, asc, eq, gte, inArray, isNotNull, like } from "drizzle-orm";
import { getDb, schema } from "./db";
import { listVisibleProjects } from "./access";
import type { SessionUser } from "./auth";
import { listStatuses } from "./tasks";
import { timeZone } from "./email/notify";
import { addDays, loadTasks, type ActivityItem, type TaskRow } from "./reports";
import { ACTIONS, type ActionCounts, type ActionKey } from "./reports-shared";
import { PRIORITIES, type Priority } from "./task-meta";

/** Admins can open anyone's report; everyone else only their own. */
export function canSeeUserReport(viewer: SessionUser, userId: number) {
  return viewer.role === "admin" || viewer.id === userId;
}

const HEAT_WEEKS = 26;
const DAY = 86_400_000;

/** Turns timestamps into the workspace's calendar day, weekday (Monday = 0) and hour. One formatter, reused. */
function localClock(tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  return (at: Date) => {
    const p: Record<string, string> = {};
    for (const x of f.formatToParts(at)) p[x.type] = x.value;
    const date = `${p.year}-${p.month}-${p.day}`;
    return { date, hour: Number(p.hour), weekday: weekdayOf(date) };
  };
}

/** Monday = 0 … Sunday = 6. */
const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

type Event = {
  id: number;
  userId: number;
  kind: ActionKey;
  type: string;
  data: Record<string, unknown>;
  at: Date;
  date: string;
  hour: number;
  weekday: number;
  taskId: string | null;
  projectId: string;
};

function parse(json: string): Record<string, unknown> {
  try {
    const v = JSON.parse(json);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** Everything people did in these projects since a day: logged task changes plus comments, oldest first. */
function loadEvents(ids: string[], since: string, tz: string, userId?: number): Event[] {
  if (!ids.length) return [];
  const db = getDb();
  const clock = localClock(tz);
  // A day of slack covers every time zone; the exact cut is on the local date below.
  const from = new Date(new Date(`${since}T00:00:00Z`).getTime() - DAY);
  const doneNames = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.name));
  const kindOf = (type: string, data: Record<string, unknown>): ActionKey =>
    type === "task.created" ? "added" : type === "task.status" ? (doneNames.has(String(data.to)) ? "done" : "moved") : "edits";

  const logged = db
    .select({
      id: schema.activity.id,
      userId: schema.activity.userId,
      type: schema.activity.type,
      data: schema.activity.data,
      at: schema.activity.createdAt,
      taskId: schema.activity.taskId,
      projectId: schema.activity.projectId,
    })
    .from(schema.activity)
    .where(
      and(
        inArray(schema.activity.projectId, ids),
        userId === undefined ? isNotNull(schema.activity.userId) : eq(schema.activity.userId, userId),
        gte(schema.activity.createdAt, from),
        like(schema.activity.type, "task.%"),
      ),
    )
    .all();
  const comments = db
    .select({ id: schema.comments.id, userId: schema.comments.userId, at: schema.comments.createdAt, taskId: schema.comments.taskId, projectId: schema.tasks.projectId })
    .from(schema.comments)
    .innerJoin(schema.tasks, eq(schema.tasks.id, schema.comments.taskId))
    .where(
      and(
        inArray(schema.tasks.projectId, ids),
        userId === undefined ? isNotNull(schema.comments.userId) : eq(schema.comments.userId, userId),
        gte(schema.comments.createdAt, from),
      ),
    )
    .all();

  const events: Event[] = [];
  for (const r of logged) {
    const data = parse(r.data);
    // Repeating tasks are made by the schedule, not by the person who set it up.
    if (r.type === "task.created" && data.repeat) continue;
    events.push({ id: r.id, userId: r.userId!, kind: kindOf(r.type, data), type: r.type, data, at: r.at, ...clock(r.at), taskId: r.taskId, projectId: r.projectId! });
  }
  // Negative ids keep comments apart from activity rows in one list.
  for (const c of comments) events.push({ id: -c.id, userId: c.userId!, kind: "comments", type: "comment", data: {}, at: c.at, ...clock(c.at), taskId: c.taskId, projectId: c.projectId });
  return events.filter((e) => e.date >= since).sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id);
}

type Work = { task: TaskRow; startedAt: Date; done: boolean; completedDay: string | null; people: number[]; credit: number[] };

/**
 * Tasks with the people on them. A finished task counts for its assignees, or, when nobody was
 * assigned, for whoever finished it.
 */
function loadWork(viewer: SessionUser, projectId: string | null, tz: string) {
  const { ids, rows } = loadTasks(viewer, projectId);
  const db = getDb();
  const clock = localClock(tz);
  const doneIds = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.id));
  const people = new Map<string, number[]>();
  const closes = new Map<string, { userId: number | null; at: Date }[]>();
  // When each task was really added. tasks.created_at can't be used: any later change to a task
  // overwrites it, because schema.tasks.updatedAt maps to the same column.
  const added = new Map<string, Date>();
  if (ids.length) {
    for (const a of db
      .select({ taskId: schema.taskAssignees.taskId, userId: schema.taskAssignees.userId })
      .from(schema.taskAssignees)
      .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskAssignees.taskId))
      .where(inArray(schema.tasks.projectId, ids))
      .all())
      people.set(a.taskId, [...(people.get(a.taskId) ?? []), a.userId]);
    for (const e of db
      .select({ taskId: schema.activity.taskId, type: schema.activity.type, userId: schema.activity.userId, at: schema.activity.createdAt })
      .from(schema.activity)
      .where(and(inArray(schema.activity.projectId, ids), inArray(schema.activity.type, ["task.created", "task.status"]), isNotNull(schema.activity.taskId)))
      .orderBy(asc(schema.activity.id))
      .all()) {
      if (e.type === "task.created") added.set(e.taskId!, e.at);
      else closes.set(e.taskId!, [...(closes.get(e.taskId!) ?? []), e]);
    }
  }
  /** Who made the status change that completed it (logged within moments), or its creator if it was added as done. */
  const finisher = (t: TaskRow) => {
    const at = t.completedAt!.getTime();
    const hit = (closes.get(t.id) ?? []).find((c) => Math.abs(c.at.getTime() - at) <= 2000);
    if (hit) return hit.userId;
    return Math.abs((added.get(t.id) ?? t.createdAt).getTime() - at) <= 2000 ? t.createdById : null;
  };
  const work: Work[] = rows.map((task) => {
    const done = task.statusId !== null && doneIds.has(task.statusId);
    const completedDay = done && task.completedAt ? clock(task.completedAt).date : null;
    const on = people.get(task.id) ?? [];
    const by = completedDay && !on.length ? finisher(task) : null;
    return { task, startedAt: added.get(task.id) ?? task.createdAt, done, completedDay, people: on, credit: on.length ? on : by !== null ? [by] : [] };
  });
  return { ids, work };
}

const noCounts = (): ActionCounts => ({ added: 0, done: 0, comments: 0, moved: 0, edits: 0 });

function median(values: number[]) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return Math.round(s[Math.floor((s.length - 1) / 2)] * 10) / 10;
}

const daysToFinish = (w: Work) => (w.task.completedAt!.getTime() - w.startedAt.getTime()) / DAY;

function eachDay(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Runs of days with any activity. Quiet weekends don't break a run, and today only counts once it has some. */
function streaks(active: Set<string>, from: string, today: string) {
  let run = 0;
  let best = 0;
  for (const d of eachDay(from, today)) {
    if (active.has(d)) best = Math.max(best, ++run);
    else if (weekdayOf(d) < 5 && d !== today) run = 0;
  }
  return { current: run, best };
}

// ---------------------------------------------------------------------------------------------

export type PersonSummary = {
  id: number;
  name: string;
  email: string;
  admin: boolean;
  active: boolean;
  actions: number;
  completed: number;
  open: number;
  overdue: number;
  lastActive: string | null;
  /** Actions per day (or per week for the longest range), oldest first. */
  spark: number[];
};

export type PeopleReport = { days: number; projectId: string | null; projects: ReportProject[]; people: PersonSummary[] };
export type ReportProject = { id: string; name: string; color: string; icon: string };

const activeProjects = (viewer: SessionUser): ReportProject[] =>
  listVisibleProjects(viewer)
    .filter((p) => !p.archived)
    .map(({ id, name, color, icon }) => ({ id, name, color, icon }));

/** Everyone's headline numbers, busiest first. For admins. */
export function buildPeopleReport(viewer: SessionUser, days: number, projectId: string | null): PeopleReport {
  const tz = timeZone();
  const today = localClock(tz)(new Date()).date;
  const from = addDays(today, -(days - 1));
  const { ids, work } = loadWork(viewer, projectId, tz);
  // Reach back further than the range so "last active" is right for quiet people too.
  const events = loadEvents(ids, addDays(today, -HEAT_WEEKS * 7), tz);
  const users = getDb().select().from(schema.users).orderBy(asc(schema.users.name)).all();
  const dates = eachDay(from, today);
  const step = days > 30 ? 7 : 1;

  const people = users
    .filter((u) => canSeeUserReport(viewer, u.id))
    .map((u): PersonSummary => {
      const mine = events.filter((e) => e.userId === u.id);
      const inRange = mine.filter((e) => e.date >= from);
      const perDay = new Map<string, number>();
      for (const e of inRange) perDay.set(e.date, (perDay.get(e.date) ?? 0) + 1);
      const spark: number[] = [];
      // Bins end today, so the newest one is always a full bin.
      for (let end = dates.length; end > 0; end -= step) spark.unshift(dates.slice(Math.max(0, end - step), end).reduce((n, d) => n + (perDay.get(d) ?? 0), 0));
      const open = work.filter((w) => !w.done && w.people.includes(u.id));
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        admin: u.role === "admin",
        active: u.active,
        actions: inRange.length,
        completed: work.filter((w) => w.completedDay && w.completedDay >= from && w.credit.includes(u.id)).length,
        open: open.length,
        overdue: open.filter((w) => w.task.dueDate && w.task.dueDate < today).length,
        lastActive: mine.at(-1)?.at.toISOString() ?? null,
        spark,
      };
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || b.actions - a.actions || a.name.localeCompare(b.name));
  const projects = activeProjects(viewer);
  return { days, projectId: projects.some((p) => p.id === projectId) ? projectId : null, projects, people };
}

// ---------------------------------------------------------------------------------------------

export type TaskLine = { id: string; title: string; projectId: string; dueDate: string | null; priority: Priority; status: { name: string; color: string } | null; completedDay: string | null; days: number | null };

export type UserReport = {
  days: number;
  from: string;
  to: string;
  projectId: string | null;
  projects: ReportProject[];
  person: { id: number; name: string; email: string; admin: boolean; active: boolean; joined: string; lastActive: string | null };
  /** People whose report the viewer can switch to. */
  others: { id: number; name: string; active: boolean }[];
  kpis: {
    completed: number;
    actions: number;
    comments: number;
    activeDays: number;
    open: number;
    overdue: number;
    cycleDays: number | null;
    onTimeRate: number | null;
  };
  /** The same numbers for the equally long period just before. */
  previous: { completed: number; actions: number; comments: number; activeDays: number };
  streak: { current: number; best: number };
  daily: { date: string; counts: ActionCounts; completed: number }[];
  totals: ActionCounts;
  /** Running total of completed tasks, day by day, against the period before. */
  pace: { now: number[]; before: number[] };
  heat: { days: { date: string; count: number }[]; total: number; max: number };
  /** [weekday Monday = 0][hour] = actions. */
  punch: number[][];
  busiest: { weekday: number | null; hour: number | null };
  byProject: (ReportProject & { actions: number; completed: number })[];
  openByStatus: { id: number; name: string; color: string; count: number }[];
  completedByPriority: { priority: Priority; count: number }[];
  finishTimes: { label: string; count: number }[];
  punctuality: { early: number; onDay: number; late: number; noDate: number };
  teammates: { id: number; name: string; shared: number }[];
  openTasks: TaskLine[];
  completedTasks: TaskLine[];
  feed: ActivityItem[];
  feedTotal: number;
};

const FINISH_BUCKETS: { label: string; under: number }[] = [
  { label: "< 1 day", under: 1 },
  { label: "1–3 days", under: 3 },
  { label: "3–7 days", under: 7 },
  { label: "1–2 weeks", under: 14 },
  { label: "2–4 weeks", under: 28 },
  { label: "4+ weeks", under: Infinity },
];

const FEED_MAX = 100;

/** One person's report, limited to what the viewer can see. Null if there's no such person or it isn't theirs to see. */
export function buildUserReport(viewer: SessionUser, userId: number, days: number, projectId: string | null): UserReport | null {
  if (!canSeeUserReport(viewer, userId)) return null;
  const db = getDb();
  const users = db.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role, active: schema.users.active, createdAt: schema.users.createdAt }).from(schema.users).orderBy(asc(schema.users.name)).all();
  const u = users.find((x) => x.id === userId);
  if (!u) return null;

  const tz = timeZone();
  const clock = localClock(tz);
  const today = clock(new Date()).date;
  const from = addDays(today, -(days - 1));
  const prevFrom = addDays(from, -days);
  const heatFrom = addDays(today, -(HEAT_WEEKS - 1) * 7 - weekdayOf(today));
  const since = prevFrom < heatFrom ? prevFrom : heatFrom;

  const { ids, work } = loadWork(viewer, projectId, tz);
  const all = loadEvents(ids, since, tz, userId);
  const events = all.filter((e) => e.date >= from);
  const before = all.filter((e) => e.date >= prevFrom && e.date < from);
  const mine = work.filter((w) => w.people.includes(userId) || w.credit.includes(userId));
  const finished = mine.filter((w) => w.completedDay && w.credit.includes(userId));
  const completed = finished.filter((w) => w.completedDay! >= from);
  const completedBefore = finished.filter((w) => w.completedDay! >= prevFrom && w.completedDay! < from);
  const open = mine.filter((w) => !w.done);
  const overdue = open.filter((w) => w.task.dueDate && w.task.dueDate < today);

  // Day by day
  const dates = eachDay(from, today);
  const perDay = new Map(dates.map((d) => [d, noCounts()]));
  const totals = noCounts();
  for (const e of events) {
    const day = perDay.get(e.date);
    if (!day) continue;
    day[e.kind]++;
    totals[e.kind]++;
  }
  const countOn = (list: Work[], d: string) => list.filter((w) => w.completedDay === d).length;
  const running = (list: Work[], start: string) => {
    let n = 0;
    return dates.map((_, i) => (n += countOn(list, addDays(start, i))));
  };

  // Calendar and streaks
  const perHeat = new Map<string, number>();
  for (const e of all) perHeat.set(e.date, (perHeat.get(e.date) ?? 0) + 1);
  const heatDays = eachDay(heatFrom, today).map((date) => ({ date, count: perHeat.get(date) ?? 0 }));

  // Weekday × hour
  const punch = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const e of events) punch[e.weekday][e.hour]++;
  const top = (counts: number[]) => (Math.max(...counts) > 0 ? counts.indexOf(Math.max(...counts)) : null);
  const byWeekday = punch.map((row) => row.reduce((a, b) => a + b, 0));
  const byHour = Array.from({ length: 24 }, (_, h) => punch.reduce((a, row) => a + row[h], 0));

  const projects = activeProjects(viewer);
  const byProject = projects
    .map((p) => ({ ...p, actions: events.filter((e) => e.projectId === p.id).length, completed: completed.filter((w) => w.task.projectId === p.id).length }))
    .filter((p) => p.actions || p.completed)
    .sort((a, b) => b.actions - a.actions || b.completed - a.completed);

  const statuses = listStatuses();
  const statusOf = new Map(statuses.map((s) => [s.id, s]));
  const line = (w: Work): TaskLine => {
    const s = w.task.statusId !== null ? statusOf.get(w.task.statusId) : undefined;
    return {
      id: w.task.id,
      title: w.task.title,
      projectId: w.task.projectId,
      dueDate: w.task.dueDate,
      priority: w.task.priority,
      status: s ? { name: s.name, color: s.color } : null,
      completedDay: w.completedDay,
      days: w.completedDay ? Math.round(daysToFinish(w) * 10) / 10 : null,
    };
  };

  // Teammates on the same tasks: open ones now, or completed in the range.
  const shared = new Map<number, number>();
  for (const w of [...open, ...completed]) for (const id of w.people) if (id !== userId && w.people.includes(userId)) shared.set(id, (shared.get(id) ?? 0) + 1);
  const nameOf = new Map(users.map((x) => [x.id, x.name]));

  const finishTimes = FINISH_BUCKETS.map((b) => ({ label: b.label, count: 0 }));
  for (const w of completed) finishTimes[FINISH_BUCKETS.findIndex((b) => daysToFinish(w) < b.under)].count++;
  const punctuality = { early: 0, onDay: 0, late: 0, noDate: 0 };
  for (const w of completed) {
    const due = w.task.dueDate;
    punctuality[!due ? "noDate" : w.completedDay! < due ? "early" : w.completedDay === due ? "onDay" : "late"]++;
  }
  const withDue = completed.length - punctuality.noDate;

  const projectOf = new Map(projects.map((p) => [p.id, p]));
  const titles = new Map(work.map((w) => [w.task.id, w.task.title]));
  const rank = (w: Work) => PRIORITIES.indexOf(w.task.priority);

  return {
    days,
    from,
    to: today,
    projectId: projects.some((p) => p.id === projectId) ? projectId : null,
    projects,
    person: { id: u.id, name: u.name, email: u.email, admin: u.role === "admin", active: u.active, joined: clock(u.createdAt).date, lastActive: all.at(-1)?.at.toISOString() ?? null },
    others: users.filter((x) => canSeeUserReport(viewer, x.id)).map(({ id, name, active }) => ({ id, name, active })),
    kpis: {
      completed: completed.length,
      actions: events.length,
      comments: totals.comments,
      activeDays: new Set(events.map((e) => e.date)).size,
      open: open.length,
      overdue: overdue.length,
      cycleDays: median(completed.map(daysToFinish)),
      onTimeRate: withDue ? (punctuality.early + punctuality.onDay) / withDue : null,
    },
    previous: {
      completed: completedBefore.length,
      actions: before.length,
      comments: before.filter((e) => e.kind === "comments").length,
      activeDays: new Set(before.map((e) => e.date)).size,
    },
    streak: streaks(new Set(perHeat.keys()), since, today),
    daily: dates.map((date) => ({ date, counts: perDay.get(date)!, completed: countOn(completed, date) })),
    totals,
    pace: { now: running(completed, from), before: running(completedBefore, prevFrom) },
    heat: { days: heatDays, total: heatDays.reduce((a, d) => a + d.count, 0), max: Math.max(0, ...heatDays.map((d) => d.count)) },
    punch,
    busiest: { weekday: top(byWeekday), hour: top(byHour) },
    byProject,
    openByStatus: statuses.filter((s) => !s.isDone).map((s) => ({ id: s.id, name: s.name, color: s.color, count: open.filter((w) => w.task.statusId === s.id).length })),
    completedByPriority: PRIORITIES.map((priority) => ({ priority, count: completed.filter((w) => w.task.priority === priority).length })),
    finishTimes,
    punctuality,
    teammates: [...shared].map(([id, n]) => ({ id, name: nameOf.get(id) ?? "Someone", shared: n })).sort((a, b) => b.shared - a.shared || a.name.localeCompare(b.name)),
    openTasks: open.sort((a, b) => (a.task.dueDate ?? "9999").localeCompare(b.task.dueDate ?? "9999") || rank(a) - rank(b)).map(line),
    completedTasks: completed.sort((a, b) => b.task.completedAt!.getTime() - a.task.completedAt!.getTime()).map(line),
    feed: events
      .slice(-FEED_MAX)
      .reverse()
      .map((e) => {
        const p = projectOf.get(e.projectId);
        return {
          id: e.id,
          type: e.type,
          data: e.data,
          at: e.at.toISOString(),
          actor: u.name,
          actorId: u.id,
          taskId: e.taskId,
          taskTitle: (e.taskId && titles.get(e.taskId)) || (typeof e.data.title === "string" ? e.data.title : null),
          projectId: e.projectId,
          projectName: p?.name ?? "",
          projectColor: p?.color ?? "slate",
          personal: false,
        };
      }),
    feedTotal: events.length,
  };
}

/** Rows for a person's CSV export: one per day, with the count of each kind of action. */
export function userReportRows(r: UserReport) {
  return [
    ["Date", ...ACTIONS.map((a) => a.label), "All actions", "Tasks completed"],
    ...r.daily.map((d) => [d.date, ...ACTIONS.map((a) => String(d.counts[a.key])), String(ACTIONS.reduce((n, a) => n + d.counts[a.key], 0)), String(d.completed)]),
  ];
}
