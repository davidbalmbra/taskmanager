import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { notificationPrefsSchema, type NotificationPrefs } from "./notifications-shared";
import { boardFilterSchema, reportFilterSchema, taskViewSchema, type BoardFilters, type ReportFilters, type TaskView } from "./prefs-shared";

type Prefs = Record<string, unknown>;

function read(userId: number): Prefs {
  const row = getDb().select({ prefs: schema.users.prefs }).from(schema.users).where(eq(schema.users.id, userId)).get();
  try {
    const v = JSON.parse(row?.prefs ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function writePref(userId: number, key: string, value: unknown) {
  const prefs = read(userId);
  prefs[key] = value;
  getDb().update(schema.users).set({ prefs: JSON.stringify(prefs) }).where(eq(schema.users.id, userId)).run();
}

/** Saved filters for one task list ("board:<projectId>" or "board:personal"). */
export function boardFilters(userId: number, scope: string): BoardFilters | null {
  const r = boardFilterSchema.safeParse(read(userId)[`board:${scope}`]);
  return r.success ? r.data : null;
}

/** The view someone last used for one task list ("view:<projectId>" or "view:personal"). */
export function savedTaskView(userId: number, scope: string): TaskView {
  const r = taskViewSchema.safeParse(read(userId)[`view:${scope}`]);
  return r.success ? r.data : "list";
}

export function reportFilters(userId: number): ReportFilters | null {
  const r = reportFilterSchema.safeParse(read(userId).reports);
  return r.success ? r.data : null;
}

/** Which kinds of in-app notification the person wants. All on by default. */
export function notificationPrefs(userId: number): NotificationPrefs {
  const r = notificationPrefsSchema.safeParse(read(userId).notifications ?? {});
  return r.success ? r.data : notificationPrefsSchema.parse({});
}
