/** Client-safe calendar maths. Every date is a plain YYYY-MM-DD string, so time zones never shift a day. */
import { addDays } from "./recurring-shared";

export { addDays };
export type CalendarSpan = "month" | "week";

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export const isWeekend = (date: string) => [0, 6].includes(utc(date).getUTCDay());

/** The Monday on or before a date. */
export const weekStart = (date: string) => addDays(date, -((utc(date).getUTCDay() + 6) % 7));

export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;

/** The first day of the month `n` months away. */
export function addMonths(date: string, n: number) {
  const d = utc(monthStart(date));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole Monday-to-Sunday weeks covering the month or week that holds `cursor`. */
export function weeksFor(cursor: string, span: CalendarSpan): string[][] {
  const week = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));
  if (span === "week") return [week(weekStart(cursor))];
  const next = addMonths(cursor, 1);
  const weeks: string[][] = [];
  for (let d = weekStart(monthStart(cursor)); d < next; d = addDays(d, 7)) weeks.push(week(d));
  return weeks;
}

/** Formats a plain date in the reader's language, without shifting it into their time zone. */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  return utc(date).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
}

/** "December 2026" for a month; "21 – 27 Dec 2026" for a week, in the reader's own order. */
export function periodLabel(cursor: string, span: CalendarSpan) {
  if (span === "month") return formatDate(cursor, { month: "long", year: "numeric" });
  const from = weekStart(cursor);
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).formatRange(utc(from), utc(addDays(from, 6)));
}
