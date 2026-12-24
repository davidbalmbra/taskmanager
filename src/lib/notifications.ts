import "server-only";
import { and, count, desc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { SessionUser } from "./auth";
import { canSeeProject, personalProjectId, visibleProjectIds } from "./access";
import { publish } from "./realtime";
import { notificationPrefs } from "./prefs";
import { getSetting, setSetting } from "./settings";
import { listMyTasks } from "./tasks";
import { localNow } from "./email/notify";
import { addDays } from "./recurring-shared";
import { TYPE_KIND, type NotificationData, type NotificationItem, type NotificationPage, type NotificationType } from "./notifications-shared";

/**
 * The notification centre: one row per person per thing that involves them.
 * Works without email being set up, and has its own on/off choices.
 */

const PAGE = 25;
/** The same person changing the same thing again within this time updates the unread notification instead of adding one. */
const MERGE_MS = 10 * 60_000;
const KEEP_READ_DAYS = 90;

/** Only notifications about projects the person can still see. */
function mine(user: SessionUser) {
  const own = eq(schema.notifications.userId, user.id);
  const ids = visibleProjectIds(user);
  if (ids === "all") {
    const personal = personalProjectId(user.id);
    // Admins see every shared project, but only their own personal list.
    const seen = getDb()
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(personal ? or(isNull(schema.projects.personalOwnerId), eq(schema.projects.id, personal)) : isNull(schema.projects.personalOwnerId));
    return and(own, inArray(schema.notifications.projectId, seen));
  }
  return and(own, inArray(schema.notifications.projectId, ids));
}

export function unreadCount(user: SessionUser) {
  return getDb().select({ n: count() }).from(schema.notifications).where(and(mine(user), isNull(schema.notifications.readAt))).get()?.n ?? 0;
}

export function listNotifications(user: SessionUser, opts: { before?: number; unreadOnly?: boolean } = {}): NotificationPage {
  const n = schema.notifications;
  const rows = getDb()
    .select({
      id: n.id,
      type: n.type,
      data: n.data,
      readAt: n.readAt,
      createdAt: n.createdAt,
      taskId: n.taskId,
      projectId: n.projectId,
      actorId: n.actorId,
      actorName: schema.users.name,
      taskTitle: schema.tasks.title,
      projectName: schema.projects.name,
      projectColor: schema.projects.color,
      owner: schema.projects.personalOwnerId,
    })
    .from(n)
    .innerJoin(schema.projects, eq(schema.projects.id, n.projectId))
    .leftJoin(schema.tasks, eq(schema.tasks.id, n.taskId))
    .leftJoin(schema.users, eq(schema.users.id, n.actorId))
    .where(and(mine(user), opts.before ? lt(n.id, opts.before) : undefined, opts.unreadOnly ? isNull(n.readAt) : undefined))
    .orderBy(desc(n.id))
    .limit(PAGE + 1)
    .all();
  return {
    more: rows.length > PAGE,
    unread: unreadCount(user),
    items: rows.slice(0, PAGE).map((r): NotificationItem => {
      const data = parse(r.data);
      const base = r.owner ? "/personal" : `/projects/${r.projectId}`;
      return {
        id: r.id,
        type: r.type as NotificationType,
        data,
        read: r.readAt !== null,
        at: r.createdAt.toISOString(),
        actorId: r.actorId,
        actorName: r.actorName,
        taskTitle: r.taskTitle ?? data.title ?? null,
        projectName: r.owner ? "Personal" : r.projectName,
        projectColor: r.projectColor,
        href: r.taskId ? `${base}/${r.taskId}` : base,
      };
    }),
  };
}

function parse(json: string): NotificationData {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

/** Tells the person's open tabs their count, and whether to ring the bell. */
function ping(user: SessionUser, fresh: boolean) {
  publish({ scope: "user", userId: user.id, actorId: 0, actorName: "", fresh, unread: unreadCount(user) });
}

type Entry = { type: NotificationType; projectId: string; taskId?: string | null; data?: NotificationData };

/**
 * Notifies these people, skipping whoever did it, disabled accounts, anyone who
 * can't see the project and anyone who turned this kind off.
 */
export function notifyInApp(userIds: Iterable<number>, actor: { id: number } | null, entry: Entry) {
  const ids = [...new Set(userIds)].filter((id) => id !== actor?.id);
  if (!ids.length) return;
  const db = getDb();
  const people = db
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role })
    .from(schema.users)
    .where(and(inArray(schema.users.id, ids), eq(schema.users.active, true)))
    .all();
  for (const u of people) {
    if (!notificationPrefs(u.id)[TYPE_KIND[entry.type]] || !canSeeProject(u, entry.projectId)) continue;
    const added = insertOrMerge(u.id, actor?.id ?? null, entry);
    ping(u, added);
  }
}

/** Returns false when the change only undid an unread one, so there's nothing new to show. */
function insertOrMerge(userId: number, actorId: number | null, entry: Entry): boolean {
  const n = schema.notifications;
  const db = getDb();
  let data = entry.data ?? {};
  if (entry.taskId && (entry.type === "status" || entry.type === "due" || entry.type === "priority")) {
    const last = db
      .select({ id: n.id, data: n.data })
      .from(n)
      .where(
        and(
          eq(n.userId, userId),
          eq(n.taskId, entry.taskId),
          eq(n.type, entry.type),
          actorId === null ? isNull(n.actorId) : eq(n.actorId, actorId),
          isNull(n.readAt),
          gt(n.createdAt, new Date(Date.now() - MERGE_MS)),
        ),
      )
      .orderBy(desc(n.id))
      .get();
    if (last) {
      // To do → In progress → Done reads as one move, To do → Done.
      data = { ...data, from: parse(last.data).from };
      db.delete(n).where(eq(n.id, last.id)).run();
      if ((data.from ?? null) === (data.to ?? null)) return false;
    }
  }
  db.insert(n).values({ userId, actorId, projectId: entry.projectId, taskId: entry.taskId ?? null, type: entry.type, data: JSON.stringify(data) }).run();
  return true;
}

/** Assignees and the creator of a task; `commenters` adds everyone who has commented. */
export function involvedIn(taskId: string, opts: { commenters?: boolean } = {}): number[] {
  const db = getDb();
  const ids = db.select({ id: schema.taskAssignees.userId }).from(schema.taskAssignees).where(eq(schema.taskAssignees.taskId, taskId)).all().map((r) => r.id);
  const creator = db.select({ id: schema.tasks.createdById }).from(schema.tasks).where(eq(schema.tasks.id, taskId)).get()?.id;
  if (creator) ids.push(creator);
  if (opts.commenters) {
    for (const c of db.selectDistinct({ id: schema.comments.userId }).from(schema.comments).where(eq(schema.comments.taskId, taskId)).all()) if (c.id) ids.push(c.id);
  }
  return [...new Set(ids)];
}

/* ------------------------- the person's own changes ------------------------ */

export function setRead(user: SessionUser, ids: number[] | "all", read = true) {
  const n = schema.notifications;
  getDb()
    .update(n)
    .set({ readAt: read ? new Date() : null })
    .where(and(eq(n.userId, user.id), ids === "all" ? undefined : inArray(n.id, ids), read ? isNull(n.readAt) : undefined))
    .run();
  ping(user, false);
}

/** Opening a task clears its notifications. */
export function markTaskRead(user: SessionUser, taskId: string) {
  const n = schema.notifications;
  const { changes } = getDb().update(n).set({ readAt: new Date() }).where(and(eq(n.userId, user.id), eq(n.taskId, taskId), isNull(n.readAt))).run();
  if (changes) ping(user, false);
}

/** Removes some notifications, or every one that has been read. */
export function removeNotifications(user: SessionUser, ids: number[] | "read") {
  const n = schema.notifications;
  getDb().delete(n).where(and(eq(n.userId, user.id), ids === "read" ? gt(n.readAt, new Date(0)) : inArray(n.id, ids))).run();
  ping(user, false);
}

/* ------------------------------ due reminders ------------------------------ */

/**
 * Reminds people about open tasks due today, and once about tasks that went
 * overdue since the last run. Runs once a day, at the same hour as the digest.
 */
export function runDueReminders(at = new Date()) {
  if (!getSetting("app.setupCompletedAt")) return 0;
  const { date, hour } = localNow(undefined, at);
  const last = getSetting("notifications.lastReminders");
  if (hour < getSetting("email.digestHour") || last === date) return 0;
  setSetting("notifications.lastReminders", date); // claim the day first
  const since = last && last < date ? last : addDays(date, -1);
  let made = 0;
  const users = getDb()
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role })
    .from(schema.users)
    .where(eq(schema.users.active, true))
    .all();
  for (const u of users) {
    for (const t of listMyTasks(u)) {
      if (!t.dueDate || t.dueDate > date || t.dueDate < since) continue;
      notifyInApp([u.id], null, { type: t.dueDate === date ? "due.today" : "due.overdue", projectId: t.projectId, taskId: t.id, data: { title: t.title, dueDate: t.dueDate } });
      made++;
    }
  }
  const old = new Date(at.getTime() - KEEP_READ_DAYS * 86_400_000);
  getDb().delete(schema.notifications).where(lt(schema.notifications.readAt, old)).run();
  return made;
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Started once from instrumentation. */
export function startReminderScheduler() {
  if (timer) return;
  const tick = () => {
    try {
      const n = runDueReminders();
      if (n) console.log(`[notifications] ${n} due reminder${n === 1 ? "" : "s"}`);
    } catch (e) {
      console.error("[notifications] reminders failed", e);
    }
  };
  timer = setInterval(tick, 5 * 60 * 1000);
  setTimeout(tick, 20 * 1000);
}
