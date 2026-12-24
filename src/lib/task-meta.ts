/** Shared (client + server) task constants. */
export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_META: Record<Priority, { label: string; color: string; rank: number }> = {
  urgent: { label: "Urgent", color: "#f87171", rank: 0 },
  high: { label: "High", color: "#fb923c", rank: 1 },
  medium: { label: "Medium", color: "#60a5fa", rank: 2 },
  low: { label: "Low", color: "#94a3b8", rank: 3 },
};

/** "Today", "Tomorrow", "3d overdue", "Fri 19 Dec"… from a YYYY-MM-DD string. */
export function describeDue(due: string | null, done: boolean): { text: string; tone: "overdue" | "soon" | "normal" | "done" } | null {
  if (!due) return null;
  const [y, m, d] = due.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date.getTime() - today.getTime()) / 86400000);
  const fmt = date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  if (done) return { text: fmt, tone: "done" };
  if (days < 0) return { text: `${-days}d overdue`, tone: "overdue" };
  if (days === 0) return { text: "Today", tone: "soon" };
  if (days === 1) return { text: "Tomorrow", tone: "soon" };
  if (days < 7) return { text: date.toLocaleDateString(undefined, { weekday: "long" }), tone: "normal" };
  return { text: fmt, tone: "normal" };
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const MAX_SUBTASKS = 200;
