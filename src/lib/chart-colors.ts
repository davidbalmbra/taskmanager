/**
 * Chart colours. Slots 1 and 2 of the validated categorical palette, each with its own step for
 * light and dark themes (the theme sets `color-scheme`, so light-dark() picks the right one).
 */
export const SERIES = {
  created: "light-dark(#257de0, #338ced)",
  completed: "light-dark(#f47230, #e76624)",
  open: "light-dark(#257de0, #338ced)",
} as const;

/** Kinds of activity in a person's report: slots 1-5 of the same palette, in ACTIONS order. */
export const ACTION_COLORS = {
  added: "light-dark(#257de0, #338ced)",
  done: "light-dark(#f47230, #e76624)",
  comments: "light-dark(#00b894, #00a888)",
  moved: "light-dark(#f2a600, #d28e05)",
  edits: "light-dark(#ee7fac, #e24d8b)",
} as const;

/** The quieter line for "the period before" in comparisons. */
export const PREVIOUS = "color-mix(in oklab, var(--color-zinc-500) 80%, transparent)";

/**
 * Steps for the completion heatmap, from "none" to "most". They are strengths of the active
 * theme's accent (and its ink for empty days), so they follow theme changes and custom themes.
 */
export const HEAT = [
  "color-mix(in oklab, var(--color-white) 6%, transparent)",
  "color-mix(in oklab, var(--color-violet-500) 28%, transparent)",
  "color-mix(in oklab, var(--color-violet-500) 50%, transparent)",
  "color-mix(in oklab, var(--color-violet-500) 74%, transparent)",
  "var(--color-violet-500)",
] as const;
