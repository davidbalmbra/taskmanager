"use client";

import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, CalendarRange, ChevronRight, CircleDashed, Crosshair, Plus, UserRound } from "lucide-react";
import type { TaskListItem } from "@/lib/tasks";
import { color } from "@/lib/colors";
import { Avatar, Button, Card, cn } from "@/components/ui";
import { AvatarStack, DoneCheck, PriorityIcon, StatusDot, StatusPill, type StatusLite } from "./bits";
import { localToday } from "./repeat-fields";
import { SubtaskRing } from "./subtask-ring";
import type { TaskViewProps } from "./task-views";

/**
 * A Gantt-style chart of a task list. Bars run from a task's start date to its due date; drag one to
 * move it, or drag an end to change just that date. Tasks with no dates get an empty row to draw on.
 *
 * Horizontal positions are counted in days from today, so adding days at the left edge (which
 * happens as you scroll) only shifts the canvas and never re-animates the bars.
 */

const DAY = 86400000;
const toDay = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const toIso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const weekday = (n: number) => new Date(n * DAY).getUTCDay();
const fmt = (n: number, o: Intl.DateTimeFormatOptions) => new Date(n * DAY).toLocaleDateString(undefined, { timeZone: "UTC", ...o });
const short = (n: number) => fmt(n, { weekday: "short", day: "numeric", month: "short" });

const ZOOMS = { day: { label: "Days", px: 44 }, week: { label: "Weeks", px: 18 }, month: { label: "Months", px: 6 } } as const;
type Zoom = keyof typeof ZOOMS;
const GROUPINGS = { status: "Status", person: "Person" } as const;
type Grouping = keyof typeof GROUPINGS;

const ROW = 42;
const HEAD = 40;
const RULER = 50;
/** How far from today a task's dates may stretch the canvas by themselves. Beyond that, use the arrow on its row. */
const REACH = 730;
/** Above this many rows only those near the viewport are drawn. */
const MANY = 120;
const SPRING = { type: "spring", stiffness: 320, damping: 32 } as const;
const SNAP = { type: "spring", stiffness: 700, damping: 42 } as const;

type Span = { s: number; e: number; hasStart: boolean; hasDue: boolean };

/** The days a task's bar covers, or null if it has no dates. A lone date is a one-day bar. */
function spanOf(t: TaskListItem, today: number, done: boolean): Span | null {
  const start = t.startDate ? toDay(t.startDate) : null;
  const due = t.dueDate ? toDay(t.dueDate) : null;
  if (due !== null) return { s: Math.min(start ?? due, due), e: due, hasStart: start !== null, hasDue: true };
  // Started with no end in sight: runs up to today and fades out.
  if (start !== null) return { s: start, e: done ? start : Math.max(start, today), hasStart: true, hasDue: false };
  return null;
}

type Mode = "move" | "start" | "end" | "draw";
type Drag = { key: string; id: string; mode: Mode; s: number; e: number; x: number; y: number };
type Tip = { task: TaskListItem; span: Span; x: number; y: number };

type Group = { key: string; label: string; icon: ReactNode; statusId?: number; tasks: TaskListItem[] };
type Item = { kind: "head"; key: string; y: number; group: Group } | { kind: "task"; key: string; y: number; task: TaskListItem; index: number };

type Marks = Record<string, number>;
/** Marks a row for a one-off effect, and forgets it once the effect has played. */
function mark(set: React.Dispatch<React.SetStateAction<Marks>>, key: string) {
  const id = Date.now();
  set((m) => ({ ...m, [key]: id }));
  setTimeout(() => set((m) => (m[key] === id ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== key)) : m)), 1600);
}

/** What the user last picked, remembered in this browser. */
function remembered<T extends string>(key: string, allowed: Record<T, unknown>, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    if (v && v in allowed) return v as T;
  } catch {}
  return fallback;
}
function remember(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {}
}

const noop = () => () => {};

export function TimelineView(props: TaskViewProps) {
  // "Today" and the saved zoom belong to the browser, so nothing date-based is drawn on the server.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return <Card className="h-96 animate-pulse">{null}</Card>;
  return <Timeline {...props} />;
}

function Timeline({ tasks, statuses, allStatuses, members, personal, flashes, onOpen, onToggle, onPatch, onCreate }: TaskViewProps) {
  const reduced = useReducedMotion();
  const today = toDay(localToday());
  const [zoom, setZoomState] = useState<Zoom>(() => remembered("tm-timeline-zoom", ZOOMS, "week"));
  const [groupingState, setGroupingState] = useState<Grouping>(() => remembered("tm-timeline-group", GROUPINGS, "status"));
  const grouping = personal ? "status" : groupingState;
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [drag, setDrag] = useState<Drag | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [landed, setLanded] = useState<Marks>({});
  const [bursts, setBursts] = useState<Marks>({});
  const px = ZOOMS[zoom].px;

  const statusById = useMemo(() => new Map(allStatuses.map((s) => [s.id, s])), [allStatuses]);
  const isDone = useCallback((t: TaskListItem) => Boolean(t.statusId && statusById.get(t.statusId)?.isDone), [statusById]);

  // ── Rows ──────────────────────────────────────────────────────────────
  const groups = useMemo<Group[]>(() => {
    const shown = new Set(statuses.map((s) => s.id));
    const at = (t: TaskListItem) => spanOf(t, today, false)?.s ?? Infinity;
    const end = (t: TaskListItem) => spanOf(t, today, false)?.e ?? Infinity;
    const cmp = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
    const list = tasks
      .filter((t) => t.statusId === null || !statusById.has(t.statusId) || shown.has(t.statusId))
      .sort((a, b) => cmp(at(a), at(b)) || cmp(end(a), end(b)) || a.title.localeCompare(b.title));
    const loose = (icon: ReactNode, key: string, label: string, items: TaskListItem[]) => (items.length ? [{ key, label, icon, tasks: items }] : []);
    if (grouping === "person")
      return [
        ...members.map((m) => ({ key: `u${m.id}`, label: m.name, icon: <Avatar name={m.name} userId={m.id} size={20} />, tasks: list.filter((t) => t.assigneeIds.includes(m.id)) })).filter((g) => g.tasks.length),
        ...loose(<UserRound size={15} className="text-zinc-500" />, "nobody", "Unassigned", list.filter((t) => !members.some((m) => t.assigneeIds.includes(m.id)))),
      ];
    return [
      ...statuses.map((s) => ({ key: `s${s.id}`, label: s.name, icon: <StatusDot c={s.color} />, statusId: s.id, tasks: list.filter((t) => t.statusId === s.id) })),
      ...loose(<CircleDashed size={15} className="text-zinc-500" />, "none", "No status", list.filter((t) => t.statusId === null || !statusById.has(t.statusId))),
    ];
  }, [tasks, statuses, statusById, members, grouping, today]);

  const { items, height } = useMemo(() => {
    const out: Item[] = [];
    let y = 0;
    let index = 0;
    for (const group of groups) {
      out.push({ kind: "head", key: group.key, y, group });
      y += HEAD;
      if (closed[group.key]) continue;
      for (const task of group.tasks) {
        // By status a task has one row, which glides to its new group. By person it can have several.
        out.push({ kind: "task", key: grouping === "status" ? task.id : `${group.key}:${task.id}`, y, task, index: index++ });
        y += ROW;
      }
    }
    return { items: out, height: y };
  }, [groups, closed, grouping]);

  // ── The canvas: which days exist, and which are on screen ─────────────
  const scroller = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 600 });
  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const side = box.w < 560 ? 136 : 272;
  const trackW = Math.max(120, box.w - side);

  const [reach, setReach] = useState({ from: today - 200, to: today + 400 });
  const { from, to } = useMemo(() => {
    let a = reach.from;
    let b = reach.to;
    for (const t of tasks) {
      const sp = spanOf(t, today, false);
      if (!sp) continue;
      a = Math.min(a, Math.max(sp.s - 14, today - REACH));
      b = Math.max(b, Math.min(sp.e + 30, today + REACH));
    }
    return { from: a, to: Math.max(b, a + Math.ceil(trackW / px) + 14) };
  }, [reach, tasks, today, trackW, px]);

  /** The day at the left edge of the track, kept steady when the canvas grows or the zoom changes. */
  const anchor = useRef<number | null>(null);
  const geo = useRef({ from, to, px, side, trackW });
  useLayoutEffect(() => {
    geo.current = { from, to, px, side, trackW };
    // First time: today sits a quarter of the way in.
    anchor.current ??= today - trackW / px / 4;
    scroller.current!.scrollLeft = (anchor.current - from) * px;
  }, [from, to, px, side, trackW, today]);

  const [view, setView] = useState({ a: today - 14, b: today + 45, top: 0 });
  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const g = geo.current;
    anchor.current = g.from + el.scrollLeft / g.px;
    const a = Math.floor(anchor.current);
    const b = Math.ceil(anchor.current + g.trackW / g.px);
    const top = Math.floor(el.scrollTop / 200) * 200;
    setView((v) => (v.a === a && v.b === b && v.top === top ? v : { a, b, top }));
    setTip(null);
    // Near an edge: add two more months, so the timeline never ends.
    if (el.scrollLeft < 160) setReach((r) => ({ ...r, from: Math.min(r.from, g.from - 60) }));
    if (el.scrollWidth - el.clientWidth - el.scrollLeft < 160) setReach((r) => ({ ...r, to: Math.max(r.to, g.to + 60) }));
  }, []);
  useLayoutEffect(onScroll, [onScroll, from, px, trackW]);

  const glide = useRef<{ stop: () => void } | null>(null);
  const stopGlide = useCallback(() => glide.current?.stop(), []);
  /** Scrolls so `day` sits a third of the way across, adding days to the canvas if it's further out. */
  const goTo = useCallback((day: number) => {
    const g = geo.current;
    const target = day - g.trackW / g.px / 3;
    setReach((r) => ({ from: Math.min(r.from, Math.floor(target) - 14), to: Math.max(r.to, Math.ceil(target + g.trackW / g.px) + 14) }));
    glide.current?.stop();
    glide.current = animate(anchor.current ?? target, target, {
      ...(reduced ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 20 }),
      onUpdate: (v) => {
        const el = scroller.current;
        if (el) el.scrollLeft = (v - geo.current.from) * geo.current.px;
      },
    });
  }, [reduced]);
  useEffect(() => stopGlide, [stopGlide]);

  const setZoom = (z: Zoom) => {
    if (z === zoom) return;
    stopGlide();
    // Keep the middle of the screen where it is, or today if it's in view.
    const a = anchor.current ?? today;
    const days = trackW / px;
    const keep = today > a && today < a + days ? today : a + days / 2;
    const frac = (keep - a) / days;
    const left = keep - (trackW / ZOOMS[z].px) * frac;
    anchor.current = left;
    setReach((r) => ({ from: Math.min(r.from, Math.floor(left) - 30), to: Math.max(r.to, Math.ceil(left + trackW / ZOOMS[z].px) + 30) }));
    setZoomState(z);
    remember("tm-timeline-zoom", z);
  };

  // ── Dragging ──────────────────────────────────────────────────────────
  const active = useRef<{ task: TaskListItem; key: string; mode: Mode; span: Span; grab: number; x0: number; x: number; y: number; moved: boolean; now: { s: number; e: number }; raf: number; pointerId: number } | null>(null);
  const justDragged = useRef(false);

  const dayAt = (clientX: number) => {
    const el = scroller.current!;
    const g = geo.current;
    return g.from + (clientX - el.getBoundingClientRect().left - g.side + el.scrollLeft) / g.px;
  };

  const commit = useCallback(
    (task: TaskListItem, key: string, mode: Mode, was: Span, now: { s: number; e: number }) => {
      if (mode !== "draw" && now.s === was.s && now.e === was.e) return;
      const patch: { startDate?: string | null; dueDate?: string | null } = {};
      if (mode === "draw") {
        patch.startDate = now.s === now.e ? null : toIso(now.s);
        patch.dueDate = toIso(now.e);
      } else if (mode === "move") {
        if (was.hasStart) patch.startDate = toIso(now.s);
        if (was.hasDue) patch.dueDate = toIso(now.e);
      } else if (mode === "start") patch.startDate = toIso(now.s);
      else {
        patch.dueDate = toIso(now.e);
        if (!was.hasStart) patch.startDate = toIso(now.s);
      }
      onPatch(task.id, patch);
      mark(setLanded, key);
    },
    [onPatch],
  );

  const update = useCallback(() => {
    const d = active.current;
    if (!d) return;
    const at = dayAt(d.x);
    if (d.mode === "draw") {
      const a = Math.floor(d.grab);
      const b = Math.floor(at);
      d.now = { s: Math.min(a, b), e: Math.max(a, b) };
    } else {
      const by = Math.round(at - d.grab);
      if (d.mode === "move") d.now = { s: d.span.s + by, e: d.span.e + by };
      if (d.mode === "start") d.now = { s: Math.min(d.span.s + by, d.span.e), e: d.span.e };
      if (d.mode === "end") d.now = { s: d.span.s, e: Math.max(d.span.e + by, d.span.s) };
    }
    setDrag({ key: d.key, id: d.task.id, mode: d.mode, ...d.now, x: d.x, y: d.y });
  }, []);

  const finish = useCallback((save: boolean) => {
    const d = active.current;
    if (!d) return;
    active.current = null;
    cancelAnimationFrame(d.raf);
    if (d.moved) {
      justDragged.current = true;
      if (save) commit(d.task, d.key, d.mode, d.span, d.now);
    }
    setDrag(null);
  }, [commit]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = active.current;
      if (!d || e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      if (!d.moved) {
        if (Math.abs(e.clientX - d.x0) < 4) return;
        d.moved = true;
        setTip(null);
        // Holding a bar near either edge scrolls the timeline along.
        const step = () => {
          const el = scroller.current;
          if (!active.current || !el) return;
          const r = el.getBoundingClientRect();
          const l = r.left + geo.current.side;
          const pull = d.x < l + 36 ? d.x - l - 36 : d.x > r.right - 36 ? d.x - r.right + 36 : 0;
          if (pull) {
            el.scrollLeft += Math.max(-18, Math.min(18, pull / 3));
            update();
          }
          d.raf = requestAnimationFrame(step);
        };
        d.raf = requestAnimationFrame(step);
      }
      update();
    };
    const up = (e: PointerEvent) => active.current?.pointerId === e.pointerId && finish(true);
    const cancel = (e: PointerEvent) => active.current?.pointerId === e.pointerId && finish(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !active.current) return;
      e.stopPropagation();
      finish(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
    };
  }, [update, finish]);
  useEffect(() => () => {
    if (active.current) cancelAnimationFrame(active.current.raf);
    active.current = null;
  }, []);

  const grab = useCallback((e: React.PointerEvent, task: TaskListItem, key: string, mode: Mode, span: Span | null) => {
    justDragged.current = false;
    if (e.button !== 0 || active.current) return;
    stopGlide();
    const at = dayAt(e.clientX);
    const s = span ?? { s: Math.floor(at), e: Math.floor(at), hasStart: false, hasDue: false };
    active.current = { task, key, mode, span: s, grab: at, x0: e.clientX, x: e.clientX, y: e.currentTarget.getBoundingClientRect().top, moved: false, now: { s: s.s, e: s.e }, raf: 0, pointerId: e.pointerId };
  }, [stopGlide]);

  const open = useCallback((id: string) => {
    // The click that ends a drag isn't a click on the task.
    if (justDragged.current) justDragged.current = false;
    else onOpen(id);
  }, [onOpen]);

  /** A plain click on an empty row schedules the task for that one day. */
  const drop = useCallback((e: React.MouseEvent, task: TaskListItem, key: string) => {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    const d = Math.floor(dayAt(e.clientX));
    commit(task, key, "draw", { s: d, e: d, hasStart: false, hasDue: false }, { s: d, e: d });
  }, [commit]);

  const toggle = useCallback((task: TaskListItem, key: string, done: boolean) => {
    if (!done) mark(setBursts, key);
    onToggle(task);
  }, [onToggle]);

  const hover = useCallback((task: TaskListItem, span: Span, el: Element | null) => {
    if (!el || active.current?.moved) return setTip(null);
    const r = el.getBoundingClientRect();
    const s = scroller.current!.getBoundingClientRect();
    const l = Math.max(r.left, s.left + geo.current.side);
    const rr = Math.min(r.right, s.right);
    setTip({ task, span, x: (l + Math.max(l, rr)) / 2, y: r.top });
  }, []);

  const big = items.length > MANY;
  const drawn = big ? items.filter((i) => i.y > view.top - 400 && i.y < view.top + box.h + 600) : items;
  const originX = side + (today - from) * px;
  const width = side + (to - from) * px;
  const undated = tasks.some((t) => !t.startDate && !t.dueDate);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segments id="zoom" label="Zoom" value={zoom} options={Object.entries(ZOOMS).map(([k, z]) => [k as Zoom, z.label])} onChange={setZoom} />
        {!personal && (
          <Segments
            id="group"
            label="Group by"
            value={grouping}
            options={Object.entries(GROUPINGS) as [Grouping, string][]}
            onChange={(g) => {
              setGroupingState(g);
              remember("tm-timeline-group", g);
            }}
          />
        )}
        <Button variant="subtle" className="group px-3 py-1.5 text-xs" onClick={() => goTo(today)}>
          <Crosshair size={13} className="transition-transform duration-500 group-hover:rotate-180" /> Today
        </Button>
        {undated && <span className="ml-auto hidden text-xs text-zinc-500 md:block">Click or drag on an empty row to give a task dates</span>}
      </div>

      <Card className="overflow-hidden">
        <div
          ref={scroller}
          onScroll={onScroll}
          onWheel={stopGlide}
          onPointerDown={stopGlide}
          data-timeline=""
          className={cn("relative select-none max-h-[max(24rem,calc(100dvh-13rem))] overflow-auto overscroll-x-contain [overflow-anchor:none]", drag && (drag.mode === "move" ? "cursor-grabbing" : "cursor-ew-resize"))}
        >
          <div className="relative" style={{ width }}>
            <Ruler from={from} zoom={zoom} px={px} side={side} view={view} today={today} drag={drag} />
            <motion.div className="relative" initial={false} animate={{ height: height + 12 }} transition={SPRING}>
              <Grid from={from} px={px} side={side} zoom={zoom} view={view} />
              {/* Today */}
              <motion.div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 z-[2] w-0.5 origin-top bg-gradient-to-b from-fuchsia-400 via-violet-400 to-violet-400/10"
                style={{ left: originX + px / 2 - 1, boxShadow: "0 0 14px var(--color-fuchsia-500)" }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
              />
              <AnimatePresence>
                {drag && (
                  <motion.div
                    key="column"
                    aria-hidden
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, x: (drag.s - today) * px, width: (drag.e - drag.s + 1) * px }}
                    exit={{ opacity: 0 }}
                    transition={SNAP}
                    className="pointer-events-none absolute inset-y-0 border-x border-dashed border-violet-400/40 bg-violet-500/[0.07]"
                    style={{ left: originX }}
                  />
                )}
              </AnimatePresence>
              <AnimatePresence initial={!big}>
                {drawn.map((item) =>
                  item.kind === "head" ? (
                    <GroupHead
                      key={item.key}
                      y={item.y}
                      group={item.group}
                      width={width}
                      viewW={box.w}
                      closed={Boolean(closed[item.key])}
                      onClose={() => setClosed((c) => ({ ...c, [item.key]: !c[item.key] }))}
                      onCreate={onCreate}
                    />
                  ) : (
                    <Row
                      key={item.key}
                      rowKey={item.key}
                      y={item.y}
                      delay={big ? 0 : Math.min(item.index, 16) * 0.035}
                      task={item.task}
                      status={item.task.statusId ? statusById.get(item.task.statusId) : undefined}
                      done={isDone(item.task)}
                      members={members}
                      personal={personal}
                      today={today}
                      px={px}
                      side={side}
                      originX={originX}
                      width={width}
                      away={awayFrom(spanOf(item.task, today, isDone(item.task)), view)}
                      drag={drag?.key === item.key ? drag : null}
                      dimmed={drag !== null && drag.key !== item.key}
                      flash={flashes[item.task.id]}
                      landed={landed[item.key]}
                      burst={bursts[item.key]}
                      onGrab={grab}
                      onOpen={open}
                      onDraw={drop}
                      onToggle={toggle}
                      onHover={hover}
                      onNudge={commit}
                      onGoTo={goTo}
                    />
                  ),
                )}
              </AnimatePresence>
            </motion.div>
          </div>
        </div>
      </Card>
      <Bubble drag={drag} tip={tip} statusById={statusById} members={members} />
    </div>
  );
}

function awayFrom(span: Span | null, view: { a: number; b: number }): "left" | "right" | null {
  if (!span) return null;
  return span.e < view.a ? "left" : span.s >= view.b ? "right" : null;
}

/** A row of choices with a highlight that slides to the picked one. */
function Segments<T extends string>({ id, label, value, options, onChange }: { id: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-white/[0.08] bg-white/[0.03] p-0.5">
      {options.map(([v, text]) => (
        <motion.button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          whileTap={{ scale: 0.92 }}
          onClick={() => onChange(v)}
          className={cn("relative cursor-pointer rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors", v === value ? "text-on-accent" : "text-zinc-400 hover:text-white")}
        >
          {v === value && <motion.span layoutId={`timeline-${id}`} transition={{ type: "spring", stiffness: 480, damping: 32 }} className="absolute inset-0 rounded-[10px] bg-gradient-to-r from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/30" />}
          <span className="relative">{text}</span>
        </motion.button>
      ))}
    </div>
  );
}

type View = { a: number; b: number };
/** The slice of days to draw labels for, in steps, so scrolling a little redraws nothing. */
function slice(view: View, zoom: Zoom) {
  const step = zoom === "day" ? 14 : zoom === "week" ? 28 : 90;
  return { a: Math.floor(view.a / step) * step - step, b: Math.ceil(view.b / step) * step + step };
}

function monthsIn(a: number, b: number) {
  const out: { start: number; end: number }[] = [];
  const d = new Date(a * DAY);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  for (;;) {
    const start = Date.UTC(y, m, 1) / DAY;
    if (start > b) return out;
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
    out.push({ start, end: Date.UTC(y, m, 1) / DAY });
  }
}

function Ruler({ from, zoom, px, side, view, today, drag }: { from: number; zoom: Zoom; px: number; side: number; view: View; today: number; drag: Drag | null }) {
  const { a, b } = slice(view, zoom);
  const x = (d: number) => side + (d - from) * px;
  const ticks: number[] = [];
  if (zoom !== "month") for (let d = a; d <= b; d++) if (zoom === "day" || weekday(d) === 1) ticks.push(d);
  return (
    <div className="sticky top-0 z-30 border-b border-white/[0.08] bg-zinc-950" style={{ height: RULER }}>
      <div className="absolute inset-0 overflow-clip">
        {monthsIn(a, b).map((m) => (
          <div key={m.start} className="absolute top-0 border-l border-white/10" style={{ left: x(m.start), width: (m.end - m.start) * px, height: RULER }}>
            {/* Sticks beside the task names while its month is on screen. */}
            <span className="sticky inline-block whitespace-nowrap px-2 pt-1.5 text-[11px] font-semibold text-zinc-300" style={{ left: side }}>
              {fmt(m.start, zoom === "month" ? { month: "short", year: "2-digit" } : { month: "long", year: "numeric" })}
            </span>
          </div>
        ))}
        <AnimatePresence initial={false}>
          <motion.div key={zoom} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            {ticks.map((d) => {
              const lit = drag !== null && (zoom === "day" ? d >= drag.s && d <= drag.e : d + 6 >= drag.s && d <= drag.e);
              const now = zoom === "day" && d === today;
              return (
                <span
                  key={d}
                  className={cn("absolute bottom-1 flex justify-center gap-1 text-[10px] tabular-nums transition-colors duration-200", lit ? "text-violet-200" : "text-zinc-500")}
                  style={{ left: x(d), width: zoom === "day" ? px : px * 7 }}
                >
                  {zoom === "day" && <span className="self-center opacity-70">{fmt(d, { weekday: "narrow" })}</span>}
                  <span className={cn("rounded-full px-1.5 py-0.5", now && "bg-gradient-to-r from-violet-500 to-fuchsia-500 font-semibold text-on-accent")}>{fmt(d, zoom === "day" ? { day: "numeric" } : { day: "numeric", month: "short" })}</span>
                </span>
              );
            })}
          </motion.div>
        </AnimatePresence>
        {/* Today's marker, pulsing */}
        <span aria-hidden className="absolute bottom-0 h-2 w-2 -translate-x-1/2 translate-y-1/2" style={{ left: x(today) + px / 2 }}>
          <span className="absolute inset-0 rounded-full bg-fuchsia-400 motion-safe:animate-ping" />
          <span className="absolute inset-0 rounded-full bg-fuchsia-400" />
        </span>
      </div>
      <div className="sticky left-0 z-10 flex h-full items-end border-r border-white/[0.08] bg-zinc-950 px-4 pb-2 text-xs font-medium text-zinc-400" style={{ width: side }}>
        Task
      </div>
    </div>
  );
}

/** Weekend shading and the vertical lines. Repeats every week as a background, so it costs nothing to scroll. */
const Grid = memo(function Grid({ from, px, side, zoom, view }: { from: number; px: number; side: number; zoom: Zoom; view: View }) {
  const week = 7 * px;
  // How far the canvas's first day is into its week (Monday first).
  const into = ((weekday(from) + 6) % 7) * px;
  const line = "color-mix(in oklab, var(--color-white) 5%, transparent)";
  const shade = "color-mix(in oklab, var(--color-white) 2.5%, transparent)";
  const style: CSSProperties = {
    left: side,
    backgroundPositionX: -into,
    backgroundImage: [
      `linear-gradient(90deg, ${line} 1px, transparent 1px)`,
      ...(zoom === "day" ? [`repeating-linear-gradient(90deg, ${line} 0 1px, transparent 1px ${px}px)`] : []),
      `linear-gradient(90deg, transparent ${5 * px}px, ${shade} ${5 * px}px)`,
    ].join(","),
    backgroundSize: `${week}px 100%`,
  };
  const { a, b } = slice(view, zoom);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0" style={zoom === "month" ? { left: side } : style}>
      {zoom === "month" && monthsIn(a, b).map((m) => <span key={m.start} className="absolute inset-y-0 w-px bg-white/[0.06]" style={{ left: (m.start - from) * px }} />)}
    </div>
  );
});

function GroupHead({ y, group, width, viewW, closed, onClose, onCreate }: { y: number; group: Group; width: number; viewW: number; closed: boolean; onClose: () => void; onCreate: TaskViewProps["onCreate"] }) {
  return (
    <motion.div
      className="absolute left-0 top-0 z-[3] border-b border-white/[0.05] bg-white/[0.025]"
      style={{ width, height: HEAD }}
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y }}
      exit={{ opacity: 0 }}
      transition={SPRING}
    >
      <div className="sticky left-0 flex h-full items-center gap-2.5 px-3 pr-4" style={{ width: viewW }}>
        <button type="button" onClick={onClose} aria-expanded={!closed} className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left">
          <motion.span initial={false} animate={{ rotate: closed ? 0 : 90 }} className="text-zinc-500"><ChevronRight size={15} /></motion.span>
          {group.icon}
          <span className="truncate text-sm font-semibold">{group.label}</span>
          <motion.span key={group.tasks.length} initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }} className="rounded-full bg-white/[0.06] px-2 text-xs tabular-nums text-zinc-400">
            {group.tasks.length}
          </motion.span>
        </button>
        {group.statusId !== undefined && (
          <motion.button type="button" whileHover={{ rotate: 90, scale: 1.15 }} whileTap={{ scale: 0.8 }} onClick={() => onCreate({ statusId: group.statusId })} title={`New task in ${group.label}`} aria-label={`New task in ${group.label}`} className="cursor-pointer rounded-lg p-1 text-zinc-500 hover:text-white">
            <Plus size={15} />
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}

type RowProps = {
  rowKey: string;
  y: number;
  delay: number;
  task: TaskListItem;
  status: StatusLite | undefined;
  done: boolean;
  members: TaskViewProps["members"];
  personal: boolean;
  today: number;
  px: number;
  side: number;
  originX: number;
  width: number;
  away: "left" | "right" | null;
  drag: Drag | null;
  dimmed: boolean;
  flash?: number;
  landed?: number;
  burst?: number;
  onGrab: (e: React.PointerEvent, task: TaskListItem, key: string, mode: Mode, span: Span | null) => void;
  onOpen: (id: string) => void;
  onDraw: (e: React.MouseEvent, task: TaskListItem, key: string) => void;
  onToggle: (task: TaskListItem, key: string, done: boolean) => void;
  onHover: (task: TaskListItem, span: Span, el: Element | null) => void;
  onNudge: (task: TaskListItem, key: string, mode: Mode, was: Span, now: { s: number; e: number }) => void;
  onGoTo: (day: number) => void;
};

const Row = memo(function Row({ rowKey, y, delay, task, status, done, members, personal, today, px, side, originX, width, away, drag, dimmed, flash, landed, burst, onGrab, onOpen, onDraw, onToggle, onHover, onNudge, onGoTo }: RowProps) {
  const span = spanOf(task, today, done);
  // Arrow keys move a focused bar; the change is saved once the keys go quiet.
  const [nudge, setNudge] = useState<{ s: number; e: number; mode: Mode } | null>(null);
  const saveNudge = useRef<() => void>(() => {});
  useEffect(() => {
    saveNudge.current = () => {
      if (nudge && span) onNudge(task, rowKey, nudge.mode, span, nudge);
      setNudge(null);
    };
  });
  useEffect(() => {
    if (!nudge) return;
    const t = setTimeout(() => saveNudge.current(), 700);
    return () => clearTimeout(t);
  }, [nudge]);

  const live = drag ?? nudge;
  const shown = live ? { s: live.s, e: live.e } : span;
  const c = color(status?.color ?? "slate");
  const w = shown ? (shown.e - shown.s + 1) * px : 0;
  const overdue = shown && !done && (span?.hasDue || drag?.mode === "draw") && shown.e < today ? today - shown.e : 0;
  const openEnded = Boolean(span && !span.hasDue && !done && live?.mode !== "end");
  // How much of the bar's time has gone by; finished tasks fill right up.
  const gone = !shown ? 0 : done ? 1 : Math.max(0, Math.min(1, (today - shown.s + 0.5) / (shown.e - shown.s + 1)));
  const inside = w >= 90;
  const dates = shown ? (shown.s === shown.e ? short(shown.s) : `${short(shown.s)} to ${short(shown.e)}`) : "";

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return onOpen(task.id);
    }
    if (!shown || !span || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const by = e.key === "ArrowLeft" ? -1 : 1;
    const mode: Mode = e.shiftKey ? "end" : "move";
    // Switching between moving and resizing part-way saves both dates.
    if (nudge && nudge.mode !== mode) return saveNudge.current();
    setNudge(mode === "end" ? { s: shown.s, e: Math.max(shown.s, shown.e + by), mode } : { s: shown.s + by, e: shown.e + by, mode });
  };

  return (
    <motion.div
      className="group absolute left-0 top-0 border-b border-white/[0.04]"
      style={{ width, height: ROW, zIndex: drag ? 5 : 1 }}
      initial={{ opacity: 0, y: y - 10 }}
      animate={{ opacity: dimmed ? 0.45 : 1, y }}
      exit={{ opacity: 0, scaleY: 0.4, transition: { duration: 0.18 } }}
      transition={{ ...SPRING, opacity: { duration: 0.25, delay: dimmed || drag ? 0 : delay } }}
      data-task={task.id}
    >
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-white/0 transition-colors group-hover:bg-white/[0.025]" />
      {flash && (
        <motion.span key={flash} aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-violet-500/25 via-fuchsia-500/15 to-violet-500/25" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 2.2, ease: "easeOut" }} />
      )}

      {/* Name */}
      <div className="sticky left-0 z-20 flex h-full items-center gap-2 border-r border-white/[0.08] bg-zinc-950 px-3" style={{ width: side }}>
        <DoneCheck done={done} onToggle={() => onToggle(task, rowKey, done)} statusColor={done ? status?.color : undefined} />
        {side > 200 && <PriorityIcon p={task.priority} />}
        <button type="button" onClick={() => onOpen(task.id)} title={task.title} className={cn("min-w-0 flex-1 cursor-pointer truncate text-left text-sm transition-[color,translate] duration-200 hover:text-violet-200 group-hover:translate-x-0.5", done ? "text-zinc-500 line-through" : "text-zinc-100")}>
          {task.title}
        </button>
        {side > 200 && task.subtaskCount > 0 && <SubtaskRing done={task.subtaskDone} total={task.subtaskCount} size={16} label={false} />}
        {!personal && side > 200 && <AvatarStack ids={task.assigneeIds} members={members} size={20} max={2} />}
      </div>

      {/* Empty row: draw the dates */}
      {!span && !drag && (
        <div
          className="group/draw absolute inset-y-0 right-0 cursor-crosshair"
          style={{ left: side }}
          onPointerDown={(e) => e.pointerType !== "touch" && onGrab(e, task, rowKey, "draw", null)}
          onClick={(e) => onDraw(e, task, rowKey)}
        >
          <span className="sticky inline-flex h-full items-center gap-1.5 px-4 text-xs text-zinc-600 transition-colors group-hover/draw:text-violet-300" style={{ left: side }}>
            <CalendarRange size={13} className="transition-transform duration-300 group-hover/draw:-rotate-12 group-hover/draw:scale-125" /> No dates yet
          </span>
        </div>
      )}

      {/* Bar */}
      {shown && (
        <div className="absolute inset-y-0" style={{ left: originX }}>
          <AnimatePresence>
            {overdue > 0 && !drag && (
              <motion.div
                key="late"
                aria-hidden
                className="tm-late pointer-events-none absolute top-1/2 h-1.5 origin-left -translate-y-1/2 rounded-r-full"
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                exit={{ scaleX: 0, opacity: 0 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: delay + 0.35 }}
                style={{ left: (shown.e + 1 - today) * px, width: (overdue - 0.5) * px }}
              />
            )}
          </AnimatePresence>
          <motion.div
            className="absolute top-[7px] h-7"
            // `left`, not a transform: the title inside sticks to the visible part, and sticky ignores transforms.
            initial={{ left: (shown.s - today) * px, width: 0, opacity: 0 }}
            animate={{ left: (shown.s - today) * px, width: w, opacity: 1, scale: drag ? 1.04 : 1 }}
            transition={live ? SNAP : { ...SPRING, delay: landed || flash ? 0 : delay }}
          >
            <div
              role="button"
              tabIndex={0}
              data-bar=""
              aria-label={`${task.title}, ${dates}${overdue ? `, ${overdue} days overdue` : ""}. Arrow keys move it, Shift and arrow keys change the due date.`}
              onKeyDown={onKey}
              onBlur={() => {
                saveNudge.current();
                onHover(task, span ?? { ...shown, hasStart: false, hasDue: false }, null);
              }}
              onPointerDown={(e) => onGrab(e, task, rowKey, "move", span)}
              onPointerEnter={(e) => e.pointerType !== "touch" && span && onHover(task, span, e.currentTarget)}
              onPointerLeave={() => span && onHover(task, span, null)}
              onClick={() => onOpen(task.id)}
              className={cn(
                "group/bar absolute inset-x-px inset-y-0 touch-pan-y overflow-clip rounded-lg border outline-none transition-[box-shadow,filter,opacity] duration-200 hover:brightness-125 focus-visible:ring-2 focus-visible:ring-violet-400",
                drag ? "cursor-grabbing" : "cursor-grab",
                done && !drag && "opacity-70",
                openEnded && "border-r-0 border-dashed [mask-image:linear-gradient(90deg,#000_60%,transparent)]",
              )}
              style={{
                background: `color-mix(in oklab, ${c.hex} 20%, var(--color-zinc-950))`,
                borderColor: `${c.hex}70`,
                boxShadow: drag ? `0 10px 30px -6px ${c.hex}aa, 0 0 0 1px ${c.hex}` : `0 2px 10px -4px ${c.hex}66`,
              }}
            >
              <motion.span
                aria-hidden
                className="absolute inset-0 origin-left"
                style={{ background: `linear-gradient(90deg, ${c.from}, ${c.to})`, opacity: 0.5 }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: gone }}
                transition={{ type: "spring", stiffness: 70, damping: 17, delay: landed || live ? 0 : delay + 0.2 }}
              />
              {/* Light runs along bars whose work is under way. */}
              {!done && gone > 0 && gone < 1 && <span aria-hidden className="tm-sheen absolute inset-y-0 left-0 w-1/3" />}
              {inside && (
                <span className="sticky inline-flex h-full max-w-full items-center truncate px-2.5 text-xs font-medium text-white" style={{ left: side + 4 }}>
                  <span className={cn("truncate", done && "line-through")}>{task.title}</span>
                </span>
              )}
              {span &&
                (["start", "end"] as const).map((edge) => (
                  <span
                    key={edge}
                    data-edge={edge}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onGrab(e, task, rowKey, edge, span);
                    }}
                    className={cn("absolute inset-y-0 flex cursor-ew-resize touch-none items-center justify-center", edge === "start" ? "left-0" : "right-0")}
                    style={{ width: Math.min(12, Math.max(5, w / 3)) }}
                  >
                    <span className="h-3 w-[3px] rounded-full bg-white/40 transition-all duration-200 group-hover/bar:h-4 group-hover/bar:bg-white/80" />
                  </span>
                ))}
            </div>
            {/* Ring where a bar was dropped */}
            {landed && !drag && (
              <motion.span key={landed} aria-hidden className="pointer-events-none absolute inset-0 rounded-lg" initial={{ boxShadow: `0 0 0 0px ${c.hex}` , opacity: 0.9 }} animate={{ boxShadow: `0 0 0 14px ${c.hex}`, opacity: 0 }} transition={{ duration: 0.65, ease: "easeOut" }} />
            )}
            {burst && done && <Burst key={burst} hex={c.hex} />}
            {(!inside || overdue > 0) && !drag && (
              <motion.span
                className={cn("pointer-events-none absolute top-1/2 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap text-xs", done ? "text-zinc-600 line-through" : "text-zinc-400")}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: delay + 0.3 }}
                style={{ left: `calc(100% + ${overdue ? (overdue - 0.5) * px + 10 : 8}px)` }}
              >
                {overdue > 0 && <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-300">{overdue}d late</span>}
                {!inside && <span className="max-w-64 truncate">{task.title}</span>}
              </motion.span>
            )}
          </motion.div>
        </div>
      )}

      {/* The bar is off screen: jump to it */}
      <AnimatePresence>
        {away && span && !live && (
          <motion.div key={away} className="pointer-events-none absolute inset-y-0 right-0" style={{ left: side }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <AwayButton away={away} span={span} side={side} title={task.title} onGoTo={onGoTo} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});

function AwayButton({ away, span, side, title, onGoTo }: { away: "left" | "right"; span: Span; side: number; title: string; onGoTo: (day: number) => void }) {
  const Icon = away === "left" ? ArrowLeft : ArrowRight;
  return (
    <span className={cn("sticky inline-flex h-full items-center px-2", away === "right" && "float-right")} style={away === "left" ? { left: side } : { right: 0 }}>
      <button
        type="button"
        onClick={() => onGoTo(span.s)}
        aria-label={`Scroll to ${title}`}
        className="pointer-events-auto flex cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400 transition-all hover:scale-110 hover:border-violet-400/50 hover:text-white"
      >
        <motion.span animate={{ x: away === "left" ? [0, -3, 0] : [0, 3, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}><Icon size={11} /></motion.span>
        {fmt(away === "left" ? span.e : span.s, { day: "numeric", month: "short" })}
      </button>
    </span>
  );
}

const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const r = 22 + (i % 3) * 12;
  return { x: Math.cos(a) * r * 1.4, y: Math.sin(a) * r, hue: i % 3 };
});

/** Confetti from the end of a bar when its task is ticked off. */
function Burst({ hex }: { hex: string }) {
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute right-0 top-1/2">
      {SPARKS.map((s, i) => (
        <motion.span
          key={i}
          className="absolute h-1.5 w-1.5 rounded-[2px]"
          style={{ background: [hex, "var(--color-violet-400)", "var(--color-fuchsia-400)"][s.hue] }}
          initial={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
          animate={{ x: s.x, y: s.y + 14, scale: 0, opacity: 0, rotate: 240 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
        />
      ))}
    </span>
  );
}

/** The floating label: a task's details on hover, or its new dates while dragging. */
function Bubble({ drag, tip, statusById, members }: { drag: Drag | null; tip: Tip | null; statusById: Map<number, StatusLite>; members: TaskViewProps["members"] }) {
  const at = drag ?? tip;
  const s = drag ? drag.s : tip?.span.s;
  const e = drag ? drag.e : tip?.span.e;
  const days = s !== undefined && e !== undefined ? e - s + 1 : 0;
  const half = 130;
  return createPortal(
    <AnimatePresence>
      {at && s !== undefined && e !== undefined && (
        <motion.div
          key={drag ? "drag" : `tip-${tip!.task.id}`}
          data-timeline-tip=""
          role="tooltip"
          className="pointer-events-none fixed z-[60] w-max max-w-[260px] rounded-xl border border-white/10 bg-zinc-900/95 px-3 py-2 text-xs shadow-2xl shadow-black/50 backdrop-blur"
          style={{ left: Math.max(half + 8, Math.min(window.innerWidth - half - 8, at.x)), top: at.y - 8, translate: "-50% -100%" }}
          initial={{ opacity: 0, y: 8, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
          transition={{ type: "spring", stiffness: 500, damping: 30, delay: drag ? 0 : 0.15 }}
        >
          {!drag && tip && <p className="mb-1 truncate text-sm font-medium text-zinc-100">{tip.task.title}</p>}
          <p className="flex items-center gap-1.5 font-medium tabular-nums text-zinc-200">
            <Rolling text={short(s)} />
            {s !== e && <><ArrowRight size={11} className="text-zinc-500" /><Rolling text={!drag && tip && !tip.span.hasDue ? "no due date" : short(e)} /></>}
            {(drag || tip?.span.hasDue) && <span className="ml-1 rounded-full bg-violet-500/20 px-1.5 text-violet-200">{days} {days === 1 ? "day" : "days"}</span>}
          </p>
          {!drag && tip && (
            <p className="mt-1.5 flex items-center gap-2">
              <StatusPill status={tip.task.statusId ? statusById.get(tip.task.statusId) : undefined} className="px-2 py-0.5 text-[11px]" />
              <PriorityIcon p={tip.task.priority} size={12} withLabel />
              <AvatarStack ids={tip.task.assigneeIds} members={members} size={18} />
            </p>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Text that rolls up to its new value. */
function Rolling({ text }: { text: string }) {
  return (
    <span className="relative inline-block overflow-hidden">
      <motion.span key={text} className="inline-block" initial={{ y: "80%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.16 }}>{text}</motion.span>
    </span>
  );
}
