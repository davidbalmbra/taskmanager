import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import type { SessionUser } from "./auth";
import { canManageProject, canSeeProject, listProjectMembers, personalOwner } from "./access";
import { listStatuses, logActivity } from "./tasks";
import { createTask } from "./task-ops";
import { publish } from "./realtime";
import { localNow, weekday } from "./email/notify";
import { getSetting } from "./settings";
import { PRIORITIES } from "./task-meta";
import { addDays, describeDays, nextOccurrence, type RepeatInfo } from "./recurring-shared";

/**
 * Repeating tasks. A schedule stores the task's fields plus the weekdays and a
 * start/end date. Each matching day, a task is created from it, due that day.
 */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dates look like 2026-12-31");

export const recurrenceSchema = z
  .object({
    title: z.string().trim().min(1, "Give the task a title").max(200),
    description: z.string().max(20000).default(""),
    priority: z.enum(PRIORITIES).default("medium"),
    statusId: z.number().int().nullable().default(null),
    assigneeIds: z.array(z.number().int()).max(50).default([]),
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day of the week").max(7),
    startDate: day,
    endDate: day.nullable().default(null),
    /** Skip a day's copy while the previous one is still open. */
    waitForDone: z.boolean().default(false),
  })
  .refine((r) => !r.endDate || r.endDate >= r.startDate, { message: "The end date must be on or after the start date", path: ["endDate"] });

export type RecurrenceInput = z.input<typeof recurrenceSchema>;

const parseIds = (s: string) => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === "number") : [];
  } catch {
    return [];
  }
};

export function today() {
  return localNow().date;
}

/** Schedules in a project, with a readable summary and the next date a task will appear. */
export function listRecurrences(user: SessionUser, projectId: string): RepeatInfo[] {
  if (!canSeeProject(user, projectId)) return [];
  const t = today();
  return getDb()
    .select()
    .from(schema.recurrences)
    .where(eq(schema.recurrences.projectId, projectId))
    .orderBy(asc(schema.recurrences.title))
    .all()
    .map((r) => {
      const days = parseIds(r.days);
      return {
        id: r.id,
        projectId: r.projectId,
        title: r.title,
        description: r.description,
        priority: r.priority,
        statusId: r.statusId,
        assigneeIds: parseIds(r.assigneeIds),
        days,
        startDate: r.startDate,
        endDate: r.endDate,
        paused: r.paused,
        waitForDone: r.waitForDone,
        createdById: r.createdById,
        summary: describeDays(days),
        // Today's task may already exist; the next one to come is after that.
        canEdit: canEdit(user, r),
        next: r.paused ? null : nextOccurrence(days, r.startDate, r.endDate, r.lastRunDate === t ? addDays(t, 1) : t),
      };
    });
}


/** Who may change or delete a schedule: whoever made it, or a project admin. */
function canEdit(user: SessionUser, r: { projectId: string; createdById: number | null }) {
  return canSeeProject(user, r.projectId) && (r.createdById === user.id || canManageProject(user, r.projectId));
}

function clean(projectId: string, input: z.output<typeof recurrenceSchema>) {
  const personal = personalOwner(projectId) != null;
  const allowed = new Set(listProjectMembers(projectId).map((m) => m.id));
  const statusOk = input.statusId != null && listStatuses().some((s) => s.id === input.statusId);
  return {
    title: input.title,
    description: input.description,
    priority: input.priority,
    statusId: statusOk ? input.statusId : null,
    assigneeIds: JSON.stringify(personal ? [] : [...new Set(input.assigneeIds)].filter((id) => allowed.has(id))),
    days: JSON.stringify([...new Set(input.days)].sort()),
    startDate: input.startDate,
    endDate: input.endDate,
    waitForDone: input.waitForDone,
  };
}

export function createRecurrence(user: SessionUser, projectId: string, input: RecurrenceInput) {
  if (!canSeeProject(user, projectId)) return { error: "You can't add tasks to this project." };
  const parsed = recurrenceSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const row = getDb()
    .insert(schema.recurrences)
    .values({ projectId, createdById: user.id, ...clean(projectId, parsed.data) })
    .returning({ id: schema.recurrences.id })
    .get();
  // If today is one of its days, make today's task straight away.
  const made = runRecurrence(row.id, today(), user);
  return { ok: true as const, id: row.id, taskId: made ?? undefined };
}

export function updateRecurrence(user: SessionUser, id: string, input: RecurrenceInput) {
  const r = getDb().select().from(schema.recurrences).where(eq(schema.recurrences.id, id)).get();
  if (!r || !canEdit(user, r)) return { error: "Only whoever set this up, or a project admin, can change it." };
  const parsed = recurrenceSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  getDb().update(schema.recurrences).set(clean(r.projectId, parsed.data)).where(eq(schema.recurrences.id, id)).run();
  runRecurrence(id, today(), user);
  return { ok: true as const, projectId: r.projectId };
}

export function setRecurrencePaused(user: SessionUser, id: string, paused: boolean) {
  const r = getDb().select().from(schema.recurrences).where(eq(schema.recurrences.id, id)).get();
  if (!r || !canEdit(user, r)) return { error: "Only whoever set this up, or a project admin, can change it." };
  getDb().update(schema.recurrences).set({ paused }).where(eq(schema.recurrences.id, id)).run();
  if (!paused) runRecurrence(id, today(), user);
  return { ok: true as const, projectId: r.projectId };
}

/** Stops the schedule. Tasks it already made stay, without the link. */
export function deleteRecurrence(user: SessionUser, id: string) {
  const r = getDb().select().from(schema.recurrences).where(eq(schema.recurrences.id, id)).get();
  if (!r || !canEdit(user, r)) return { error: "Only whoever set this up, or a project admin, can delete it." };
  getDb().delete(schema.recurrences).where(eq(schema.recurrences.id, id)).run();
  return { ok: true as const, projectId: r.projectId };
}

/**
 * Makes the task for `date` if the schedule is due that day and hasn't run yet.
 * Returns the new task's id, or null. Safe to call repeatedly.
 */
export function runRecurrence(id: string, date: string, announceAs?: SessionUser): string | null {
  const db = getDb();
  const r = db.select().from(schema.recurrences).where(eq(schema.recurrences.id, id)).get();
  if (!r || r.paused || r.lastRunDate === date) return null;
  if (date < r.startDate || (r.endDate && date > r.endDate)) return null;
  if (!parseIds(r.days).includes(weekday(date))) return null;
  const project = db.select({ archived: schema.projects.archived }).from(schema.projects).where(eq(schema.projects.id, r.projectId)).get();
  if (!project || project.archived) return null;

  // Act as whoever set it up; if they've gone, an active workspace admin.
  const by =
    (r.createdById ? db.select().from(schema.users).where(and(eq(schema.users.id, r.createdById), eq(schema.users.active, true))).get() : undefined) ??
    db.select().from(schema.users).where(and(eq(schema.users.role, "admin"), eq(schema.users.active, true))).orderBy(asc(schema.users.id)).get();
  if (!by) return null;
  const actor: SessionUser = { id: by.id, email: by.email, name: by.name, role: by.role };

  // "Wait until done": while the last copy is open, skip this day and note it on that task.
  if (r.waitForDone) {
    const doneIds = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.id));
    const last = db
      .select({ id: schema.tasks.id, statusId: schema.tasks.statusId, dueDate: schema.tasks.dueDate })
      .from(schema.tasks)
      .where(eq(schema.tasks.recurrenceId, id))
      .orderBy(desc(schema.tasks.dueDate))
      .get();
    if (last && last.dueDate && last.dueDate < date && !doneIds.has(last.statusId ?? -1)) {
      const claimedWait = db
        .update(schema.recurrences)
        .set({ lastRunDate: date })
        .where(and(eq(schema.recurrences.id, id), sql`(${schema.recurrences.lastRunDate} is null or ${schema.recurrences.lastRunDate} != ${date})`))
        .run().changes;
      if (claimedWait) {
        logActivity({ projectId: r.projectId, taskId: last.id, userId: null, type: "repeat.waited", data: { day: date } });
      }
      return null;
    }
  }

  // Claim the day first, so a second tick can't make a duplicate (the unique index backs this up).
  const claimed = db
    .update(schema.recurrences)
    .set({ lastRunDate: date })
    .where(and(eq(schema.recurrences.id, id), sql`(${schema.recurrences.lastRunDate} is null or ${schema.recurrences.lastRunDate} != ${date})`))
    .run().changes;
  if (!claimed) return null;
  const exists = db.select({ id: schema.tasks.id }).from(schema.tasks).where(and(eq(schema.tasks.recurrenceId, id), eq(schema.tasks.dueDate, date))).get();
  if (exists) return null;

  try {
    // Daily tasks would mean a daily "assigned" email; the morning digest covers them instead.
    const res = createTask(
      actor,
      {
        projectId: r.projectId,
        title: r.title,
        description: r.description,
        priority: r.priority,
        statusId: r.statusId ?? undefined,
        dueDate: date,
        assigneeIds: parseIds(r.assigneeIds),
      },
      [],
      { recurrenceId: id, notify: false, quiet: true },
    );
    if (res.id) publish({ scope: "project", projectId: r.projectId, taskId: res.id, actorId: announceAs?.id ?? 0, actorName: announceAs?.name ?? "Repeating task", text: `added “${r.title}”` });
    return res.id ?? null;
  } catch (e) {
    console.error("[recurring] couldn't make task", id, e);
    return null;
  }
}

/** Makes today's tasks for every schedule. Called by the scheduler every few minutes. */
export function runDueRecurrences() {
  if (!getSetting("app.setupCompletedAt")) return 0;
  const date = today();
  const ids = getDb()
    .select({ id: schema.recurrences.id, lastRunDate: schema.recurrences.lastRunDate })
    .from(schema.recurrences)
    .where(eq(schema.recurrences.paused, false))
    .all()
    .filter((r) => r.lastRunDate !== date)
    .map((r) => r.id);
  let made = 0;
  for (const id of ids) if (runRecurrence(id, date)) made++;
  return made;
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startRecurringScheduler() {
  if (timer) return;
  const tick = () => {
    try {
      const n = runDueRecurrences();
      if (n) console.log(`[recurring] made ${n} task${n === 1 ? "" : "s"}`);
    } catch (e) {
      console.error("[recurring] failed", e);
    }
  };
  timer = setInterval(tick, 5 * 60 * 1000);
  setTimeout(tick, 10 * 1000);
}

/** The schedule behind a task, for the task drawer. */
export function recurrenceSummary(id: string | null) {
  if (!id) return null;
  const r = getDb().select().from(schema.recurrences).where(eq(schema.recurrences.id, id)).get();
  if (!r) return null;
  return { id: r.id, summary: describeDays(parseIds(r.days)), endDate: r.endDate, paused: r.paused };
}
