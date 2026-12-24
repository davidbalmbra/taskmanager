import "server-only";
import crypto from "node:crypto";
import { desc, eq, inArray } from "drizzle-orm";
import { avatarMap } from "./avatars";
import { listVisibleProjects } from "./access";
import type { SessionUser } from "./auth";
import { getDb, schema } from "./db";
import { localNow, timeZone, weekday } from "./email/notify";
import { bus } from "./realtime";
import { addDays, loadTasks, type TaskRow } from "./reports";
import { getSetting } from "./settings";
import { PRIORITIES, PRIORITY_META } from "./task-meta";
import { listStatuses } from "./tasks";
import { findTheme, workspaceTheme } from "./themes";
import { themeCss } from "./themes/types";
import { color } from "./colors";
import { sanitizeConfig, type WallConfig, type WallNews, type WallPayload, type WallPerson, type WallTask, type Widget, type WidgetData } from "./wallboards-shared";

/** 96 random bytes: a 128-character secret nobody can guess. */
const newToken = () => crypto.randomBytes(96).toString("base64url");
const TOKEN = /^[A-Za-z0-9_-]{128}$/;

export type Board = { id: string; name: string; token: string; enabled: boolean; config: WallConfig; createdAt: string; updatedAt: string | null };

const toBoard = (r: typeof schema.wallboards.$inferSelect): Board => {
  let config: unknown = null;
  try {
    config = JSON.parse(r.config);
  } catch {}
  return { id: r.id, name: r.name, token: r.token, enabled: r.enabled, config: sanitizeConfig(config), createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt?.toISOString() ?? null };
};

export function listBoards(): Board[] {
  return getDb().select().from(schema.wallboards).orderBy(desc(schema.wallboards.createdAt)).all().map(toBoard);
}

export function getBoard(id: string): Board | null {
  const r = getDb().select().from(schema.wallboards).where(eq(schema.wallboards.id, id)).get();
  return r ? toBoard(r) : null;
}

/** The board behind a public link, or null when the link is wrong, replaced or switched off. */
export function boardByToken(token: string): Board | null {
  if (!TOKEN.test(token)) return null;
  const r = getDb().select().from(schema.wallboards).where(eq(schema.wallboards.token, token)).get();
  return r?.enabled ? toBoard(r) : null;
}

export function createBoard(name: string, config: WallConfig, userId: number) {
  return getDb()
    .insert(schema.wallboards)
    .values({ name, token: newToken(), config: JSON.stringify(sanitizeConfig(config)), createdById: userId })
    .returning({ id: schema.wallboards.id })
    .get().id;
}

export function updateBoard(id: string, patch: { name?: string; config?: WallConfig; enabled?: boolean; newLink?: boolean }) {
  getDb()
    .update(schema.wallboards)
    .set({
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.config !== undefined && { config: JSON.stringify(sanitizeConfig(patch.config)) }),
      ...(patch.enabled !== undefined && { enabled: patch.enabled }),
      ...(patch.newLink && { token: newToken() }),
      updatedAt: new Date(),
    })
    .where(eq(schema.wallboards.id, id))
    .run();
  boardChanged(id);
}

export function deleteBoard(id: string) {
  getDb().delete(schema.wallboards).where(eq(schema.wallboards.id, id)).run();
  boardChanged(id);
}

/* ---------- Open screens ---------- */

const g = globalThis as unknown as { __tmWall?: { boot: string; screens: Map<string, number>; cache: Map<string, { at: number; json: string }> } };
const state = (g.__tmWall ??= { boot: crypto.randomBytes(6).toString("hex"), screens: new Map(), cache: new Map() });
export const MAX_SCREENS = 100;

/** How many screens have this board open right now. */
export const screensOpen = (id: string) => state.screens.get(id) ?? 0;
export function screenOpened(id: string) {
  state.screens.set(id, screensOpen(id) + 1);
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    state.screens.set(id, Math.max(0, screensOpen(id) - 1));
  };
}

function boardChanged(id: string) {
  state.cache.delete(id);
  bus.emit("wallboard", id);
}

/* ---------- Data ---------- */

/** Boards see every shared, active project (never personal lists), then narrow to what they're set to. */
const EVERYTHING: SessionUser = { id: -1, email: "", name: "", role: "admin" };

/** Active projects a board covers. A board limited to projects that are all gone shows nothing, not everything. */
export function boardProjectIds(config: WallConfig): Set<string> {
  const all = listVisibleProjects(EVERYTHING).filter((p) => !p.archived).map((p) => p.id);
  return new Set(config.projectIds.length ? all.filter((id) => config.projectIds.includes(id)) : all);
}

export function projectChoices() {
  return listVisibleProjects(EVERYTHING).filter((p) => !p.archived).map(({ id, name, color, icon }) => ({ id, name, color, icon }));
}

/** `photoUrl` differs between the public page (which has no sign-in) and the editor's preview. */
function buildData(config: WallConfig, photoUrl: (userId: number, url: string) => string) {
  const db = getDb();
  const tz = timeZone();
  const today = localNow(tz).date;
  const statuses = listStatuses();
  const statusById = new Map(statuses.map((s) => [s.id, s]));
  const doneIds = new Set(statuses.filter((s) => s.isDone).map((s) => s.id));
  const covered = boardProjectIds(config);
  const loaded = loadTasks(EVERYTHING, null);
  const projects = loaded.projects.filter((p) => covered.has(p.id));
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const allRows = loaded.rows.filter((t) => covered.has(t.projectId));

  const isDone = (t: TaskRow) => t.statusId !== null && doneIds.has(t.statusId);
  const dayCache = new Map<number, string>();
  const day = (d: Date) => {
    // Time zones shift by whole quarter hours, so every moment in one shares a date.
    const k = Math.floor(d.getTime() / 900_000);
    const hit = dayCache.get(k);
    if (hit) return hit;
    const v = localNow(tz, d).date;
    dayCache.set(k, v);
    return v;
  };
  const createdDay = (t: TaskRow) => day(t.createdAt);
  const doneDay = (t: TaskRow) => (isDone(t) && t.completedAt ? day(t.completedAt) : null);
  const isOverdue = (t: TaskRow) => !isDone(t) && !!t.dueDate && t.dueDate < today;

  /* People, reduced to what the privacy settings allow before anything leaves the server. */
  const users = db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).orderBy(schema.users.id).all();
  const photos = config.privacy.photos && config.privacy.names !== "hidden" ? avatarMap() : {};
  const people = new Map<number, WallPerson>(
    users.map((u, i) => {
      const parts = u.name.trim().split(/\s+/);
      const name = { full: u.name, first: parts[0], initials: parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join(""), hidden: `Teammate ${i + 1}` }[config.privacy.names];
      return [u.id, { key: `p${u.id}`, name, photo: photos[u.id] ? photoUrl(u.id, photos[u.id]) : null }];
    }),
  );
  const title = (t: string | null) => (config.privacy.titles ? (t ?? "a task") : "a task");

  const assignees = new Map<string, number[]>();
  if (allRows.length)
    for (const a of db
      .select({ taskId: schema.taskAssignees.taskId, userId: schema.taskAssignees.userId })
      .from(schema.taskAssignees)
      .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskAssignees.taskId))
      .where(inArray(schema.tasks.projectId, [...covered]))
      .all())
      assignees.set(a.taskId, [...(assignees.get(a.taskId) ?? []), a.userId]);
  const peopleOn = (t: TaskRow) => (assignees.get(t.id) ?? []).flatMap((id) => people.get(id) ?? []);

  const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  const toTask = (t: TaskRow): WallTask => {
    const s = t.statusId ? statusById.get(t.statusId) : undefined;
    const p = projectById.get(t.projectId)!;
    return {
      id: t.id, title: config.privacy.titles ? t.title : `${p.name} task`, priority: t.priority, due: t.dueDate, dueIn: t.dueDate ? daysBetween(today, t.dueDate) : null,
      status: s?.name ?? "", statusColor: s?.color ?? "slate", project: p.name, color: p.color, people: peopleOn(t).slice(0, 4),
    };
  };
  const byDue = (a: TaskRow, b: TaskRow) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || a.createdAt.getTime() - b.createdAt.getTime();
  const newestDone = (a: TaskRow, b: TaskRow) => b.completedAt!.getTime() - a.completedAt!.getTime();
  const count = (list: (string | null)[]) => {
    const m = new Map<string, number>();
    for (const d of list) if (d) m.set(d, (m.get(d) ?? 0) + 1);
    return m;
  };
  const range = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
    return out;
  };

  let newsCache: WallNews[] | null = null;
  const newsProject = new Map<string, string>();
  const news = (): WallNews[] => {
    if (newsCache) return newsCache;
    if (!covered.size) return (newsCache = []);
    const rows = db
      .select({ id: schema.activity.id, type: schema.activity.type, data: schema.activity.data, at: schema.activity.createdAt, userId: schema.activity.userId, projectId: schema.activity.projectId, title: schema.tasks.title })
      .from(schema.activity)
      .leftJoin(schema.tasks, eq(schema.tasks.id, schema.activity.taskId))
      .where(inArray(schema.activity.projectId, [...covered]))
      .orderBy(desc(schema.activity.id))
      .limit(200)
      .all();
    newsCache = rows
      .filter((r) => r.type.startsWith("task.") && (r.title || r.type === "task.deleted"))
      .map((r) => {
        let d: Record<string, unknown> = {};
        try {
          d = JSON.parse(r.data);
        } catch {}
        const p = projectById.get(r.projectId!)!;
        newsProject.set(`a${r.id}`, p.id);
        const [verb, strong] = describe(r.type, d);
        return {
          id: `a${r.id}`, who: config.privacy.names === "hidden" ? null : ((r.userId && people.get(r.userId)) || null), verb, strong,
          title: title(r.title ?? (typeof d.title === "string" ? d.title : null)), project: p.name, color: p.color, at: r.at.toISOString(),
          done: r.type === "task.status" && statuses.some((s) => s.isDone && s.name === d.to),
        };
      });
    return newsCache;
  };

  const forWidget = (w: Widget): WidgetData | null => {
    const inScope = (projectId: string) => !w.projectIds.length || w.projectIds.includes(projectId);
    const rows = allRows.filter((t) => inScope(t.projectId));
    const o = w.options;
    const days = Number(o.days ?? 14);
    const from = addDays(today, -(days - 1));
    const within = (d: string | null, a: string, b: string) => !!d && d >= a && d <= b;
    switch (w.type) {
      case "stat": {
        const last14 = range(addDays(today, -13), today);
        const doneBy = count(rows.map(doneDay));
        const createdBy = count(rows.map(createdDay));
        const series = (m: Map<string, number>, dates: string[]) => dates.map((d) => m.get(d) ?? 0);
        const base = { kind: "stat", unit: "", spark: [] as number[], delta: null as number | null, goodUp: null as boolean | null, tone: "plain" } as const;
        const inPeriod = (get: (t: TaskRow) => string | null) => {
          const now = rows.filter((t) => within(get(t), from, today)).length;
          return { value: now, delta: now - rows.filter((t) => within(get(t), addDays(from, -days), addDays(from, -1))).length };
        };
        const finished = rows.filter((t) => within(doneDay(t), from, today));
        switch (o.metric) {
          case "overdue": {
            const n = rows.filter(isOverdue).length;
            return { ...base, value: n, tone: n > 0 ? "bad" : "plain" };
          }
          case "dueToday": return { ...base, value: rows.filter((t) => !isDone(t) && t.dueDate === today).length };
          case "dueWeek": return { ...base, value: rows.filter((t) => !isDone(t) && within(t.dueDate, today, addDays(today, 6))).length };
          case "doneToday": return { ...base, value: doneBy.get(today) ?? 0, delta: (doneBy.get(today) ?? 0) - (doneBy.get(addDays(today, -1)) ?? 0), goodUp: true, spark: series(doneBy, last14) };
          case "done": return { ...base, ...inPeriod(doneDay), goodUp: true, spark: series(doneBy, range(from, today)) };
          case "created": return { ...base, ...inPeriod(createdDay), spark: series(createdBy, range(from, today)) };
          case "onTime": {
            const due = finished.filter((t) => t.dueDate);
            return { ...base, unit: "%", value: due.length ? Math.round((due.filter((t) => doneDay(t)! <= t.dueDate!).length / due.length) * 100) : null };
          }
          case "cycle": {
            const c = finished.map((t) => (t.completedAt!.getTime() - t.createdAt.getTime()) / 86_400_000).sort((a, b) => a - b);
            return { ...base, unit: "d", value: c.length ? Math.round(c[Math.floor((c.length - 1) / 2)] * 10) / 10 : null };
          }
          case "status": return { ...base, value: rows.filter((t) => t.statusId === o.statusId).length };
          default: {
            // Open at the end of each day: made by then and not finished by then.
            const open = last14.map((d) => rows.filter((t) => createdDay(t) <= d && !(isDone(t) && (doneDay(t) ?? "") <= d)).length);
            return { ...base, value: rows.filter((t) => !isDone(t)).length, spark: open };
          }
        }
      }
      case "goal": {
        const start = o.period === "day" ? today : o.period === "month" ? `${today.slice(0, 8)}01` : addDays(today, -((weekday(today) + 6) % 7));
        return { kind: "goal", target: Number(o.target), value: rows.filter((t) => within(doneDay(t), start, today)).length };
      }
      case "trend": {
        const dates = range(from, today);
        const c = count(rows.map(createdDay));
        const d = count(rows.map(doneDay));
        return { kind: "trend", dates, created: dates.map((x) => c.get(x) ?? 0), completed: dates.map((x) => d.get(x) ?? 0) };
      }
      case "breakdown":
        return {
          kind: "breakdown",
          items:
            o.by === "priority"
              ? PRIORITIES.map((p) => ({ key: p, label: PRIORITY_META[p].label, color: PRIORITY_META[p].color, value: rows.filter((t) => !isDone(t) && t.priority === p).length }))
              : statuses.map((s) => ({ key: String(s.id), label: s.name, color: color(s.color).hex, value: rows.filter((t) => t.statusId === s.id).length })),
        };
      case "projects": {
        const items = projects.filter((p) => inScope(p.id)).map((p) => {
          const mine = rows.filter((t) => t.projectId === p.id);
          const done = mine.filter(isDone).length;
          return { id: p.id, name: p.name, color: p.color, icon: p.icon, total: mine.length, done, open: mine.length - done, overdue: mine.filter(isOverdue).length };
        });
        const share = (p: (typeof items)[number]) => (p.total ? p.done / p.total : 0);
        items.sort((a, b) => (o.sort === "name" ? 0 : o.sort === "progress" ? share(b) - share(a) : o.sort === "overdue" ? b.overdue - a.overdue : b.open - a.open) || a.name.localeCompare(b.name));
        return { kind: "projects", items: items.slice(0, Number(o.limit)) };
      }
      case "leaders":
      case "workload": {
        const leaders = w.type === "leaders";
        const m = new Map<number, { value: number; overdue: number }>();
        for (const t of rows) {
          if (leaders ? !within(doneDay(t), from, today) : isDone(t)) continue;
          const on = assignees.get(t.id) ?? [];
          for (const id of on.length ? on : [0]) {
            const e = m.get(id) ?? { value: 0, overdue: 0 };
            e.value++;
            if (isOverdue(t)) e.overdue++;
            m.set(id, e);
          }
        }
        if (leaders || !o.unassigned) m.delete(0);
        const items = [...m].map(([id, v]) => ({ who: people.get(id) ?? { key: "none", name: "Unassigned", photo: null }, ...v }));
        items.sort((a, b) => b.value - a.value || a.who.name.localeCompare(b.who.name));
        return { kind: "people", items: items.slice(0, Number(o.limit)) };
      }
      case "tasks": {
        const open = rows.filter((t) => !isDone(t));
        const list =
          o.show === "overdue" ? open.filter(isOverdue).sort(byDue) :
          o.show === "today" ? open.filter((t) => t.dueDate === today).sort(byDue) :
          o.show === "urgent" ? open.filter((t) => t.priority === "urgent" || t.priority === "high").sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || byDue(a, b)) :
          o.show === "status" ? rows.filter((t) => t.statusId === o.statusId).sort(byDue) :
          o.show === "newest" ? open.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()) :
          o.show === "done" ? rows.filter((t) => doneDay(t)).sort(newestDone) :
          open.filter((t) => t.dueDate).sort(byDue);
        return { kind: "tasks", total: list.length, items: list.slice(0, Number(o.limit)).map(toTask) };
      }
      case "activity":
        return { kind: "news", items: news().filter((n) => inScope(newsProject.get(n.id)!)).slice(0, Number(o.limit)) };
      case "heatmap": {
        const start = addDays(today, -(Number(o.weeks) - 1) * 7 - ((weekday(today) + 6) % 7));
        const by = count(rows.map(doneDay));
        const list = range(start, today).map((date) => ({ date, count: by.get(date) ?? 0 }));
        return { kind: "heatmap", days: list, max: Math.max(0, ...list.map((d) => d.count)), total: list.reduce((a, d) => a + d.count, 0) };
      }
      case "ticker": {
        const items =
          o.source === "text" ? String(o.text).split("\n").map((s) => s.trim()).filter(Boolean).map((text, i) => ({ id: `t${i}`, text, color: w.accent })) :
          o.source === "due" ? rows.filter((t) => !isDone(t) && t.dueDate).sort(byDue).slice(0, 15).map((t) => {
            const x = toTask(t);
            const when = x.dueIn! < 0 ? `${-x.dueIn!}d overdue` : x.dueIn === 0 ? "due today" : x.dueIn === 1 ? "due tomorrow" : `due in ${x.dueIn} days`;
            return { id: t.id, text: `${x.title}: ${when}`, color: x.color };
          }) :
          news().filter((n) => inScope(newsProject.get(n.id)!)).slice(0, 12).map((n) => ({ id: n.id, text: `${n.who?.name ?? "Someone"} ${n.verb}${n.strong ? ` ${n.strong}` : ""} “${n.title}”`, color: n.color }));
        return { kind: "ticker", items };
      }
      default:
        return null;
    }
  };

  const data: Record<string, WidgetData> = {};
  for (const page of config.pages) for (const w of page.widgets) {
    const d = forWidget(w);
    if (d) data[w.id] = d;
  }
  const last = allRows.filter((t) => isDone(t) && t.completedAt).sort(newestDone)[0];
  return {
    data,
    latestDone: last ? { key: `${last.id}:${last.completedAt!.getTime()}`, title: title(last.title), project: projectById.get(last.projectId)!.name, who: config.privacy.names === "hidden" ? [] : peopleOn(last) } : null,
  };
}

/** Activity as words that never include anyone's name, so privacy settings can't leak through it. Returns [verb, highlighted part]. */
function describe(type: string, d: Record<string, unknown>): [string, string | null] {
  const s = (v: unknown) => (typeof v === "string" ? v : null);
  switch (type) {
    case "task.created": return ["added", null];
    case "task.renamed": return ["renamed", null];
    case "task.description": return ["updated", null];
    case "task.status": return s(d.to) ? ["moved to", s(d.to)] : ["moved", null];
    case "task.priority": return ["changed the priority of", null];
    case "task.due": return [d.to ? "changed the due date of" : "removed the due date from", null];
    case "task.assignees": return [Array.isArray(d.added) && d.added.length ? "assigned people to" : "changed assignees on", null];
    case "task.attached": return ["attached files to", null];
    case "task.detached": return ["removed a file from", null];
    case "task.deleted": return ["deleted", null];
    case "task.subtask.added": return ["added subtasks to", null];
    case "task.subtask.done": return ["ticked off a subtask on", null];
    case "task.subtask.reopened": return ["reopened a subtask on", null];
    default: return ["updated", null];
  }
}

function assemble(board: Pick<Board, "name" | "config">, photoUrl: Parameters<typeof buildData>[1]): WallPayload {
  return {
    boot: state.boot,
    name: board.name,
    appName: getSetting("app.name"),
    themeCss: themeCss(findTheme(board.config.theme) ?? workspaceTheme()),
    config: board.config,
    statuses: listStatuses().map(({ id, name }) => ({ id, name })),
    ...buildData(board.config, photoUrl),
  };
}

/** For the editor and the list, behind sign-in. */
export const previewPayload = (name: string, config: WallConfig) => assemble({ name, config }, (_, url) => url);

/**
 * What the public page shows, as JSON. Kept for a few seconds so many screens, or someone hammering
 * the link, cost one set of queries.
 */
export function publicPayload(board: Board): string {
  const hit = state.cache.get(board.id);
  if (hit && Date.now() - hit.at < 5_000) return hit.json;
  const json = JSON.stringify(assemble(board, (id, url) => `/api/wall/${board.token}/avatars/${id}${url.slice(url.indexOf("?"))}`));
  state.cache.set(board.id, { at: Date.now(), json });
  return json;
}

/** Something on a covered project changed: the next read must be fresh. */
export const forgetPayload = (id: string) => void state.cache.delete(id);

/** A photo is public only while a live board shows that person's. */
export const showsPhotoOf = (board: Board, userId: number) => publicPayload(board).includes(`/avatars/${userId}?`);
