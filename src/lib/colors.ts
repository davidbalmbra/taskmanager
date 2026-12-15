/** Colour palette shared by projects, statuses and avatars. */
export const COLORS = {
  slate: { hex: "#94a3b8", from: "#64748b", to: "#94a3b8" },
  red: { hex: "#f87171", from: "#ef4444", to: "#fb7185" },
  orange: { hex: "#fb923c", from: "#f97316", to: "#fbbf24" },
  amber: { hex: "#fbbf24", from: "#f59e0b", to: "#fde047" },
  emerald: { hex: "#34d399", from: "#10b981", to: "#6ee7b7" },
  teal: { hex: "#2dd4bf", from: "#14b8a6", to: "#67e8f9" },
  cyan: { hex: "#22d3ee", from: "#06b6d4", to: "#7dd3fc" },
  blue: { hex: "#60a5fa", from: "#3b82f6", to: "#818cf8" },
  violet: { hex: "#a78bfa", from: "#8b5cf6", to: "#c084fc" },
  fuchsia: { hex: "#e879f9", from: "#d946ef", to: "#f472b6" },
  pink: { hex: "#f472b6", from: "#ec4899", to: "#fda4af" },
} as const;

export type ColorName = keyof typeof COLORS;
export const COLOR_NAMES = Object.keys(COLORS) as ColorName[];

export function color(name: string) {
  return COLORS[(name as ColorName) in COLORS ? (name as ColorName) : "violet"];
}

export function gradient(name: string) {
  const c = color(name);
  return `linear-gradient(135deg, ${c.from}, ${c.to})`;
}
