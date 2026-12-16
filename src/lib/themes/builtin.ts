import type { Theme } from "./types";

type Neutral = Theme["colors"]["neutral"];

/** Build a neutral scale from a hue. Dark themes go light→dark, light themes are mirrored. */
function neutrals(hue: number, sat: number, mode: "dark" | "light"): Neutral {
  const dark = [98, 96, 90, 83, 65, 46, 34, 26, 16, 10, 5.5];
  const light = [9, 12, 20, 28, 40, 55, 72, 84, 91, 97, 99];
  const l = mode === "dark" ? dark : light;
  const stops = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] as const;
  return Object.fromEntries(
    stops.map((s, i) => [s, hsl(hue, s === "950" || s === "900" ? sat : sat * 0.7, l[i])]),
  ) as Neutral;
}

function hsl(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

export const BUILT_IN_THEMES: Theme[] = [
  {
    id: "midnight-aurora",
    name: "Midnight Aurora",
    description: "Deep night with violet and magenta light.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: { "50": "#fafafa", "100": "#f4f4f5", "200": "#e4e4e7", "300": "#d4d4d8", "400": "#a1a1aa", "500": "#71717a", "600": "#52525b", "700": "#3f3f46", "800": "#27272a", "900": "#18181b", "950": "#09090b" },
      ink: "#ffffff",
      onAccent: "#ffffff",
      accent: { "300": "#c4b5fd", "400": "#a78bfa", "500": "#8b5cf6", "600": "#7c3aed" },
      accent2: { "300": "#f0abfc", "400": "#e879f9", "500": "#d946ef" },
      aurora: ["#7c3aed", "#d946ef", "#06b6d4"],
    },
  },
  {
    id: "ocean-depths",
    name: "Ocean Depths",
    description: "Navy water lit by cyan and teal.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(215, 45, "dark"),
      ink: "#f0f9ff",
      onAccent: "#ffffff",
      accent: { "300": "#67e8f9", "400": "#22d3ee", "500": "#0891b2", "600": "#0e7490" },
      accent2: { "300": "#5eead4", "400": "#2dd4bf", "500": "#0d9488" },
      aurora: ["#0369a1", "#0d9488", "#4f46e5"],
    },
  },
  {
    id: "emerald-forest",
    name: "Emerald Forest",
    description: "Mossy greens with a lime glow.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(150, 30, "dark"),
      ink: "#f0fdf4",
      onAccent: "#ffffff",
      accent: { "300": "#6ee7b7", "400": "#34d399", "500": "#059669", "600": "#047857" },
      accent2: { "300": "#bef264", "400": "#a3e635", "500": "#65a30d" },
      aurora: ["#047857", "#65a30d", "#0f766e"],
    },
  },
  {
    id: "sunset-blaze",
    name: "Sunset Blaze",
    description: "Warm dusk in orange and rose.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(20, 25, "dark"),
      ink: "#fff7ed",
      onAccent: "#ffffff",
      accent: { "300": "#fdba74", "400": "#fb923c", "500": "#f97316", "600": "#ea580c" },
      accent2: { "300": "#fda4af", "400": "#fb7185", "500": "#e11d48" },
      aurora: ["#ea580c", "#e11d48", "#f59e0b"],
    },
  },
  {
    id: "neon-city",
    name: "Neon City",
    description: "Black glass, hot pink and electric yellow.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(285, 30, "dark"),
      ink: "#fdf4ff",
      onAccent: "#0a0a0a",
      accent: { "300": "#fde047", "400": "#facc15", "500": "#facc15", "600": "#eab308" },
      accent2: { "300": "#f9a8d4", "400": "#f472b6", "500": "#ec4899" },
      aurora: ["#db2777", "#7c3aed", "#facc15"],
    },
  },
  {
    id: "arctic-frost",
    name: "Arctic Frost",
    description: "Cool slate with icy blues.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: { "50": "#eceff4", "100": "#e5e9f0", "200": "#d8dee9", "300": "#c5ccd8", "400": "#9aa4b5", "500": "#6f7a8c", "600": "#4c566a", "700": "#434c5e", "800": "#3b4252", "900": "#2e3440", "950": "#242933" },
      ink: "#eceff4",
      onAccent: "#ffffff",
      accent: { "300": "#a3d0e0", "400": "#88c0d0", "500": "#5e81ac", "600": "#4c6f99" },
      accent2: { "300": "#b9e3dc", "400": "#8fbcbb", "500": "#6aa3a1" },
      aurora: ["#5e81ac", "#8fbcbb", "#b48ead"],
    },
  },
  {
    id: "royal-gold",
    name: "Royal Gold",
    description: "Velvet purple trimmed with gold.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(265, 35, "dark"),
      ink: "#fefce8",
      onAccent: "#1c1003",
      accent: { "300": "#fcd34d", "400": "#fbbf24", "500": "#f59e0b", "600": "#d97706" },
      accent2: { "300": "#fde68a", "400": "#fcd34d", "500": "#eab308" },
      aurora: ["#6d28d9", "#b45309", "#4c1d95"],
    },
  },
  {
    id: "graphite",
    name: "Graphite",
    description: "Pure monochrome. Calm and focused.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: { "50": "#fafafa", "100": "#f5f5f5", "200": "#e5e5e5", "300": "#d4d4d4", "400": "#a3a3a3", "500": "#737373", "600": "#525252", "700": "#404040", "800": "#262626", "900": "#171717", "950": "#0a0a0a" },
      ink: "#ffffff",
      onAccent: "#0a0a0a",
      accent: { "300": "#e5e5e5", "400": "#d4d4d4", "500": "#e5e5e5", "600": "#a3a3a3" },
      accent2: { "300": "#f5f5f5", "400": "#d4d4d4", "500": "#a3a3a3" },
      aurora: ["#525252", "#737373", "#404040"],
    },
  },
  {
    id: "daylight",
    name: "Daylight",
    description: "Bright and airy, with indigo and sky.",
    author: "Taskmanager",
    mode: "light",
    colors: {
      neutral: { "50": "#09090b", "100": "#18181b", "200": "#27272a", "300": "#3f3f46", "400": "#52525b", "500": "#71717a", "600": "#a1a1aa", "700": "#d4d4d8", "800": "#e4e4e7", "900": "#f4f4f5", "950": "#fafafa" },
      ink: "#18181b",
      onAccent: "#ffffff",
      accent: { "300": "#4f46e5", "400": "#6366f1", "500": "#6366f1", "600": "#4f46e5" },
      accent2: { "300": "#0284c7", "400": "#0ea5e9", "500": "#0ea5e9" },
      aurora: ["#818cf8", "#38bdf8", "#c084fc"],
      danger: "#dc2626",
    },
  },
  {
    id: "sakura",
    name: "Sakura",
    description: "Soft blossom pinks on warm paper.",
    author: "Taskmanager",
    mode: "light",
    colors: {
      neutral: neutrals(340, 20, "light"),
      ink: "#3b0d1e",
      onAccent: "#ffffff",
      accent: { "300": "#be185d", "400": "#db2777", "500": "#ec4899", "600": "#db2777" },
      accent2: { "300": "#c2410c", "400": "#fb923c", "500": "#f97316" },
      aurora: ["#f9a8d4", "#fdba74", "#c4b5fd"],
      danger: "#b91c1c",
    },
  },
  {
    id: "volcanic-ember",
    name: "Volcanic Ember",
    description: "Charcoal rock with glowing red and orange.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(15, 12, "dark"),
      ink: "#fff7ed",
      onAccent: "#ffffff",
      accent: { "300": "#fca5a5", "400": "#f87171", "500": "#ef4444", "600": "#dc2626" },
      accent2: { "300": "#fdba74", "400": "#fb923c", "500": "#f97316" },
      aurora: ["#b91c1c", "#ea580c", "#facc15"],
    },
  },
  {
    id: "lavender-dusk",
    name: "Lavender Dusk",
    description: "A purple evening sky fading into rose.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(265, 25, "dark"),
      ink: "#faf5ff",
      onAccent: "#ffffff",
      accent: { "300": "#d8b4fe", "400": "#c084fc", "500": "#a855f7", "600": "#9333ea" },
      accent2: { "300": "#fda4af", "400": "#fb7185", "500": "#f43f5e" },
      aurora: ["#7e22ce", "#e11d48", "#6366f1"],
    },
  },
  {
    id: "cyber-mint",
    name: "Cyber Mint",
    description: "Near-black terminal with mint and electric cyan.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(170, 10, "dark"),
      ink: "#ecfdf5",
      onAccent: "#022c22",
      accent: { "300": "#6ee7b7", "400": "#34d399", "500": "#10b981", "600": "#059669" },
      accent2: { "300": "#67e8f9", "400": "#22d3ee", "500": "#06b6d4" },
      aurora: ["#059669", "#0891b2", "#a3e635"],
    },
  },
  {
    id: "deep-space",
    name: "Deep Space",
    description: "Inky blue void with indigo and starlight blue.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(230, 35, "dark"),
      ink: "#eef2ff",
      onAccent: "#ffffff",
      accent: { "300": "#a5b4fc", "400": "#818cf8", "500": "#6366f1", "600": "#4f46e5" },
      accent2: { "300": "#93c5fd", "400": "#60a5fa", "500": "#3b82f6" },
      aurora: ["#312e81", "#1d4ed8", "#7c3aed"],
    },
  },
  {
    id: "copper-noir",
    name: "Copper Noir",
    description: "Espresso dark with burnished copper and amber.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(28, 18, "dark"),
      ink: "#fffbeb",
      onAccent: "#1c0f05",
      accent: { "300": "#fdba8c", "400": "#f59e6b", "500": "#d97745", "600": "#b45f33" },
      accent2: { "300": "#fcd34d", "400": "#fbbf24", "500": "#f59e0b" },
      aurora: ["#9a3412", "#b45309", "#78350f"],
    },
  },
  {
    id: "nordic-night",
    name: "Nordic Night",
    description: "Cool slate under ice blue and northern-light green.",
    author: "Taskmanager",
    mode: "dark",
    colors: {
      neutral: neutrals(210, 20, "dark"),
      ink: "#f8fafc",
      onAccent: "#0b1220",
      accent: { "300": "#bae6fd", "400": "#7dd3fc", "500": "#38bdf8", "600": "#0ea5e9" },
      accent2: { "300": "#86efac", "400": "#4ade80", "500": "#22c55e" },
      aurora: ["#0ea5e9", "#22c55e", "#6366f1"],
    },
  },
  {
    id: "paper-mint",
    name: "Paper Mint",
    description: "Clean white paper with teal and emerald ink.",
    author: "Taskmanager",
    mode: "light",
    colors: {
      neutral: neutrals(170, 12, "light"),
      ink: "#052e2b",
      onAccent: "#ffffff",
      accent: { "300": "#0f766e", "400": "#0d9488", "500": "#14b8a6", "600": "#0d9488" },
      accent2: { "300": "#047857", "400": "#10b981", "500": "#10b981" },
      aurora: ["#5eead4", "#6ee7b7", "#7dd3fc"],
      danger: "#b91c1c",
    },
  },
  {
    id: "citrus-morning",
    name: "Citrus Morning",
    description: "Warm cream with orange zest and lime.",
    author: "Taskmanager",
    mode: "light",
    colors: {
      neutral: neutrals(40, 25, "light"),
      ink: "#2a1606",
      onAccent: "#ffffff",
      accent: { "300": "#c2410c", "400": "#ea580c", "500": "#f97316", "600": "#ea580c" },
      accent2: { "300": "#4d7c0f", "400": "#84cc16", "500": "#65a30d" },
      aurora: ["#fdba74", "#bef264", "#fde68a"],
      danger: "#b91c1c",
    },
  },
];

export const DEFAULT_THEME_ID = "midnight-aurora";
