"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Check, CircleCheck, CircleDashed, Flag, Trash2, UserMinus, Users, X } from "lucide-react";
import { Avatar, cn } from "@/components/ui";
import { OptionList, PopoverPanel, menuKeys, usePopover } from "@/components/popover";
import { PRIORITIES, PRIORITY_META, type Priority } from "@/lib/task-meta";
import { PriorityIcon, StatusDot, type MemberLite, type StatusLite } from "./bits";

export type BulkChange =
  | { statusId: number }
  | { done: boolean }
  | { dueDate: string | null }
  | { priority: Priority }
  | { addAssignee: number }
  | { removeAssignee: number }
  | { clearAssignees: true };

type Props = {
  count: number;
  statuses: StatusLite[];
  members: MemberLite[];
  /** How many of the selected tasks each person is assigned to, for the menu's check marks. */
  assignedCounts: Record<number, number>;
  allDone: boolean;
  personal: boolean;
  busy: boolean;
  onChange: (c: BulkChange) => void;
  onDelete: () => void;
  onClear: () => void;
};

const btn =
  "flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-zinc-300 outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:bg-white/[0.1] disabled:pointer-events-none disabled:opacity-50";

const noop = () => () => {};

/** The floating bar that appears when tasks are ticked, for changing them all at once. */
export function BulkBar(props: Props) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {props.count > 0 && (
        <motion.div
          role="toolbar"
          aria-label="Bulk actions"
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 40, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
          className="fixed inset-x-3 bottom-4 z-[150] mx-auto flex max-w-max flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/10 bg-zinc-900/90 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl sm:bottom-6"
        >
          <Bar {...props} />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Bar({ count, statuses, members, assignedCounts, allDone, personal, busy, onChange, onDelete, onClear }: Props) {
  const [confirming, setConfirming] = useState(false);
  // Asking again is only needed until the selection changes.
  const [lastCount, setLastCount] = useState(count);
  if (lastCount !== count) {
    setLastCount(count);
    setConfirming(false);
  }

  return (
    <>
      <span className="flex items-center gap-2 pl-2 pr-1 text-sm font-medium">
        <motion.span
          key={count}
          initial={{ scale: 1.4 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 18 }}
          className="flex h-6 min-w-6 items-center justify-center rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-1.5 text-xs tabular-nums text-on-accent"
        >
          {count}
        </motion.span>
        <span className="hidden text-zinc-300 sm:inline">selected</span>
      </span>
      <span className="mx-1 h-5 w-px bg-white/10" />

      <button type="button" className={btn} disabled={busy} onClick={() => onChange({ done: !allDone })}>
        {allDone ? <CircleDashed size={15} /> : <CircleCheck size={15} className="text-emerald-400" />}
        {allDone ? "Reopen" : "Complete"}
      </button>

      <StatusButton statuses={statuses} busy={busy} onPick={(statusId) => onChange({ statusId })} />
      {!personal && <AssigneeButton members={members} counts={assignedCounts} total={count} busy={busy} onChange={onChange} />}
      <DueButton busy={busy} onPick={(dueDate) => onChange({ dueDate })} />
      <PriorityButton busy={busy} onPick={(priority) => onChange({ priority })} />

      <span className="mx-1 h-5 w-px bg-white/10" />
      <AnimatePresence mode="wait" initial={false}>
        {confirming ? (
          <motion.span key="confirm" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} className="flex items-center gap-1">
            <button
              type="button"
              autoFocus
              className={cn(btn, "bg-red-500/15 text-red-300 hover:bg-red-500/25 hover:text-red-200")}
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                onDelete();
              }}
            >
              <Trash2 size={15} /> Delete {count}?
            </button>
            <button type="button" className={btn} onClick={() => setConfirming(false)}>Keep</button>
          </motion.span>
        ) : (
          <motion.button key="delete" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cn(btn, "hover:text-red-300")} disabled={busy} onClick={() => setConfirming(true)}>
            <Trash2 size={15} /> <span className="hidden sm:inline">Delete</span>
          </motion.button>
        )}
      </AnimatePresence>
      <button type="button" className={cn(btn, "px-2")} onClick={onClear} aria-label="Clear selection" title="Clear selection (Esc)">
        <X size={15} />
      </button>
    </>
  );
}

function StatusButton({ statuses, busy, onPick }: { statuses: StatusLite[]; busy: boolean; onPick: (id: number) => void }) {
  const pop = usePopover({ width: 210 });
  const { setTrigger } = pop;
  return (
    <>
      <button ref={setTrigger} type="button" className={btn} disabled={busy} aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen((o) => !o)}>
        <StatusDot c={statuses.find((s) => !s.isDone)?.color ?? "slate"} size={9} /> Status
      </button>
      <PopoverPanel pop={pop} label="Set status">
        <OptionList
          value={-1}
          options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))}
          onPick={(v) => {
            onPick(v);
            pop.close(true);
          }}
        />
      </PopoverPanel>
    </>
  );
}

function PriorityButton({ busy, onPick }: { busy: boolean; onPick: (p: Priority) => void }) {
  const pop = usePopover({ width: 180 });
  const { setTrigger } = pop;
  return (
    <>
      <button ref={setTrigger} type="button" className={btn} disabled={busy} aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen((o) => !o)}>
        <Flag size={14} /> <span className="hidden md:inline">Priority</span>
      </button>
      <PopoverPanel pop={pop} label="Set priority">
        <OptionList
          value={"" as Priority}
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon p={p} /> }))}
          onPick={(v) => {
            onPick(v);
            pop.close(true);
          }}
        />
      </PopoverPanel>
    </>
  );
}

/** Ticks show who is on all the selected tasks; a dash means some of them. Picking adds, or removes if everyone already has them. */
function AssigneeButton({ members, counts, total, busy, onChange }: { members: MemberLite[]; counts: Record<number, number>; total: number; busy: boolean; onChange: (c: BulkChange) => void }) {
  const pop = usePopover({ width: 250 });
  const { setTrigger } = pop;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pop.open) requestAnimationFrame(() => list.current?.querySelector<HTMLElement>("[data-menu-item]")?.focus({ preventScroll: true }));
  }, [pop.open]);
  return (
    <>
      <button ref={setTrigger} type="button" className={btn} disabled={busy} aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen((o) => !o)}>
        <Users size={15} /> <span className="hidden sm:inline">Assign</span>
      </button>
      <PopoverPanel pop={pop} label="Assignees">
        <p className="border-b border-white/[0.06] px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Assign selected tasks to</p>
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto p-1" onKeyDown={menuKeys}>
          {members.map((m) => {
            const n = counts[m.id] ?? 0;
            const all = n === total;
            return (
              <button
                key={m.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={all ? true : n > 0 ? "mixed" : false}
                data-menu-item=""
                onClick={() => onChange(all ? { removeAssignee: m.id } : { addAssignee: m.id })}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-zinc-300 outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:bg-white/[0.08]"
              >
                <Avatar name={m.name} userId={m.id} size={22} />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                {n > 0 && !all && <span className="text-[11px] tabular-nums text-zinc-500">{n}/{total}</span>}
                <span className={cn("flex h-4 w-4 items-center justify-center rounded border", all ? "border-violet-400 bg-violet-500 text-on-accent" : n > 0 ? "border-violet-400/60" : "border-white/20")}>
                  {all ? <Check size={11} strokeWidth={3} /> : n > 0 ? <span className="h-0.5 w-2 rounded bg-violet-300" /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            onChange({ clearAssignees: true });
            pop.close(true);
          }}
          className="flex w-full shrink-0 cursor-pointer items-center gap-2 border-t border-white/[0.06] px-3 py-2 text-left text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-white"
        >
          <UserMinus size={13} /> Remove everyone
        </button>
      </PopoverPanel>
    </>
  );
}

function isoDay(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function DueButton({ busy, onPick }: { busy: boolean; onPick: (d: string | null) => void }) {
  const pop = usePopover({ width: 230, maxHeight: 360 });
  const { setTrigger } = pop;
  const [custom, setCustom] = useState("");
  const nextMonday = (8 - new Date().getDay()) % 7 || 7;
  const quick: { label: string; value: string | null }[] = [
    { label: "Today", value: isoDay(0) },
    { label: "Tomorrow", value: isoDay(1) },
    { label: "Next Monday", value: isoDay(nextMonday) },
    { label: "In a week", value: isoDay(7) },
  ];
  const pick = (v: string | null) => {
    onPick(v);
    pop.close(true);
  };
  return (
    <>
      <button ref={setTrigger} type="button" className={btn} disabled={busy} aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen((o) => !o)}>
        <CalendarDays size={15} /> <span className="hidden sm:inline">Due</span>
      </button>
      <PopoverPanel pop={pop} label="Set due date">
        <div className="p-1" onKeyDown={menuKeys}>
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              role="menuitem"
              data-menu-item=""
              onClick={() => pick(q.value)}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm text-zinc-300 outline-none hover:bg-white/[0.06] hover:text-white focus-visible:bg-white/[0.08]"
            >
              {q.label}
              <span className="text-xs text-zinc-500">{new Date(`${q.value}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span>
            </button>
          ))}
        </div>
        <form
          className="flex gap-1.5 border-t border-white/[0.06] p-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (custom) pick(custom);
          }}
        >
          <input
            type="date"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            aria-label="Pick a date"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-sm text-white outline-none [color-scheme:inherit] focus:border-violet-400/60"
          />
          <button type="submit" disabled={!custom} className="cursor-pointer rounded-lg bg-white/[0.08] px-2.5 text-sm hover:bg-white/[0.14] disabled:opacity-40">Set</button>
        </form>
        <button
          type="button"
          onClick={() => pick(null)}
          className="w-full shrink-0 cursor-pointer border-t border-white/[0.06] px-3 py-2 text-left text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-white"
        >
          Clear due date
        </button>
      </PopoverPanel>
    </>
  );
}
