/**
 * Chart colours. Slots 1 and 2 of the validated categorical palette, each with its own step for
 * light and dark themes (the theme sets `color-scheme`, so light-dark() picks the right one).
 */
export const SERIES = {
  created: "light-dark(#257de0, #338ced)",
  completed: "light-dark(#f47230, #e76624)",
  open: "light-dark(#257de0, #338ced)",
} as const;

/** Sequential single-hue (green) steps for the completion heatmap, from "none" to "most". */
export const HEAT = [
  "light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.06))",
  "light-dark(#9be9a8, #0e4429)",
  "light-dark(#40c463, #006d32)",
  "light-dark(#30a14e, #26a641)",
  "light-dark(#216e39, #39d353)",
] as const;
