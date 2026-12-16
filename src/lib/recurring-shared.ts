/** Client-safe helpers for repeating tasks (no server imports). */

export const WEEK = [
  { d: 1, short: "Mon", long: "Monday" },
  { d: 2, short: "Tue", long: "Tuesday" },
  { d: 3, short: "Wed", long: "Wednesday" },
  { d: 4, short: "Thu", long: "Thursday" },
  { d: 5, short: "Fri", long: "Friday" },
  { d: 6, short: "Sat", long: "Saturday" },
  { d: 0, short: "Sun", long: "Sunday" },
] as const;

export const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Weekends", days: [0, 6] },
];

/** "every day", "on weekdays", "at weekends" or "on Mon, Wed". */
export function describeDays(days: number[]) {
  const set = new Set(days);
  if (set.size === 7) return "every day";
  if (set.size === 0) return "never, as no days are picked";
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return "on weekdays";
  if (set.size === 2 && set.has(0) && set.has(6)) return "at weekends";
  return "on " + WEEK.filter((w) => set.has(w.d)).map((w) => w.short).join(", ");
}

export function addDays(date: string, n: number) {
  const x = new Date(`${date}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

/** The first day on or after `from` that the schedule makes a task, or null if none is left. */
export function nextOccurrence(days: number[], start: string, end: string | null, from: string): string | null {
  if (days.length === 0) return null;
  let d = from < start ? start : from;
  for (let i = 0; i < 7; i++, d = addDays(d, 1)) {
    if (end && d > end) return null;
    if (days.includes(new Date(`${d}T00:00:00Z`).getUTCDay())) return d;
  }
  return null;
}

export type RepeatInfo = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  priority: string;
  statusId: number | null;
  assigneeIds: number[];
  days: number[];
  startDate: string;
  endDate: string | null;
  paused: boolean;
  waitForDone: boolean;
  createdById: number | null;
  summary: string;
  next: string | null;
  canEdit?: boolean;
};

export type TemplateInfo = {
  id: string;
  projectId: string;
  name: string;
  title: string;
  description: string;
  priority: string;
  statusId: number | null;
  assigneeIds: number[];
  dueInDays: number | null;
  createdById: number | null;
  canEdit?: boolean;
};
