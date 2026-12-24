"use client";

import { AnimatePresence, LayoutGroup, motion, type HTMLMotionProps } from "motion/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlarmClock, CalendarCheck2, CalendarOff, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Repeat, Undo2 } from "lucide-react";
import type { TaskListItem } from "@/lib/tasks";
import { color } from "@/lib/colors";
import { PRIORITY_META } from "@/lib/task-meta";
import { addDays, addMonths, formatDate, isWeekend, monthStart, periodLabel, weekStart, weeksFor, type CalendarSpan } from "@/lib/calendar";
import { WEEK } from "@/lib/recurring-shared";
import { Button, Card, cn } from "@/components/ui";
import { spring } from "@/components/motion";
import { AvatarStack, DoneCheck, PriorityIcon, type MemberLite, type StatusLite } from "./bits";
import { localToday } from "./repeat-fields";
import { SubtaskRing } from "./subtask-ring";
import type { TaskViewProps } from "./task-views";
import { NO_DATE, useCalendarDrag } from "./use-calendar-drag";

/** Cards shown per day before "+N more". A week has room for far more. */
const MAX_PER_DAY: Record<CalendarSpan, number> = { month: 3, week: 12 };

/** Today in the reader's time zone; null on the server, which can't know it. Rolls over at midnight. */
function useToday() {
  return useSyncExternalStore(
    (changed) => {
      const t = setInterval(changed, 30_000);
      return () => clearInterval(t);
    },
    localToday,
    () => null,
  );
}

export function CalendarView(props: TaskViewProps) {
  const today = useToday();
  if (!today) return <Card className="h-[38rem] animate-pulse">{null}</Card>;
  return <Calendar {...props} today={today} />;
}

type Landing = { id: string; n: number; focus?: boolean };
type Moved = { id: string; title: string; from: string | null; to: string | null; n: number };

function Calendar({ tasks, statuses, allStatuses, members, personal, flashes, onOpen, onToggle, onPatch, onCreate, today }: TaskViewProps & { today: string }) {
  const [span, setSpan] = useState<CalendarSpan>("month");
  // `at` is null until they move away from today, so the calendar follows the date.
  const [{ at, dir }, setPage] = useState<{ at: string | null; dir: number }>({ at: null, dir: 1 });
  const cursor = at ?? today;
  const [picked, setPicked] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(true);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [moved, setMoved] = useState<Moved | null>(null);
  const [spotlight, setSpotlight] = useState<Landing | null>(null);

  const weeks = useMemo(() => weeksFor(cursor, span), [cursor, span]);
  const days = weeks.flat();
  const pageKey = `${span}:${days[0]}:${span === "month" ? monthStart(cursor) : ""}`;

  const goTo = (date: string) => {
    setExpanded(null);
    setPicked(null);
    setPage({ at: date === today ? null : date, dir: date < cursor ? -1 : 1 });
  };
  const turn = (d: 1 | -1) => {
    setExpanded(null);
    setPicked(null);
    setPage((p) => {
      const from = p.at ?? today;
      return { at: span === "month" ? addMonths(from, d) : addDays(weekStart(from), d * 7), dir: d };
    });
  };

  const byId = useMemo(() => new Map(allStatuses.map((s) => [s.id, s])), [allStatuses]);
  const isDone = (t: TaskListItem) => byId.get(t.statusId ?? -1)?.isDone ?? false;

  const { byDay, undated, overdue } = useMemo(() => {
    const shown = new Set(statuses.map((s) => s.id));
    const done = (t: TaskListItem) => byId.get(t.statusId ?? -1)?.isDone ?? false;
    const byDay = new Map<string, TaskListItem[]>();
    const undated: TaskListItem[] = [];
    const overdue: TaskListItem[] = [];
    const sorted = tasks
      .filter((t) => shown.has(t.statusId ?? -1) || !byId.has(t.statusId ?? -1))
      .sort((a, b) => Number(done(a)) - Number(done(b)) || PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || a.createdAt.localeCompare(b.createdAt));
    for (const t of sorted) {
      if (!t.dueDate) {
        if (!done(t)) undated.push(t);
        continue;
      }
      if (!done(t) && t.dueDate < today) overdue.push(t);
      const list = byDay.get(t.dueDate);
      if (list) list.push(t);
      else byDay.set(t.dueDate, [t]);
    }
    overdue.sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    return { byDay, undated, overdue };
  }, [tasks, statuses, byId, today]);

  const reschedule = (id: string, from: string | null, to: string | null, { undoable = true, focus = false } = {}) => {
    const task = tasks.find((t) => t.id === id);
    if (!task || from === to) return;
    const n = (landing?.n ?? 0) + 1;
    setLanding({ id, n, focus });
    setMoved(undoable ? { id, title: task.title, from, to, n } : null);
    onPatch(id, { dueDate: to });
    // The arrow keys and Undo can send a task to a day that isn't on screen.
    if (to && !days.includes(to)) goTo(to);
  };

  const { drag, begin, ghost } = useCalendarDrag({
    onDrop: (id, from, to) => reschedule(id, from === NO_DATE ? null : from, to === NO_DATE ? null : to),
    onNav: turn,
  });
  const dragged = drag && tasks.find((t) => t.id === drag.id);

  const showOverdue = () => {
    const first = overdue[0];
    if (!first?.dueDate) return;
    goTo(first.dueDate);
    setPicked(first.dueDate);
    setExpanded(first.dueDate);
    setSpotlight({ id: first.id, n: Date.now() });
  };

  const card = (t: TaskListItem, roomy = false) => (
    <TaskCard
      // A card dropped here gets a new key, so it pops in instead of flying over from its old day.
      key={landing?.id === t.id ? `${t.id}:${landing.n}` : t.id}
      task={t}
      status={byId.get(t.statusId ?? -1)}
      members={personal ? [] : members}
      done={isDone(t)}
      overdue={!isDone(t) && t.dueDate != null && t.dueDate < today}
      roomy={roomy}
      lifted={drag?.id === t.id}
      landed={landing?.id === t.id ? landing.n : undefined}
      takeFocus={landing?.id === t.id && landing.focus}
      glow={spotlight?.id === t.id ? spotlight.n : flashes[t.id]}
      onPointerDown={(e) => begin(e, t.id, t.dueDate ?? NO_DATE)}
      onOpen={() => onOpen(t.id)}
      onToggle={() => onToggle(t)}
      onShift={(n) => reschedule(t.id, t.dueDate, addDays(t.dueDate ?? today, t.dueDate ? n : 0), { focus: true })}
    />
  );

  const label = periodLabel(cursor, span);
  const onToday = days.includes(today) && (span === "week" || cursor.slice(0, 7) === today.slice(0, 7));
  const agendaDay = picked ?? (onToday ? today : span === "month" ? monthStart(cursor) : days[0]);
  const agenda = byDay.get(agendaDay) ?? [];

  return (
    <div>
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <NavButton dir={-1} label={span === "month" ? "Previous month" : "Previous week"} dragging={!!drag} onClick={() => turn(-1)} />
        <NavButton dir={1} label={span === "month" ? "Next month" : "Next week"} dragging={!!drag} onClick={() => turn(1)} />
        <h2 className="relative ml-1 min-w-0 flex-1 max-sm:basis-[calc(100%-7rem)] overflow-hidden py-0.5 text-xl font-semibold tracking-tight" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.span key={label} className="flex whitespace-nowrap" aria-label={label} exit={{ opacity: 0, y: dir * -22, filter: "blur(4px)" }} transition={{ duration: 0.2 }}>
              {[...label].map((ch, i) => (
                <motion.span
                  key={i}
                  aria-hidden
                  className="whitespace-pre"
                  initial={{ opacity: 0, y: dir * 22, rotateX: dir * -70 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ ...spring, delay: i * 0.016 }}
                >
                  {ch}
                </motion.span>
              ))}
            </motion.span>
          </AnimatePresence>
        </h2>
        <AnimatePresence>
          {overdue.length > 0 && (
            <motion.button
              key="overdue"
              type="button"
              onClick={showOverdue}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              title="Show the oldest overdue task"
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-red-500/25 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300"
            >
              <motion.span className="flex" animate={{ rotate: [0, -14, 14, -10, 10, 0] }} transition={{ duration: 0.7, repeat: Infinity, repeatDelay: 3.5 }}>
                <AlarmClock size={13} />
              </motion.span>
              {overdue.length} overdue
            </motion.button>
          )}
        </AnimatePresence>
        <Button variant="subtle" className="px-3 py-2" onClick={() => goTo(today)} disabled={onToday && !picked}>
          Today
        </Button>
        <div role="radiogroup" aria-label="Calendar range" className="flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {(["month", "week"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={span === s}
              onClick={() => {
                if (s === span) return;
                setExpanded(null);
                // From a month without today in it, open the week they were looking at.
                setPage((p) => ({ at: s === "week" ? (picked ?? p.at) : p.at, dir: s === "week" ? 1 : -1 }));
                setSpan(s);
              }}
              className={cn("relative cursor-pointer rounded-lg px-3 py-1 text-sm font-medium capitalize transition-colors", span === s ? "text-on-accent" : "text-zinc-400 hover:text-white")}
            >
              {span === s && <motion.span layoutId="cal-span" className="absolute inset-0 rounded-lg bg-gradient-to-r from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/25" transition={spring} />}
              <span className="relative">{s}</span>
            </button>
          ))}
        </div>
      </div>

      <LayoutGroup id="calendar">
        <NoDateTray count={undated.length} open={trayOpen} onOpenChange={setTrayOpen} dragging={!!drag} over={drag?.over === NO_DATE} fromHere={drag?.from === NO_DATE} landed={undated.some((t) => t.id === landing?.id) ? landing?.n : undefined}>
          {undated.map((t) => card(t))}
        </NoDateTray>
      </LayoutGroup>

      <Card className="relative overflow-hidden">
        <div className="grid grid-cols-7 border-b border-white/[0.06]">
          {WEEK.map((w, i) => {
            const now = onToday && days.indexOf(today) % 7 === i;
            return (
              <motion.div
                key={w.d}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: i * 0.03 }}
                className={cn("py-2.5 text-center text-[11px] font-medium uppercase tracking-wider transition-colors", now ? "text-violet-300" : "text-zinc-500")}
              >
                {w.short}
              </motion.div>
            );
          })}
        </div>
        <div className="relative overflow-hidden" style={{ perspective: 1400 }}>
          <AnimatePresence mode="popLayout" custom={dir}>
            <motion.div
              key={pageKey}
              custom={dir}
              variants={{
                enter: (d: number) => ({ opacity: 0, x: `${d * 28}%`, rotateY: d * 16 }),
                here: { opacity: 1, x: "0%", rotateY: 0 },
                leave: (d: number) => ({ opacity: 0, x: `${d * -28}%`, rotateY: d * -16 }),
              }}
              initial="enter"
              animate="here"
              exit="leave"
              transition={{ type: "spring", stiffness: 210, damping: 27 }}
              className="w-full"
            >
              <LayoutGroup id={pageKey}>
                {weeks.map((week, row) => (
                  <div key={week[0]} className="grid grid-cols-7">
                    {week.map((day, col) => (
                      <DayCell
                        key={day}
                        day={day}
                        span={span}
                        order={row + col}
                        items={byDay.get(day) ?? []}
                        isToday={day === today}
                        outside={span === "month" && day.slice(0, 7) !== cursor.slice(0, 7)}
                        picked={day === agendaDay}
                        expanded={expanded === day}
                        dragging={!!drag}
                        over={drag?.over === day}
                        origin={drag?.from === day}
                        landed={landing}
                        isDone={isDone}
                        dot={(t) => color(byId.get(t.statusId ?? -1)?.color ?? "slate").hex}
                        onPick={() => setPicked(day)}
                        onExpand={(open) => setExpanded(open ? day : null)}
                        onNew={() => onCreate({ dueDate: day })}
                        renderCard={(t) => card(t, span === "week")}
                      />
                    ))}
                  </div>
                ))}
              </LayoutGroup>
            </motion.div>
          </AnimatePresence>
        </div>
      </Card>

      {/* Phones: days show dots, and the chosen day's tasks are listed here. */}
      <div className="mt-4 sm:hidden">
        <div className="mb-2 flex items-center justify-between">
          <AnimatePresence mode="wait" initial={false}>
            <motion.h3 key={agendaDay} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.15 }} className="text-sm font-semibold">
              {agendaDay === today ? "Today, " : ""}
              {formatDate(agendaDay, { weekday: "long", day: "numeric", month: "long" })}
            </motion.h3>
          </AnimatePresence>
          <Button variant="ghost" className="px-2 py-1.5" onClick={() => onCreate({ dueDate: agendaDay })} aria-label="New task on this day">
            <Plus size={16} />
          </Button>
        </div>
        <LayoutGroup id="agenda">
          <div className="space-y-1.5">
            <AnimatePresence initial={false} mode="popLayout">
              {agenda.map((t) => card(t, true))}
              {agenda.length === 0 && (
                <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-sm text-zinc-500">
                  Nothing due. Hold a task and drag it onto a day to move it.
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </LayoutGroup>
      </div>

      <p className="mt-3 hidden text-xs text-zinc-500 sm:block">
        Drag a task to another day to reschedule it. Hold it over the arrows to change {span}. With the keyboard, focus a task and press Alt with an arrow key.
      </p>

      {createPortal(
        <>
          <AnimatePresence>
            {drag && dragged && (
              <motion.div key="ghost" style={{ x: ghost.x, y: ghost.y, rotate: ghost.rotate, width: drag.width }} className="pointer-events-none fixed left-0 top-0 z-[300]" exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.16 } }}>
                <motion.div
                  initial={{ scale: 1, boxShadow: "0 0 0 0 rgb(0 0 0 / 0)" }}
                  animate={{ scale: 1.06, boxShadow: "0 18px 40px -8px rgb(0 0 0 / 0.55)" }}
                  transition={{ type: "spring", stiffness: 500, damping: 18 }}
                  className="rounded-lg bg-zinc-900 ring-2 ring-violet-400/70"
                >
                  <CardFace task={dragged} status={byId.get(dragged.statusId ?? -1)} members={personal ? [] : members} done={isDone(dragged)} />
                </motion.div>
                <AnimatePresence mode="wait">
                  {drag.over && drag.over !== drag.from && (
                    <motion.span
                      key={drag.over}
                      initial={{ opacity: 0, y: -6, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.06 } }}
                      className="mt-2 inline-block rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2.5 py-1 text-[11px] font-medium text-on-accent shadow-lg"
                    >
                      {drag.over === NO_DATE ? "No due date" : shortDay(drag.over)}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
          {/* Gone if the move was refused or the task has since changed again. */}
          <MovedToast moved={moved && tasks.some((t) => t.id === moved.id && t.dueDate === moved.to) ? moved : null} onClose={() => setMoved(null)} onUndo={(m) => reschedule(m.id, m.to, m.from, { undoable: false })} />
        </>,
        document.body,
      )}
    </div>
  );
}

const shortDay = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short" });

/** Previous / next. While a card is being dragged they pulse, as holding a card over one turns the page. */
function NavButton({ dir, label, dragging, onClick }: { dir: 1 | -1; label: string; dragging: boolean; onClick: () => void }) {
  const Icon = dir === 1 ? ChevronRight : ChevronLeft;
  return (
    <motion.button
      type="button"
      data-cal-nav={dir}
      aria-label={label}
      title={label}
      onClick={onClick}
      whileHover={{ x: dir * 2 }}
      whileTap={{ scale: 0.85 }}
      className={cn("relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors", dragging ? "border-violet-400/60 text-violet-200" : "border-white/10 text-zinc-300 hover:bg-white/5 hover:text-white")}
    >
      {dragging && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl border border-violet-400/70"
          initial={{ opacity: 0.9, scale: 1 }}
          animate={{ opacity: 0, scale: 1.5 }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <Icon size={18} />
    </motion.button>
  );
}

function DayCell({
  day, span, order, items, isToday, outside, picked, expanded, dragging, over, origin, landed, isDone, dot, onPick, onExpand, onNew, renderCard,
}: {
  day: string;
  span: CalendarSpan;
  /** Position along the diagonal, for the wave when a page opens. */
  order: number;
  items: TaskListItem[];
  isToday: boolean;
  /** Belongs to the month before or after. */
  outside: boolean;
  picked: boolean;
  expanded: boolean;
  dragging: boolean;
  over: boolean;
  origin: boolean;
  landed: Landing | null;
  isDone: (t: TaskListItem) => boolean;
  dot: (t: TaskListItem) => string;
  onPick: () => void;
  onExpand: (open: boolean) => void;
  onNew: () => void;
  renderCard: (t: TaskListItem) => ReactNode;
}) {
  const max = MAX_PER_DAY[span];
  // One over the limit is shown rather than replaced by a "+1 more" line of the same height.
  const shown = expanded || items.length <= max + 1 ? items : items.slice(0, max);
  const doneCount = items.filter(isDone).length;
  const allDone = items.length > 0 && doneCount === items.length;
  const landedHere = landed && items.some((t) => t.id === landed.id) ? landed.n : null;
  const target = over && !origin;

  return (
    <motion.div
      data-cal-drop={day}
      onClick={onPick}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest("[data-cal-card], button")) onNew();
      }}
      initial={{ opacity: 0, scale: 0.86, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ ...spring, delay: order * 0.022 }}
      className={cn(
        "relative flex min-w-0 flex-col border-b border-r border-white/[0.05] p-1 [&:nth-child(7n)]:border-r-0 sm:p-1.5",
        span === "month" ? "min-h-14 sm:min-h-32" : "min-h-20 sm:min-h-96",
        isWeekend(day) && "bg-white/[0.015]",
        picked && "max-sm:bg-white/[0.06]",
      )}
    >
      {isToday && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-violet-500/20 via-fuchsia-500/[0.07] to-transparent"
          animate={{ opacity: [0.55, 1, 0.55] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <AnimatePresence>
        {target && (
          <motion.span
            key="target"
            aria-hidden
            layoutId="cal-target"
            className="pointer-events-none absolute inset-0.5 z-10 rounded-xl border-2 border-violet-400/80 bg-violet-500/15"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 38 }}
          />
        )}
      </AnimatePresence>
      {landedHere && <Burst key={landedHere} />}

      <div className={cn("relative mb-1 flex items-center gap-1 transition-opacity", outside && "opacity-40")}>
        <span className="relative flex h-6 min-w-6 items-center justify-center px-1 text-xs font-medium tabular-nums max-sm:mx-auto">
          {isToday && (
            <>
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-fuchsia-500/50"
                animate={{ scale: [1, 1.7], opacity: [0.6, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
              />
              <span aria-hidden className="absolute inset-0 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500" />
            </>
          )}
          <motion.time dateTime={day} animate={{ scale: target ? 1.35 : 1 }} transition={spring} className={cn("relative", isToday ? "text-on-accent" : "text-zinc-300")} aria-label={formatDate(day, { weekday: "long", day: "numeric", month: "long" })}>
            {Number(day.slice(8))}
          </motion.time>
        </span>
        {day.endsWith("-01") && <span className="text-[11px] font-medium text-zinc-400 max-sm:hidden">{formatDate(day, { month: "short" })}</span>}
        <span className="flex-1 max-sm:hidden" />
        <AnimatePresence>
          {allDone && (
            <motion.span
              key="done"
              title="Everything done"
              initial={{ scale: 0, rotate: -120 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 16 }}
              className="flex text-emerald-300 max-sm:hidden"
            >
              <CalendarCheck2 size={14} />
            </motion.span>
          )}
        </AnimatePresence>
        <motion.button
          type="button"
          whileHover={{ rotate: 90, scale: 1.15 }}
          whileTap={{ scale: 0.8 }}
          onClick={(e) => {
            e.stopPropagation();
            onNew();
          }}
          aria-label={`New task on ${formatDate(day, { weekday: "long", day: "numeric", month: "long" })}`}
          title="New task on this day"
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/10 hover:text-white max-sm:hidden"
        >
          <Plus size={14} />
        </motion.button>
      </div>

      {/* Phones: one dot per task. */}
      <button type="button" onClick={onPick} aria-label={`${items.length} due ${formatDate(day, { day: "numeric", month: "long" })}`} aria-pressed={picked} className="flex flex-1 flex-wrap content-start items-start justify-center gap-1 sm:hidden">
        <AnimatePresence initial={false}>
          {items.slice(0, 4).map((t) => (
            <motion.span key={t.id} initial={{ scale: 0 }} animate={{ scale: 1, opacity: isDone(t) ? 0.4 : 1 }} exit={{ scale: 0 }} transition={spring} className="h-1.5 w-1.5 rounded-full" style={{ background: dot(t) }} />
          ))}
        </AnimatePresence>
        {items.length > 4 && <span className="text-[9px] leading-none text-zinc-500">+{items.length - 4}</span>}
      </button>

      <motion.div className={cn("relative flex-1 space-y-1 max-sm:hidden", outside && !dragging && "opacity-50")}>
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map(renderCard)}
        </AnimatePresence>
        {(shown.length < items.length || (expanded && items.length > max + 1)) && (
          <motion.button
            layout="position"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExpand(!expanded);
            }}
            whileHover={{ x: 3 }}
            aria-expanded={expanded}
            className="flex w-full cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <motion.span className="flex" animate={{ rotate: expanded ? 180 : 0 }}><ChevronDown size={12} /></motion.span>
            {expanded ? "Show less" : `${items.length - shown.length} more`}
          </motion.button>
        )}
      </motion.div>

      {items.length > 0 && (
        <span className="relative mt-1.5 block h-0.5 overflow-hidden rounded-full bg-white/[0.06] max-sm:hidden" title={`${doneCount} of ${items.length} done`}>
          <motion.span
            className={cn("block h-full rounded-full", allDone ? "bg-emerald-400" : "bg-gradient-to-r from-violet-500 to-fuchsia-500")}
            initial={{ width: 0 }}
            animate={{ width: `${(doneCount / items.length) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
        </span>
      )}
    </motion.div>
  );
}

type FaceProps = { task: TaskListItem; status: StatusLite | undefined; members: MemberLite[]; done: boolean; roomy?: boolean; overdue?: boolean; onToggle?: () => void };

function CardFace({ task, status, members, done, roomy, overdue, onToggle }: FaceProps) {
  const c = color(status?.color ?? "slate").hex;
  return (
    <div
      className={cn("relative flex items-center gap-1.5 overflow-hidden rounded-lg border-l-[3px] pr-1.5 text-xs", roomy ? "min-h-9 py-1.5 pl-2" : "h-7 pl-1.5")}
      style={{ background: `${c}${done ? "12" : "26"}`, borderLeftColor: c }}
    >
      {roomy && onToggle && (
        <span className="flex shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <DoneCheck done={done} onToggle={onToggle} statusColor={done ? status?.color : undefined} />
        </span>
      )}
      {done && !roomy ? <Check size={12} strokeWidth={3} className="shrink-0" style={{ color: c }} /> : !done && <PriorityIcon p={task.priority} size={12} />}
      <span className={cn("min-w-0 flex-1", roomy ? "line-clamp-2 break-words" : "truncate", done ? "text-zinc-500 line-through" : overdue ? "text-red-300" : "text-zinc-100")}>{task.title}</span>
      {task.subtaskCount > 0 && <SubtaskRing done={task.subtaskDone} total={task.subtaskCount} size={14} label={false} />}
      {task.repeats && <Repeat size={11} className="shrink-0 text-violet-300/80" aria-label="Repeating task" />}
      <span className="shrink-0"><AvatarStack ids={task.assigneeIds} members={members} size={18} max={roomy ? 2 : 1} /></span>
    </div>
  );
}

function TaskCard({
  lifted, landed, takeFocus, glow, onPointerDown, onOpen, onShift, ...face
}: FaceProps & {
  /** Being dragged: the original fades while its copy follows the pointer. */
  lifted: boolean;
  /** Set when this card was just dropped here. */
  landed?: number;
  /** Moved here with the keyboard, so keep the focus on it. */
  takeFocus?: boolean;
  glow?: number;
  onPointerDown: HTMLMotionProps<"div">["onPointerDown"];
  onOpen: () => void;
  /** Move by a number of days (Alt + arrow keys). */
  onShift: (days: number) => void;
}) {
  const { task, status, overdue } = face;
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeFocus) el.current?.focus({ preventScroll: true });
    // Only when it first appears here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <motion.div
      layout
      layoutId={landed ? `cal-${task.id}-${landed}` : `cal-${task.id}`}
      data-cal-card={task.id}
      role="button"
      tabIndex={0}
      ref={el}
      title={`${task.title} · ${status?.name ?? "No status"} · ${PRIORITY_META[task.priority].label}${overdue ? " · Overdue" : ""}`}
      onPointerDown={onPointerDown}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (e.altKey && by) {
          e.preventDefault();
          onShift(by);
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      initial={landed ? { opacity: 0, scale: 1.25 } : { opacity: 0, scale: 0.8 }}
      animate={{ opacity: lifted ? 0.25 : 1, scale: lifted ? 0.94 : 1 }}
      exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.15 } }}
      whileHover={{ y: -2 }}
      transition={landed ? { type: "spring", stiffness: 520, damping: 17 } : { type: "spring", stiffness: 400, damping: 32 }}
      className="relative cursor-grab select-none rounded-lg outline-none [-webkit-touch-callout:none] hover:shadow-lg hover:shadow-black/30 focus-visible:ring-2 focus-visible:ring-violet-400/70"
    >
      <CardFace {...face} />
      {glow && (
        <motion.span
          key={glow}
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-lg ring-2 ring-violet-400"
          initial={{ opacity: 1, scale: 1.12 }}
          animate={{ opacity: [1, 0.3, 1, 0], scale: 1 }}
          transition={{ duration: 2.2, ease: "easeOut" }}
        />
      )}
    </motion.div>
  );
}

function NoDateTray({ count, open, onOpenChange, dragging, over, fromHere, landed, children }: {
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dragging: boolean;
  over: boolean;
  fromHere: boolean;
  /** Set when a card was just dropped here. */
  landed?: number;
  children: ReactNode;
}) {
  const inviting = dragging && !fromHere;
  return (
    <div
      data-cal-drop={NO_DATE}
      className={cn(
        "relative mb-4 rounded-2xl border border-dashed px-3 py-2 transition-colors duration-200",
        over && !fromHere ? "border-violet-400 bg-violet-500/15" : inviting ? "border-violet-400/50 bg-violet-500/[0.06]" : "border-white/10 bg-white/[0.02]",
      )}
    >
      <button type="button" onClick={() => onOpenChange(!open)} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-2 text-left text-xs font-medium text-zinc-400 hover:text-white">
        <motion.span className="flex" animate={inviting ? { rotate: [0, -12, 12, 0], scale: 1.15 } : { rotate: 0, scale: 1 }} transition={inviting ? { rotate: { duration: 0.6, repeat: Infinity, repeatDelay: 0.6 } } : spring}>
          <CalendarOff size={14} />
        </motion.span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={inviting ? "drop" : "label"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}>
            {inviting ? "Drop here to remove the due date" : "No due date"}
          </motion.span>
        </AnimatePresence>
        <motion.span key={count} initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={spring} className="rounded-full bg-white/[0.06] px-2 tabular-nums">
          {count}
        </motion.span>
        <span className="flex-1" />
        {count > 0 && <motion.span className="flex" animate={{ rotate: open ? 180 : 0 }}><ChevronDown size={14} /></motion.span>}
      </button>
      <AnimatePresence initial={false}>
        {open && count > 0 && (
          <motion.div key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
            <div className="-mx-1 grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto px-1 pb-1 pt-2.5 sm:grid-cols-3 lg:grid-cols-5">
              <AnimatePresence initial={false} mode="popLayout">{children}</AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {landed && <Burst key={landed} />}
    </div>
  );
}

const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const reach = i % 2 ? 58 : 38;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, tone: ["bg-violet-400", "bg-fuchsia-400", "bg-emerald-400", "bg-amber-300"][i % 4] };
});

/** A ring and sparks where a card lands. Plays once. */
function Burst() {
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-20">
      <motion.span
        className="absolute -left-8 -top-8 h-16 w-16 rounded-full border-2 border-violet-400"
        initial={{ scale: 0.2, opacity: 0.9 }}
        animate={{ scale: 1.7, opacity: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
      {SPARKS.map((s, i) => (
        <motion.span
          key={i}
          className={cn("absolute h-1.5 w-1.5 rounded-full", s.tone)}
          initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
          animate={{ x: s.x, y: s.y, scale: 0, opacity: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: (i % 3) * 0.02 }}
        />
      ))}
    </span>
  );
}

const UNDO_SECONDS = 6;

function MovedToast({ moved, onClose, onUndo }: { moved: Moved | null; onClose: () => void; onUndo: (m: Moved) => void }) {
  const n = moved?.n;
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(onClose, UNDO_SECONDS * 1000);
    return () => clearTimeout(t);
    // Only a new move restarts the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[150] flex justify-center px-4">
      <AnimatePresence mode="wait">
        {moved && (
          <motion.div
            key={moved.n}
            role="status"
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95, transition: { duration: 0.15 } }}
            transition={spring}
            className="pointer-events-auto relative flex max-w-full items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-zinc-900/95 py-2 pl-4 pr-2 text-sm shadow-2xl shadow-black/50 backdrop-blur-xl"
          >
            <span className="min-w-0 truncate text-zinc-200">
              {moved.to ? <>Moved “{moved.title}” to <b className="font-semibold text-white">{shortDay(moved.to)}</b></> : <>Removed the due date from “{moved.title}”</>}
            </span>
            <button type="button" onClick={() => onUndo(moved)} className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-violet-300 transition-colors hover:bg-white/[0.08]">
              <Undo2 size={14} /> Undo
            </button>
            <motion.span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-gradient-to-r from-violet-500 to-fuchsia-500" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: UNDO_SECONDS, ease: "linear" }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
