"use client";

import { motion } from "motion/react";
import { X } from "lucide-react";
import { PRIORITIES, PRIORITY_META, type Priority } from "@/lib/task-meta";
import { DAY_PRESETS, WEEK, describeDays, nextOccurrence } from "@/lib/recurring-shared";
import { Button, Input, Label, cn } from "@/components/ui";
import { PriorityIcon } from "./bits";

/** Today on this device, as YYYY-MM-DD. */
export function localToday() {
  return new Date().toLocaleDateString("en-CA");
}

export function formatDay(d: string) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

export function PriorityPicker({ value, onChange, layoutId }: { value: Priority; onChange: (p: Priority) => void; layoutId: string }) {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {PRIORITIES.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={value === p}
          onClick={() => onChange(p)}
          className={cn("relative flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs", value === p ? "text-white" : "text-zinc-400 hover:text-zinc-200")}
        >
          {value === p && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
          <span className="relative flex items-center gap-1"><PriorityIcon p={p} /> {PRIORITY_META[p].label}</span>
        </button>
      ))}
    </div>
  );
}

export function DayPicker({ value, onChange, label = "Repeat on" }: { value: number[]; onChange: (d: number[]) => void; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {WEEK.map((w) => {
          const on = value.includes(w.d);
          return (
            <motion.button
              key={w.d}
              type="button"
              aria-pressed={on}
              aria-label={w.long}
              title={w.long}
              whileTap={{ scale: 0.9 }}
              onClick={() => onChange(on ? value.filter((d) => d !== w.d) : [...value, w.d])}
              className={cn(
                "h-8 w-10 cursor-pointer rounded-lg text-xs font-medium transition-colors",
                on ? "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-on-accent shadow-md shadow-violet-500/20" : "bg-white/[0.06] text-zinc-400 hover:bg-white/10 hover:text-zinc-200",
              )}
            >
              {w.short}
            </motion.button>
          );
        })}
      </div>
      <div className="flex gap-1">
        {DAY_PRESETS.map((p) => (
          <Button key={p.label} type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => onChange(p.days)}>
            {p.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

export type RepeatValue = { days: number[]; startDate: string; endDate: string | null; waitForDone: boolean };

/** Weekdays plus a start and an optional end date, with a plain summary underneath. */
export function RepeatFields({ value, onChange, idPrefix }: { value: RepeatValue; onChange: (v: RepeatValue) => void; idPrefix: string }) {
  const { days, startDate, endDate } = value;
  const badRange = !!endDate && endDate < startDate;
  const next = nextOccurrence(days, startDate, endDate, localToday());
  const summary =
    days.length === 0
      ? "Pick at least one day."
      : badRange
        ? "The end date is before the start date."
        : `A new task appears ${describeDays(days)}, due that day${endDate ? `, until ${formatDay(endDate)}` : ""}. ${next ? `Next: ${next === localToday() ? "today" : formatDay(next)}.` : "No days left in this range."}`;
  return (
    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
      <DayPicker value={days} onChange={(d) => onChange({ ...value, days: d })} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={`${idPrefix}-start`}>Starts</Label>
          <Input id={`${idPrefix}-start`} type="date" required value={startDate} onChange={(e) => onChange({ ...value, startDate: e.target.value })} className="[color-scheme:inherit]" />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-end`}>Ends (optional)</Label>
          <div className="relative">
            <Input id={`${idPrefix}-end`} type="date" min={startDate} value={endDate ?? ""} onChange={(e) => onChange({ ...value, endDate: e.target.value || null })} className="[color-scheme:inherit]" />
            {endDate && (
              <button type="button" aria-label="Clear end date" onClick={() => onChange({ ...value, endDate: null })} className="absolute right-9 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-zinc-500 hover:text-zinc-200">
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
      <p className={cn("text-xs", days.length === 0 || badRange ? "text-amber-300/90" : "text-zinc-500")}>{summary}</p>
      <label className="flex cursor-pointer items-start gap-2.5 border-t border-white/[0.06] pt-3 text-sm">
        <input
          type="checkbox"
          checked={value.waitForDone}
          onChange={(e) => onChange({ ...value, waitForDone: e.target.checked })}
          className="mt-0.5 h-4 w-4 cursor-pointer accent-violet-500"
        />
        <span>
          Don&rsquo;t make a new one while the last one is still open
          <span className="block text-xs text-zinc-500">If it isn&rsquo;t done on its day, it carries over instead of piling up, and it&rsquo;s flagged as late.</span>
        </span>
      </label>
    </div>
  );
}
