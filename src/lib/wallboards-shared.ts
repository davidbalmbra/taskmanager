import { COLOR_NAMES } from "./colors";

/**
 * Wallboards: full-screen dashboards for an office TV, opened through a long public link.
 * Everything here is safe for the browser. The widget list below is the single source of truth:
 * the editor builds its settings from it, and `sanitizeConfig` checks saved boards against it.
 */
export const COLS = 12;
export const ROWS = 8;
export const MAX_PAGES = 8;
export const MAX_WIDGETS = 24;

type Choice = { value: string; label: string };
type Base = { key: string; label: string; showIf?: (o: Options) => boolean };
export type Field =
  | (Base & { type: "select"; choices: Choice[]; def: string })
  | (Base & { type: "number"; min: number; max: number; def: number })
  | (Base & { type: "text" | "textarea"; def: string; max: number; placeholder?: string })
  | (Base & { type: "toggle"; def: boolean })
  | (Base & { type: "date" | "time" | "timezone"; def: string })
  | (Base & { type: "status"; def: number });

export type Options = Record<string, string | number | boolean>;
export type Rect = { x: number; y: number; w: number; h: number };
export type Widget = Rect & {
  id: string;
  type: WidgetType;
  /** Empty shows the widget's own name. */
  title: string;
  showTitle: boolean;
  /** A palette colour, or "theme" to follow the board's theme. */
  accent: string;
  /** Only these projects; empty means everything the board covers. */
  projectIds: string[];
  options: Options;
};
export type WallPage = { id: string; name: string; widgets: Widget[] };
export type WallConfig = {
  /** Theme id, or "" for the workspace default. */
  theme: string;
  background: (typeof BACKGROUNDS)[number]["value"];
  cards: (typeof CARD_STYLES)[number]["value"];
  transition: (typeof TRANSITIONS)[number]["value"];
  /** Percent, 70-150. */
  textScale: number;
  /** Space between widgets, in pixels on a 1080p screen. */
  gap: number;
  corners: number;
  rotateSeconds: number;
  header: { show: boolean; clock: boolean; appName: boolean };
  /** Full-screen confetti when a task gets finished. */
  celebrate: boolean;
  /** What people who open the link can see. */
  privacy: { names: (typeof NAME_MODES)[number]["value"]; photos: boolean; titles: boolean };
  /** Projects this board covers; empty means all (archived and personal lists never show). */
  projectIds: string[];
  pages: WallPage[];
};

export const BACKGROUNDS = [
  { value: "aurora", label: "Aurora" },
  { value: "stars", label: "Starfield" },
  { value: "waves", label: "Waves" },
  { value: "grid", label: "Moving grid" },
  { value: "bubbles", label: "Bubbles" },
  { value: "none", label: "Plain" },
] as const;
export const CARD_STYLES = [
  { value: "glass", label: "Glass" },
  { value: "solid", label: "Solid" },
  { value: "outline", label: "Outline" },
  { value: "none", label: "No cards" },
] as const;
export const TRANSITIONS = [
  { value: "slide", label: "Slide" },
  { value: "fade", label: "Fade" },
  { value: "zoom", label: "Zoom" },
  { value: "flip", label: "Flip" },
  { value: "scatter", label: "Scatter" },
] as const;
export const NAME_MODES = [
  { value: "full", label: "Full names" },
  { value: "first", label: "First names only" },
  { value: "initials", label: "Initials" },
  { value: "hidden", label: "Hidden" },
] as const;

const DAYS: Choice[] = [
  { value: "7", label: "Last 7 days" },
  { value: "14", label: "Last 14 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];
const daysField = (def = "14", showIf?: Base["showIf"]): Field => ({ key: "days", label: "Period", type: "select", choices: DAYS, def, showIf });

export const STAT_METRICS: Choice[] = [
  { value: "open", label: "Open tasks" },
  { value: "overdue", label: "Overdue" },
  { value: "dueToday", label: "Due today" },
  { value: "dueWeek", label: "Due in the next 7 days" },
  { value: "doneToday", label: "Completed today" },
  { value: "done", label: "Completed in a period" },
  { value: "created", label: "Created in a period" },
  { value: "onTime", label: "Finished on time (%)" },
  { value: "cycle", label: "Typical days to finish" },
  { value: "status", label: "Tasks in a status" },
];
const PERIOD_METRICS = ["done", "created", "onTime", "cycle"];

export type WidgetDef = { name: string; hint: string; size: [w: number, h: number]; min: [w: number, h: number]; data: boolean; fields: Field[] };

export const WIDGETS = {
  stat: {
    name: "Big number",
    hint: "One number that counts up",
    size: [3, 2],
    min: [2, 1],
    data: true,
    fields: [
      { key: "metric", label: "Number", type: "select", choices: STAT_METRICS, def: "open" },
      daysField("7", (o) => PERIOD_METRICS.includes(String(o.metric))),
      { key: "statusId", label: "Status", type: "status", def: 0, showIf: (o) => o.metric === "status" },
      { key: "spark", label: "Show the trend line", type: "toggle", def: true, showIf: (o) => ["open", "doneToday", "done", "created"].includes(String(o.metric)) },
    ],
  },
  goal: {
    name: "Goal",
    hint: "A ring that fills as tasks get done",
    size: [3, 4],
    min: [2, 2],
    data: true,
    fields: [
      { key: "target", label: "Tasks to complete", type: "number", min: 1, max: 9999, def: 20 },
      {
        key: "period", label: "Every", type: "select", def: "week",
        choices: [{ value: "day", label: "Day" }, { value: "week", label: "Week (from Monday)" }, { value: "month", label: "Month" }],
      },
    ],
  },
  trend: {
    name: "Trend",
    hint: "Created and completed, day by day",
    size: [6, 4],
    min: [3, 2],
    data: true,
    fields: [daysField("14")],
  },
  breakdown: {
    name: "Breakdown",
    hint: "Tasks by status or priority",
    size: [4, 4],
    min: [2, 2],
    data: true,
    fields: [
      { key: "by", label: "Split by", type: "select", def: "status", choices: [{ value: "status", label: "Status" }, { value: "priority", label: "Priority (open tasks)" }] },
      { key: "style", label: "Style", type: "select", def: "donut", choices: [{ value: "donut", label: "Donut" }, { value: "bars", label: "Bars" }] },
    ],
  },
  projects: {
    name: "Projects",
    hint: "Progress ring for each project",
    size: [4, 4],
    min: [2, 2],
    data: true,
    fields: [
      {
        key: "sort", label: "Order", type: "select", def: "open",
        choices: [{ value: "open", label: "Most open tasks" }, { value: "progress", label: "Furthest along" }, { value: "overdue", label: "Most overdue" }, { value: "name", label: "Name" }],
      },
      { key: "limit", label: "How many", type: "number", min: 1, max: 24, def: 6 },
    ],
  },
  leaders: {
    name: "Leaderboard",
    hint: "Who finished the most",
    size: [4, 4],
    min: [2, 2],
    data: true,
    fields: [daysField("7"), { key: "limit", label: "How many people", type: "number", min: 1, max: 20, def: 6 }],
  },
  workload: {
    name: "Workload",
    hint: "Open tasks per person",
    size: [4, 4],
    min: [2, 2],
    data: true,
    fields: [
      { key: "limit", label: "How many people", type: "number", min: 1, max: 20, def: 6 },
      { key: "unassigned", label: "Include unassigned", type: "toggle", def: true },
    ],
  },
  tasks: {
    name: "Task list",
    hint: "Overdue, due soon, urgent and more",
    size: [4, 4],
    min: [3, 2],
    data: true,
    fields: [
      {
        key: "show", label: "Show", type: "select", def: "soon",
        choices: [
          { value: "soon", label: "Due next (overdue first)" },
          { value: "overdue", label: "Overdue" },
          { value: "today", label: "Due today" },
          { value: "urgent", label: "Urgent and high priority" },
          { value: "status", label: "In a status" },
          { value: "newest", label: "Newest open tasks" },
          { value: "done", label: "Just completed" },
        ],
      },
      { key: "statusId", label: "Status", type: "status", def: 0, showIf: (o) => o.show === "status" },
      { key: "limit", label: "Most tasks to show", type: "number", min: 1, max: 50, def: 20 },
    ],
  },
  activity: {
    name: "Live activity",
    hint: "What's happening right now",
    size: [4, 4],
    min: [3, 2],
    data: true,
    fields: [{ key: "limit", label: "Most items to show", type: "number", min: 3, max: 30, def: 15 }],
  },
  heatmap: {
    name: "Heatmap",
    hint: "Completed tasks, week by week",
    size: [6, 3],
    min: [3, 2],
    data: true,
    fields: [{ key: "weeks", label: "Period", type: "select", def: "26", choices: [{ value: "13", label: "3 months" }, { value: "26", label: "6 months" }, { value: "52", label: "A year" }] }],
  },
  ticker: {
    name: "Ticker",
    hint: "A scrolling strip of news",
    size: [12, 1],
    min: [4, 1],
    data: true,
    fields: [
      {
        key: "source", label: "Shows", type: "select", def: "activity",
        choices: [{ value: "activity", label: "Latest activity" }, { value: "due", label: "Upcoming due dates" }, { value: "text", label: "My own text" }],
      },
      { key: "text", label: "Text (one item per line)", type: "textarea", def: "Welcome to the office", max: 1000, showIf: (o) => o.source === "text" },
      { key: "speed", label: "Speed", type: "select", def: "normal", choices: [{ value: "slow", label: "Slow" }, { value: "normal", label: "Normal" }, { value: "fast", label: "Fast" }] },
    ],
  },
  clock: {
    name: "Clock",
    hint: "Flipping digits or an analogue face",
    size: [3, 2],
    min: [2, 1],
    data: false,
    fields: [
      { key: "style", label: "Style", type: "select", def: "digital", choices: [{ value: "digital", label: "Digital" }, { value: "analog", label: "Analogue" }] },
      { key: "hour12", label: "12-hour clock", type: "toggle", def: false, showIf: (o) => o.style === "digital" },
      { key: "seconds", label: "Show seconds", type: "toggle", def: true },
      { key: "date", label: "Show the date", type: "toggle", def: true },
      { key: "zone", label: "Time zone (blank = the screen's own)", type: "timezone", def: "" },
    ],
  },
  countdown: {
    name: "Countdown",
    hint: "Days, hours and minutes to a big date",
    size: [4, 2],
    min: [3, 1],
    data: false,
    fields: [
      { key: "date", label: "Date", type: "date", def: "" },
      { key: "time", label: "Time", type: "time", def: "09:00" },
      { key: "done", label: "Message when it's reached", type: "text", def: "It's here!", max: 80 },
    ],
  },
  text: {
    name: "Message",
    hint: "A headline or announcement",
    size: [4, 2],
    min: [2, 1],
    data: false,
    fields: [
      { key: "body", label: "Message", type: "textarea", def: "Great work, team!", max: 600 },
      { key: "size", label: "Size", type: "select", def: "l", choices: [{ value: "s", label: "Small" }, { value: "m", label: "Medium" }, { value: "l", label: "Large" }, { value: "xl", label: "Huge" }] },
      { key: "align", label: "Align", type: "select", def: "center", choices: [{ value: "left", label: "Left" }, { value: "center", label: "Centre" }] },
      {
        key: "effect", label: "Animation", type: "select", def: "shimmer",
        choices: [{ value: "none", label: "None" }, { value: "shimmer", label: "Shimmer" }, { value: "wave", label: "Wave" }, { value: "type", label: "Typewriter" }, { value: "pulse", label: "Pulse" }],
      },
    ],
  },
} satisfies Record<string, WidgetDef>;

export type WidgetType = keyof typeof WIDGETS;
export const WIDGET_TYPES = Object.keys(WIDGETS) as WidgetType[];
export const widgetDef = (t: WidgetType): WidgetDef => WIDGETS[t];

/** The heading a widget shows when it has no title of its own. */
export function widgetTitle(w: Widget, statuses?: { id: number; name: string }[]) {
  if (w.title) return w.title;
  const pick = (key: string) => {
    const f = widgetDef(w.type).fields.find((x) => x.key === key);
    return f?.type === "select" ? (f.choices.find((c) => c.value === w.options[key])?.label ?? "") : "";
  };
  const status = statuses?.find((s) => s.id === w.options.statusId)?.name;
  const days = `last ${w.options.days} days`;
  switch (w.type) {
    case "stat":
      if (w.options.metric === "status") return status ?? "Tasks in a status";
      if (w.options.metric === "done") return `Completed, ${days}`;
      if (w.options.metric === "created") return `Created, ${days}`;
      if (w.options.metric === "onTime") return `Finished on time, ${days}`;
      if (w.options.metric === "cycle") return `Typical days to finish, ${days}`;
      return pick("metric");
    case "tasks":
      return w.options.show === "status" ? (status ?? "In a status") : pick("show").replace(" (overdue first)", "");
    case "breakdown":
      return w.options.by === "priority" ? "Open tasks by priority" : "Tasks by status";
    case "goal":
      return { day: "Today's goal", week: "This week's goal", month: "This month's goal" }[String(w.options.period)] ?? "Goal";
    case "leaders":
      return `Leaderboard, ${days}`;
    case "trend":
      return `Created and completed, ${days}`;
    case "heatmap":
      return "Completed tasks";
    default:
      return widgetDef(w.type).name;
  }
}

/* ---------- Data the server sends for each widget ---------- */

/** Someone on the board, already reduced to what the privacy settings allow. */
export type WallPerson = { key: string; name: string; photo: string | null };
export type WallTask = { id: string; title: string; priority: "urgent" | "high" | "medium" | "low"; due: string | null; dueIn: number | null; status: string; statusColor: string; project: string; color: string; people: WallPerson[] };
export type WallNews = { id: string; who: WallPerson | null; verb: string; strong: string | null; title: string; project: string; color: string; at: string; done: boolean };
export type WidgetData =
  | { kind: "stat"; value: number | null; unit: "" | "%" | "d"; spark: number[]; delta: number | null; goodUp: boolean | null; tone: "bad" | "plain" }
  | { kind: "goal"; value: number; target: number }
  | { kind: "trend"; dates: string[]; created: number[]; completed: number[] }
  | { kind: "breakdown"; items: { key: string; label: string; color: string; value: number }[] }
  | { kind: "projects"; items: { id: string; name: string; color: string; icon: string; total: number; done: number; open: number; overdue: number }[] }
  | { kind: "people"; items: { who: WallPerson; value: number; overdue: number }[] }
  | { kind: "tasks"; items: WallTask[]; total: number }
  | { kind: "news"; items: WallNews[] }
  | { kind: "heatmap"; days: { date: string; count: number }[]; max: number; total: number }
  | { kind: "ticker"; items: { id: string; text: string; color: string }[] };

export type WallPayload = {
  /** Changes when the app restarts, so screens reload themselves after an upgrade. */
  boot: string;
  name: string;
  appName: string;
  themeCss: string;
  config: WallConfig;
  statuses: { id: number; name: string }[];
  data: Record<string, WidgetData>;
  /** The newest finished task. When `key` changes, the board celebrates. */
  latestDone: { key: string; title: string; project: string; who: WallPerson[] } | null;
};

/* ---------- Building and checking boards ---------- */

export const newId = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

function defaults(type: WidgetType): Options {
  return Object.fromEntries(widgetDef(type).fields.map((f) => [f.key, f.def]));
}

export function makeWidget(type: WidgetType, rect: Partial<Rect> = {}, extra: Partial<Omit<Widget, "options">> & { options?: Options } = {}): Widget {
  const [w, h] = widgetDef(type).size;
  return {
    id: newId(), type, title: "", showTitle: !["clock", "text", "ticker"].includes(type), accent: "theme", projectIds: [],
    x: 0, y: 0, w, h, ...rect, ...extra, options: { ...defaults(type), ...extra.options },
  };
}

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** First gap of this size, reading left to right, top to bottom. */
export function findSpot(taken: Rect[], w: number, h: number): Rect | null {
  for (let y = 0; y + h <= ROWS; y++)
    for (let x = 0; x + w <= COLS; x++) {
      const r = { x, y, w, h };
      if (!taken.some((t) => overlaps(t, r))) return r;
    }
  return null;
}

/**
 * Put one widget somewhere, moving whatever it lands on out of the way: into the space it left
 * if that fits, else the first gap. Returns null when there's no room.
 */
export function placeWidget(widgets: Widget[], id: string, rect: Rect): Widget[] | null {
  const me = widgets.find((w) => w.id === id);
  if (!me || rect.x < 0 || rect.y < 0 || rect.x + rect.w > COLS || rect.y + rect.h > ROWS) return null;
  const others = widgets.filter((w) => w.id !== id);
  const hit = others.filter((w) => overlaps(w, rect));
  const settled: Widget[] = [...others.filter((w) => !hit.includes(w)), { ...me, ...rect }];
  for (const w of [...hit].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const free = (r: Rect) => r.x >= 0 && r.y >= 0 && r.x + r.w <= COLS && r.y + r.h <= ROWS && !settled.some((s) => overlaps(s, r));
    // Swapping keeps the widget's place relative to the one being moved.
    const swap = { x: w.x - rect.x + me.x, y: w.y - rect.y + me.y, w: w.w, h: w.h };
    const spot = free(swap) ? swap : findSpot(settled, w.w, w.h);
    if (!spot) return null;
    settled.push({ ...w, ...spot });
  }
  return widgets.map((w) => settled.find((s) => s.id === w.id)!);
}

const clamp = (v: unknown, min: number, max: number, def: number) => {
  const n = typeof v === "number" ? v : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};
const str = (v: unknown, max: number, def = "") => (typeof v === "string" ? v.slice(0, max) : def);
const oneOf = <T extends string>(v: unknown, list: readonly { value: T }[], def: T): T => list.find((x) => x.value === v)?.value ?? def;
const bool = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const uuids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 500) : []);
const widgetId = (v: unknown, used: Set<string>) => {
  const id = typeof v === "string" && /^[a-z0-9]{4,24}$/.test(v) && !used.has(v) ? v : newId();
  used.add(id);
  return id;
};

export function validZone(z: string) {
  if (!z) return true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

function cleanOption(f: Field, v: unknown): string | number | boolean {
  switch (f.type) {
    case "select": return oneOf(v, f.choices, f.def);
    case "number": return clamp(v, f.min, f.max, f.def);
    case "status": return clamp(v, 0, Number.MAX_SAFE_INTEGER, 0);
    case "toggle": return bool(v, f.def);
    case "date": return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : f.def;
    case "time": return typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : f.def;
    case "timezone": return typeof v === "string" && v.length < 64 && validZone(v) ? v : "";
    default: return str(v, f.max, f.def);
  }
}

/** Turn anything (a saved board, or what a browser sent) into a valid board. Unknown parts fall back to defaults. */
export function sanitizeConfig(input: unknown): WallConfig {
  const c = obj(input);
  const header = obj(c.header);
  const privacy = obj(c.privacy);
  const used = new Set<string>();
  const pages = (Array.isArray(c.pages) ? c.pages : []).slice(0, MAX_PAGES).map((raw, i): WallPage => {
    const p = obj(raw);
    const widgets = (Array.isArray(p.widgets) ? p.widgets : [])
      .map(obj)
      .filter((w) => typeof w.type === "string" && Object.hasOwn(WIDGETS, w.type))
      .slice(0, MAX_WIDGETS)
      .map((w): Widget => {
        const type = w.type as WidgetType;
        const def = widgetDef(type);
        const width = clamp(w.w, def.min[0], COLS, def.size[0]);
        const height = clamp(w.h, def.min[1], ROWS, def.size[1]);
        const o = obj(w.options);
        return {
          id: widgetId(w.id, used),
          type,
          title: str(w.title, 80),
          showTitle: bool(w.showTitle, true),
          accent: typeof w.accent === "string" && (COLOR_NAMES as string[]).includes(w.accent) ? w.accent : "theme",
          projectIds: uuids(w.projectIds),
          w: width,
          h: height,
          x: clamp(w.x, 0, COLS - width, 0),
          y: clamp(w.y, 0, ROWS - height, 0),
          options: Object.fromEntries(def.fields.map((f) => [f.key, cleanOption(f, o[f.key])])),
        };
      });
    return { id: widgetId(p.id, used), name: str(p.name, 40).trim() || `Screen ${i + 1}`, widgets };
  });
  return {
    theme: str(c.theme, 48),
    background: oneOf(c.background, BACKGROUNDS, "aurora"),
    cards: oneOf(c.cards, CARD_STYLES, "glass"),
    transition: oneOf(c.transition, TRANSITIONS, "slide"),
    textScale: clamp(c.textScale, 70, 150, 100),
    gap: clamp(c.gap, 0, 48, 20),
    corners: clamp(c.corners, 0, 48, 24),
    rotateSeconds: clamp(c.rotateSeconds, 5, 600, 20),
    header: { show: bool(header.show, true), clock: bool(header.clock, true), appName: bool(header.appName, true) },
    celebrate: bool(c.celebrate, true),
    privacy: { names: oneOf(privacy.names, NAME_MODES, "first"), photos: bool(privacy.photos, true), titles: bool(privacy.titles, true) },
    projectIds: uuids(c.projectIds),
    pages: pages.length ? pages : [{ id: widgetId(null, used), name: "Screen 1", widgets: [] }],
  };
}

export const TEMPLATES = [
  { id: "overview", name: "Team overview", hint: "Numbers, trends, projects and live activity" },
  { id: "deadlines", name: "Deadlines", hint: "What's overdue, due today and coming up" },
  { id: "celebrate", name: "Wins", hint: "Goals, leaderboard and just-finished tasks" },
  { id: "tour", name: "Full tour", hint: "Three screens that take turns" },
  { id: "blank", name: "Blank", hint: "Start from an empty screen" },
] as const;
export type TemplateId = (typeof TEMPLATES)[number]["id"];

export function templateConfig(id: TemplateId): WallConfig {
  const W = makeWidget;
  const overview = () => [
    W("stat", { x: 0, y: 0 }, { accent: "blue", options: { metric: "open" } }),
    W("stat", { x: 3, y: 0 }, { accent: "emerald", options: { metric: "doneToday" } }),
    W("stat", { x: 6, y: 0 }, { accent: "red", options: { metric: "overdue" } }),
    W("stat", { x: 9, y: 0 }, { accent: "amber", options: { metric: "dueToday" } }),
    W("trend", { x: 0, y: 2, w: 5, h: 3 }),
    W("projects", { x: 0, y: 5, w: 5, h: 2 }),
    W("breakdown", { x: 5, y: 2, w: 3, h: 5 }),
    W("activity", { x: 8, y: 2, w: 4, h: 5 }),
    W("ticker", { x: 0, y: 7 }, { options: { source: "due" } }),
  ];
  const deadlines = () => [
    W("clock", { x: 0, y: 0, w: 4, h: 2 }),
    W("stat", { x: 4, y: 0, w: 4 }, { accent: "red", options: { metric: "overdue" } }),
    W("stat", { x: 8, y: 0, w: 4 }, { accent: "amber", options: { metric: "dueWeek" } }),
    W("tasks", { x: 0, y: 2, w: 4, h: 6 }, { accent: "red", options: { show: "overdue" } }),
    W("tasks", { x: 4, y: 2, w: 4, h: 6 }, { accent: "amber", options: { show: "today" } }),
    W("tasks", { x: 8, y: 2, w: 4, h: 6 }, { accent: "violet", options: { show: "urgent" } }),
  ];
  const wins = () => [
    W("goal", { x: 0, y: 0, w: 4, h: 5 }),
    W("leaders", { x: 4, y: 0, w: 4, h: 5 }),
    W("tasks", { x: 8, y: 0, w: 4, h: 5 }, { accent: "emerald", options: { show: "done" } }),
    W("heatmap", { x: 0, y: 5, w: 8, h: 3 }),
    W("text", { x: 8, y: 5, w: 4, h: 3 }),
  ];
  const pages: WallPage[] =
    id === "blank" ? [] :
    id === "deadlines" ? [{ id: newId(), name: "Deadlines", widgets: deadlines() }] :
    id === "celebrate" ? [{ id: newId(), name: "Wins", widgets: wins() }] :
    id === "tour" ? [
      { id: newId(), name: "Overview", widgets: overview() },
      { id: newId(), name: "Deadlines", widgets: deadlines() },
      { id: newId(), name: "Wins", widgets: wins() },
    ] :
    [{ id: newId(), name: "Overview", widgets: overview() }];
  return sanitizeConfig({ pages, background: id === "deadlines" ? "grid" : id === "celebrate" ? "stars" : "aurora" });
}
