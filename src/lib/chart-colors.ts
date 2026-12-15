/**
 * Chart colours. Slots 1 and 2 of the validated categorical palette, each with its own step for
 * light and dark themes (the theme sets `color-scheme`, so light-dark() picks the right one).
 */
export const SERIES = {
  created: "light-dark(#257de0, #338ced)",
  completed: "light-dark(#f47230, #e76624)",
  open: "light-dark(#257de0, #338ced)",
} as const;
