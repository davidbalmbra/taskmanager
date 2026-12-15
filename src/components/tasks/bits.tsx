"use client";

import { motion } from "motion/react";
import { Check, ChevronsUp, ChevronUp, Equal, ChevronDown, CalendarDays } from "lucide-react";
import { color } from "@/lib/colors";
import { PRIORITY_META, describeDue, type Priority } from "@/lib/task-meta";
import { Avatar, cn } from "@/components/ui";

export type StatusLite = { id: number; name: string; color: string; isDone: boolean; isDefault: boolean; position: number };
export type MemberLite = { id: number; name: string; email: string; projectRole: "admin" | "member" | "workspace" };

export function StatusDot({ c, size = 10 }: { c: string; size?: number }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color(c).hex, boxShadow: `0 0 10px ${color(c).hex}66` }} />;
}

export function StatusPill({ status, className }: { status: StatusLite | undefined; className?: string }) {
  if (!status) return <span className={cn("text-xs text-zinc-500", className)}>No status</span>;
  const c = color(status.color).hex;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", className)} style={{ background: `${c}24`, borderColor: `${c}40`, color: c }}>
      <StatusDot c={status.color} size={7} /> <span className="truncate">{status.name}</span>
    </span>
  );
}

const PRIORITY_ICON = { urgent: ChevronsUp, high: ChevronUp, medium: Equal, low: ChevronDown } as const;

export function PriorityIcon({ p, size = 14, withLabel }: { p: Priority; size?: number; withLabel?: boolean }) {
  const Icon = PRIORITY_ICON[p];
  const m = PRIORITY_META[p];
  return (
    <span className="inline-flex items-center gap-1 text-xs" style={{ color: m.color }} title={`${m.label} priority`}>
      <Icon size={size} strokeWidth={2.5} />
      {withLabel && m.label}
    </span>
  );
}

export function DueChip({ due, done }: { due: string | null; done: boolean }) {
  const d = describeDue(due, done);
  if (!d) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium",
        d.tone === "overdue" && "bg-red-500/15 text-red-300",
        d.tone === "soon" && "bg-amber-500/15 text-amber-300",
        d.tone === "normal" && "bg-white/[0.06] text-zinc-400",
        d.tone === "done" && "text-zinc-600 line-through",
      )}
    >
      <CalendarDays size={11} /> {d.text}
    </span>
  );
}

export function AvatarStack({ ids, members, size = 24, max = 3 }: { ids: number[]; members: MemberLite[]; size?: number; max?: number }) {
  const people = ids.map((id) => members.find((m) => m.id === id)).filter(Boolean) as MemberLite[];
  if (!people.length) return null;
  return (
    <span className="flex -space-x-1.5">
      {people.slice(0, max).map((p) => <Avatar key={p.id} name={p.name} size={size} />)}
      {people.length > max && (
        <span className="flex items-center justify-center rounded-full bg-zinc-800 text-[10px] text-zinc-300 ring-2 ring-zinc-950" style={{ width: size, height: size }}>
          +{people.length - max}
        </span>
      )}
    </span>
  );
}

/** Round checkbox that pops and draws a tick. */
export function DoneCheck({ done, onToggle, disabled, statusColor }: { done: boolean; onToggle: () => void; disabled?: boolean; statusColor?: string }) {
  const c = color(statusColor ?? "emerald").hex;
  return (
    <motion.button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      disabled={disabled}
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.8 }}
      className="relative flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-colors"
      style={{ borderColor: done ? c : "color-mix(in oklab, var(--color-white) 25%, transparent)", background: done ? c : "transparent" }}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      aria-pressed={done}
    >
      <motion.span initial={false} animate={{ scale: done ? 1 : 0, rotate: done ? 0 : -45 }} transition={{ type: "spring", stiffness: 600, damping: 20 }}>
        <Check size={12} strokeWidth={3.5} className="text-white" />
      </motion.span>
      {done && (
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{ boxShadow: `0 0 0 0 ${c}` }}
          initial={{ boxShadow: `0 0 0 0 ${c}aa` }}
          animate={{ boxShadow: `0 0 0 10px ${c}00` }}
          transition={{ duration: 0.5 }}
        />
      )}
    </motion.button>
  );
}

/** Toggle-chips for choosing assignees. */
export function AssigneePicker({ members, value, onChange }: { members: MemberLite[]; value: number[]; onChange: (ids: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {members.map((m) => {
        const on = value.includes(m.id);
        return (
          <motion.button
            type="button"
            key={m.id}
            whileTap={{ scale: 0.92 }}
            onClick={() => onChange(on ? value.filter((v) => v !== m.id) : [...value, m.id])}
            className={cn(
              "flex cursor-pointer items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-xs transition-colors",
              on ? "border-violet-400/50 bg-violet-500/15 text-white" : "border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-200",
            )}
            aria-pressed={on}
          >
            <Avatar name={m.name} size={20} />
            {m.name.split(" ")[0]}
            {on && <Check size={11} className="text-violet-300" />}
          </motion.button>
        );
      })}
    </div>
  );
}
