"use client";

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, useSyncExternalStore, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Inbox, MessageSquare, Paperclip, Plus, Repeat, Sparkles } from "lucide-react";
import type { TaskListItem } from "@/lib/tasks";
import { color } from "@/lib/colors";
import { PRIORITIES, PRIORITY_META } from "@/lib/task-meta";
import { cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { DoneCheck, DueChip, PriorityIcon, StatusDot, type StatusLite } from "./bits";
import { AssigneeMenu } from "./assignee-menu";
import { QuickAdd } from "./quick-add";
import { SubtaskRing } from "./subtask-ring";
import type { TaskViewProps } from "./task-views";
import { useCardDrag } from "./use-card-drag";

const noop = () => () => {};
const snappy = { type: "spring", stiffness: 420, damping: 34 } as const;

/** Long columns (usually Done) start with this many cards. */
const PAGE = 40;

/** Holds tasks whose status was deleted. Cards can leave it but not enter it. */
const NO_STATUS: StatusLite = { id: -1, name: "No status", color: "slate", isDone: false, isDefault: false, position: -1 };

/**
 * One column per status. Drag a card to change its status, or focus it and press Shift + ← / →.
 * Cards keep the list's order (priority, then due date), so the slot opens where a card will stay.
 */
export function KanbanBoard({ tasks, statuses, allStatuses, members, personal, projectId, filtersOn, flashes, onOpen, onToggle, onPatch, onCreate }: TaskViewProps) {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const still = useReducedMotion();
  const [limits, setLimits] = useState<Record<number, number>>({});
  const [landed, setLanded] = useState<string | null>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [said, setSaid] = useState("");

  // Cards deal themselves in one by one, but only when the board first opens.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 900);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!landed) return;
    const t = setTimeout(() => setLanded(null), 700);
    return () => clearTimeout(t);
  }, [landed]);
  // A card moved with the keyboard is drawn again in its new column, so give it focus back.
  const focusIn = (id: string, column: number, tries = 20) =>
    requestAnimationFrame(() => {
      const el = scroller?.querySelector<HTMLElement>(`[data-column="${column}"] [data-card="${id}"]`);
      if (el) el.focus();
      else if (tries > 0) focusIn(id, column, tries - 1);
    });

  const celebrate = (at: { x: number; y: number }, status: StatusLite) => {
    if (still) return;
    const b = makeBurst(at, color(status.color).hex, status.isDone);
    setBursts((list) => [...list, b]);
    setTimeout(() => setBursts((list) => list.filter((o) => o.id !== b.id)), 1400);
  };

  const { drag, x, y, tilt, onPointerDown, wasDragged } = useCardDrag<TaskListItem>({
    scroller,
    onDrop: (task, to, at) => {
      const status = allStatuses.find((s) => s.id === to);
      if (!status) return;
      setLanded(task.id);
      onPatch(task.id, { statusId: to });
      celebrate(at, status);
      setSaid(`${task.title} moved to ${status.name}`);
    },
  });

  const known = new Set(allStatuses.map((s) => s.id));
  const homeOf = (t: TaskListItem) => (t.statusId !== null && known.has(t.statusId) ? t.statusId : NO_STATUS.id);
  const columns = tasks.some((t) => homeOf(t) === NO_STATUS.id) ? [NO_STATUS, ...statuses] : statuses;
  const overStatus = drag ? columns.find((s) => s.id === drag.over) : undefined;

  const nudge = (t: TaskListItem, by: 1 | -1) => {
    const next = statuses[statuses.findIndex((s) => s.id === t.statusId) + by];
    if (!next) return;
    onPatch(t.id, { statusId: next.id });
    focusIn(t.id, next.id);
    setSaid(`${t.title} moved to ${next.name}`);
  };

  const toggle = (t: TaskListItem, el: HTMLElement | null) => {
    const wasDone = allStatuses.find((s) => s.id === t.statusId)?.isDone;
    const target = allStatuses.find((s) => s.isDone);
    if (!wasDone && target && el) {
      const r = el.getBoundingClientRect();
      celebrate({ x: r.left + 24, y: r.top + 24 }, target);
    }
    onToggle(t);
  };

  return (
    <>
      <LayoutGroup id="kanban">
        <motion.div
          ref={setScroller}
          layoutScroll
          className={cn(
            "-mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-6 pt-2 sm:-mx-2 sm:px-2",
            drag ? "cursor-grabbing select-none" : "max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4",
          )}
        >
          {columns.map((status, i) => {
            const own = tasks.filter((t) => homeOf(t) === status.id);
            const guest = drag && drag.over === status.id && homeOf(drag.item) !== status.id;
            // The held card also appears in the column it is over, as the slot it would drop into.
            const cards = tasks.filter((t) => homeOf(t) === status.id || (guest && t.id === drag.item.id));
            const limit = limits[status.id] ?? PAGE;
            const shown = cards.filter((t, n) => n < limit || t.id === drag?.item.id);
            const leaving = drag && homeOf(drag.item) === status.id && drag.over !== status.id;
            return (
              <Column
                key={status.id}
                status={status}
                index={i}
                count={own.length + (guest ? 1 : 0) - (leaving ? 1 : 0)}
                over={drag?.phase === "drag" && drag.over === status.id}
                dimmed={Boolean(drag && drag.over !== status.id)}
                onNew={status.id === NO_STATUS.id ? undefined : () => onCreate({ statusId: status.id })}
              >
                <ul className="relative px-2">
                  <AnimatePresence mode="popLayout">
                    {shown.map((t, n) => {
                      const held = drag?.item.id === t.id;
                      return (
                        <KanbanCard
                          key={t.id}
                          task={t}
                          status={status}
                          mode={!held ? "card" : drag.over === status.id ? "slot" : "away"}
                          slotHeight={held ? drag.height : 0}
                          fresh={held || landed === t.id}
                          delay={intro ? i * 0.06 + Math.min(n, 10) * 0.035 : 0}
                          flash={flashes[t.id]}
                          members={members}
                          personal={personal}
                          onPointerDown={(e) => onPointerDown(e, t, homeOf(t))}
                          onOpen={() => {
                            if (!wasDragged()) onOpen(t.id);
                          }}
                          onNudge={(by) => nudge(t, by)}
                          onToggle={(el) => toggle(t, el)}
                          onPatch={(p) => onPatch(t.id, p)}
                        />
                      );
                    })}
                  </AnimatePresence>
                </ul>
                <AnimatePresence initial={false}>
                  {cards.length === 0 && <EmptyColumn key="empty" status={status} filtersOn={filtersOn} />}
                </AnimatePresence>
                {cards.length > shown.length && (
                  <button
                    type="button"
                    onClick={() => setLimits((l) => ({ ...l, [status.id]: limit + PAGE }))}
                    className="mx-2 mb-2 flex w-[calc(100%-1rem)] cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
                  >
                    <ChevronDown size={13} /> Show {Math.min(PAGE, cards.length - shown.length)} more
                  </button>
                )}
                {status.id !== NO_STATUS.id && (
                  <QuickAdd projectId={projectId} status={status} onPasteFiles={(files, title) => onCreate({ files, title, statusId: status.id })} />
                )}
              </Column>
            );
          })}
        </motion.div>
      </LayoutGroup>

      <p className="sr-only" role="status" aria-live="polite">{said}</p>

      {mounted &&
        createPortal(
          <>
            <AnimatePresence>
              {drag && (
                <motion.div
                  key="held"
                  aria-hidden
                  data-held-card
                  className="pointer-events-none fixed left-0 top-0 z-[70]"
                  style={{ x, y, rotate: tilt, width: drag.width }}
                  exit={{ opacity: 0, transition: { duration: 0.08 } }}
                >
                  <motion.div
                    initial={{ scale: 1 }}
                    animate={{
                      scale: drag.phase === "drag" ? 1.05 : 1,
                      boxShadow:
                        drag.phase === "drag"
                          ? `0 28px 60px -12px rgb(0 0 0 / 0.55), 0 0 0 1.5px ${color(overStatus?.color ?? "slate").hex}, 0 0 44px ${color(overStatus?.color ?? "slate").hex}55`
                          : `0 4px 12px 0px rgb(0 0 0 / 0.2), 0 0 0 0px ${color(overStatus?.color ?? "slate").hex}, 0 0 0px ${color(overStatus?.color ?? "slate").hex}00`,
                    }}
                    transition={{ type: "spring", stiffness: 480, damping: 26 }}
                    className="rounded-xl"
                  >
                    <CardFace task={drag.item} status={overStatus ?? NO_STATUS} members={members} personal={personal} solid />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
            {bursts.map((b) => <BurstView key={b.id} burst={b} />)}
          </>,
          document.body,
        )}
    </>
  );
}

function Column({
  status, index, count, over, dimmed, onNew, children,
}: {
  status: StatusLite;
  index: number;
  count: number;
  over: boolean;
  dimmed: boolean;
  onNew?: () => void;
  children: React.ReactNode;
}) {
  const c = color(status.color).hex;
  return (
    <motion.section
      data-column={status.id === NO_STATUS.id ? undefined : status.id}
      aria-label={`${status.name}, ${count} ${count === 1 ? "task" : "tasks"}`}
      initial={{ opacity: 0, y: 36, rotateX: -12, scale: 0.96 }}
      animate={{ opacity: dimmed ? 0.62 : 1, y: 0, rotateX: 0, scale: over ? 1.012 : 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 26, delay: over || dimmed ? 0 : index * 0.06 }}
      style={{ transformPerspective: 900, borderColor: over ? `${c}8c` : undefined, boxShadow: over ? `0 0 0 1px ${c}40, 0 18px 50px -18px ${c}80` : undefined }}
      className="relative w-[82vw] max-w-[320px] shrink-0 snap-start rounded-2xl border border-white/[0.08] bg-white/[0.03] transition-[border-color,box-shadow] duration-200 sm:w-auto sm:min-w-[264px] sm:max-w-[420px] sm:flex-1 sm:basis-0"
    >
      {/* The clipping sits on this layer, not the column, so cards can fly across to another column. */}
      {/* Status colour: a bar that draws itself, and a wash that fills the column under a held card. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[15px]">
      <motion.span className="absolute inset-x-0 top-0 h-[3px] origin-left" style={{ background: `linear-gradient(90deg, ${c}, ${c}33)` }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.7, delay: 0.15 + index * 0.08, ease: [0.16, 1, 0.3, 1] }} />
      <motion.span className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${c}2e, ${c}08 70%)` }} initial={false} animate={{ opacity: over ? 1 : 0 }} transition={{ duration: 0.2 }} />
      </span>

      <header className="relative flex items-center gap-2.5 px-4 pb-2.5 pt-4">
        <motion.span className="flex" animate={over ? { scale: [1, 1.6, 1.25] } : { scale: 1 }} transition={{ duration: 0.35 }}>
          <StatusDot c={status.color} />
        </motion.span>
        <h2 className="min-w-0 truncate text-sm font-semibold">{status.name}</h2>
        <RollingCount n={count} />
        {onNew && (
          <motion.button
            type="button"
            onClick={onNew}
            whileHover={{ rotate: 90, scale: 1.1 }}
            whileTap={{ scale: 0.85 }}
            transition={snappy}
            className="ml-auto cursor-pointer rounded-lg p-1 text-zinc-500 hover:bg-white/5 hover:text-white"
            title={`New task in ${status.name}`}
            aria-label={`New task in ${status.name}`}
          >
            <Plus size={15} />
          </motion.button>
        )}
      </header>
      <div className="relative">{children}</div>
    </motion.section>
  );
}

/** The number rolls up when a card arrives and down when one leaves. */
function RollingCount({ n }: { n: number }) {
  const [last, setLast] = useState({ n, dir: 1 });
  if (last.n !== n) setLast({ n, dir: n > last.n ? 1 : -1 });
  return (
    <span className="relative flex h-5 min-w-6 items-center justify-center overflow-hidden rounded-full bg-white/[0.06] px-2 text-xs tabular-nums text-zinc-400">
      <AnimatePresence mode="popLayout" initial={false} custom={last.dir}>
        <motion.span
          key={n}
          custom={last.dir}
          variants={{ in: (d: number) => ({ y: d * 16, opacity: 0 }), show: { y: 0, opacity: 1 }, out: (d: number) => ({ y: d * -16, opacity: 0 }) }}
          initial="in"
          animate="show"
          exit="out"
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        >
          {n}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function EmptyColumn({ status, filtersOn }: { status: StatusLite; filtersOn: boolean }) {
  const Icon = status.isDone ? Sparkles : Inbox;
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
      <div className="mx-2 mb-2 flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 py-7 text-xs text-zinc-500">
        <motion.span animate={{ y: [0, -5, 0], rotate: [0, -4, 4, 0] }} transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }} style={{ color: color(status.color).hex }}>
          <Icon size={20} />
        </motion.span>
        {filtersOn ? "No matching tasks" : "Drag a task here"}
      </div>
    </motion.div>
  );
}

function KanbanCard({
  task, status, mode, slotHeight, fresh, delay, flash, members, personal, onPointerDown, onOpen, onNudge, onToggle, onPatch,
}: {
  task: TaskListItem;
  status: StatusLite;
  /** "slot": the gap a held card will drop into. "away": closed up, because the card is over another column. */
  mode: "card" | "slot" | "away";
  slotHeight: number;
  /** Being dragged or just dropped: the held card already did the moving, so this one stays put. */
  fresh: boolean;
  delay: number;
  flash?: number;
  members: TaskViewProps["members"];
  personal: boolean;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onOpen: () => void;
  onNudge: (by: 1 | -1) => void;
  onToggle: (el: HTMLElement | null) => void;
  onPatch: TaskViewProps["onPatch"] extends (id: string, p: infer P) => void ? (p: P) => void : never;
}) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const c = color(status.color).hex;
  return (
    <motion.li
      layout="position"
      layoutId={`kanban-${task.id}`}
      initial={mode === "slot" ? { height: 0, opacity: 1 } : { opacity: 0, y: 22, scale: 0.94 }}
      animate={{ opacity: mode === "away" ? 0 : 1, y: 0, scale: 1, height: mode === "away" ? 0 : mode === "slot" ? slotHeight + 8 : "auto" }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: fresh ? 0 : 0.16 } }}
      transition={{ ...snappy, delay, layout: fresh ? { duration: 0 } : { type: "spring", stiffness: 330, damping: 32 } }}
      className={cn("relative", mode === "away" && "overflow-hidden")}
    >
      <AnimatePresence>
        {mode === "slot" && (
          <motion.span
            key="slot"
            data-slot=""
            aria-hidden
            className="absolute inset-x-0 top-0 rounded-xl border-2 border-dashed"
            style={{ borderColor: `${c}99`, height: slotHeight }}
            initial={{ opacity: 0, background: `${c}10` }}
            animate={{ opacity: 1, background: [`${c}10`, `${c}2e`, `${c}10`] }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ opacity: { duration: 0.12 }, background: { duration: 1.3, repeat: Infinity, ease: "easeInOut" } }}
          />
        )}
      </AnimatePresence>
      <div className={cn("pb-2", mode !== "card" && "opacity-0")}>
        <motion.div
          ref={setEl}
          data-card={task.id}
          tabIndex={mode === "card" ? 0 : -1}
          aria-label={`${task.title}. Enter opens it, Shift and an arrow key moves it.`}
          aria-roledescription="Draggable task"
          onPointerDown={onPointerDown}
          onContextMenu={(e) => {
            // A long press on a touch screen picks the card up instead of opening a menu.
            if ((e.nativeEvent as unknown as globalThis.PointerEvent).pointerType === "touch") e.preventDefault();
          }}
          onClick={onOpen}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "Enter") onOpen();
            else if (e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
              e.preventDefault();
              onNudge(e.key === "ArrowRight" ? 1 : -1);
            }
          }}
          whileHover={{ y: -3, transition: { type: "spring", stiffness: 500, damping: 22 } }}
          whileTap={{ scale: 0.985 }}
          className="group relative cursor-grab touch-manipulation select-none rounded-xl outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-violet-400/70"
        >
          <CardFace
            task={task}
            status={status}
            members={members}
            personal={personal}
            onToggle={() => onToggle(el)}
            onPriority={(priority) => onPatch({ priority })}
            onAssignees={(assigneeIds) => onPatch({ assigneeIds })}
          />
          {flash && (
            <motion.span
              key={flash}
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-br from-violet-500/35 via-fuchsia-500/20 to-transparent ring-2 ring-violet-400/70"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 2.2, ease: "easeOut" }}
            />
          )}
        </motion.div>
      </div>
    </motion.li>
  );
}

/** What a card looks like. The copy that follows the pointer has no handlers, so its controls are plain. */
function CardFace({
  task, status, members, personal, solid, onToggle, onPriority, onAssignees,
}: {
  task: TaskListItem;
  status: StatusLite;
  members: TaskViewProps["members"];
  personal: boolean;
  solid?: boolean;
  onToggle?: () => void;
  onPriority?: (p: TaskListItem["priority"]) => void;
  onAssignees?: (ids: number[]) => void;
}) {
  const p = PRIORITY_META[task.priority];
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-white/[0.08] py-3 pl-4 pr-3 transition-colors",
        solid ? "bg-zinc-900" : "bg-zinc-900/70 shadow-md shadow-black/10 group-hover:border-white/20 group-hover:bg-zinc-900",
      )}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: p.color, opacity: status.isDone ? 0.3 : 0.9 }} />
      <div className="flex items-start gap-2.5">
        <DoneCheck done={status.isDone} onToggle={onToggle ?? (() => {})} statusColor={status.isDone ? status.color : undefined} />
        <p className={cn("line-clamp-3 min-w-0 flex-1 text-sm leading-5 [overflow-wrap:anywhere]", status.isDone ? "text-zinc-500 line-through" : "text-zinc-100")}>{task.title}</p>
        <span className="flex shrink-0" onClick={stop}>
          <SelectMenu
            label="Change priority"
            title={`${p.label} priority`}
            value={task.priority}
            onChange={(v) => onPriority?.(v)}
            width={180}
            align="end"
            className="rounded-md p-0.5 transition-colors hover:bg-white/[0.08]"
            options={PRIORITIES.map((v) => ({ value: v, label: PRIORITY_META[v].label, icon: <PriorityIcon p={v} /> }))}
          >
            <PriorityIcon p={task.priority} />
          </SelectMenu>
        </span>
      </div>
      {task.requesterName && <p className="mt-1 truncate pl-[30px] text-xs text-zinc-500/80">Requested by {task.requesterName}</p>}
      <div className="mt-2.5 flex min-h-6 items-center gap-2.5 pl-[30px] text-xs text-zinc-500">
        <DueChip due={task.dueDate} done={status.isDone} />
        {task.late && (
          <span title={status.isDone ? "Done after its day" : "Not done on its day"} className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
            Late
          </span>
        )}
        {task.repeats && <span title="Repeating task" aria-label="Repeating task" className="flex shrink-0 text-violet-300/80"><Repeat size={13} /></span>}
        {task.commentCount > 0 && <span className="flex items-center gap-1"><MessageSquare size={12} /> {task.commentCount}</span>}
        {task.attachmentCount > 0 && <span className="flex items-center gap-1"><Paperclip size={12} /> {task.attachmentCount}</span>}
        {task.subtaskCount > 0 && <SubtaskRing done={task.subtaskDone} total={task.subtaskCount} />}
        {!personal && (
          <span className="ml-auto shrink-0" onClick={stop}>
            <AssigneeMenu variant="compact" members={members} value={task.assigneeIds} onChange={(ids) => onAssignees?.(ids)} />
          </span>
        )}
      </div>
    </div>
  );
}

type Burst = { id: number; x: number; y: number; ring: string; bits: { dx: number; dy: number; fall: number; spin: number; size: number; tint: string; round: boolean }[] };

const PARTY = ["#a78bfa", "#e879f9", "#34d399", "#22d3ee", "#fbbf24", "#fb7185"];
let burstId = 0;

/** A few sparks in the column's colour, or full confetti when a task is finished. */
function makeBurst(at: { x: number; y: number }, tint: string, party: boolean): Burst {
  const n = party ? 34 : 12;
  return {
    id: ++burstId,
    x: at.x,
    y: at.y,
    ring: tint,
    bits: Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const far = (party ? 90 : 60) + Math.random() * (party ? 130 : 40);
      return {
        dx: Math.cos(angle) * far,
        dy: Math.sin(angle) * far * 0.8 - (party ? 50 : 0),
        fall: party ? 90 + Math.random() * 90 : 0,
        spin: Math.random() * 720 - 360,
        size: party ? 6 + Math.random() * 6 : 4 + Math.random() * 3,
        tint: party ? PARTY[i % PARTY.length] : tint,
        round: !party || i % 3 === 0,
      };
    }),
  };
}

function BurstView({ burst }: { burst: Burst }) {
  return (
    <div aria-hidden className="pointer-events-none fixed z-[65]" style={{ left: burst.x, top: burst.y }}>
      <motion.span
        className="absolute -left-12 -top-12 h-24 w-24 rounded-full border-2"
        style={{ borderColor: burst.ring }}
        initial={{ scale: 0.4, opacity: 0.9 }}
        animate={{ scale: 2.4, opacity: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
      {burst.bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute"
          style={{ width: b.size, height: b.round ? b.size : b.size * 0.5, borderRadius: b.round ? 999 : 2, background: b.tint }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
          animate={{ x: [0, b.dx, b.dx * 1.1], y: [0, b.dy, b.dy + b.fall], opacity: [1, 1, 0], scale: [0.4, 1, 0.8], rotate: b.spin }}
          transition={{ duration: b.fall ? 1.25 : 0.6, times: [0, 0.4, 1], ease: "easeOut" }}
        />
      ))}
    </div>
  );
}
