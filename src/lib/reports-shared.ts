/** Date ranges the reports page offers, in days. */
export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

/** What someone did, grouped for charts. The order is the stacking order and the colour order. */
export const ACTIONS = [
  { key: "added", label: "Tasks added" },
  { key: "done", label: "Marked done" },
  { key: "comments", label: "Comments" },
  { key: "moved", label: "Other status changes" },
  { key: "edits", label: "Edits and files" },
] as const;
export type ActionKey = (typeof ACTIONS)[number]["key"];
export type ActionCounts = Record<ActionKey, number>;
