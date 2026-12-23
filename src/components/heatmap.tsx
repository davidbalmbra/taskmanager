"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { HEAT } from "@/lib/chart-colors";

type Day = { date: string; count: number };

const fmt = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", ...opts });

/** Level 0-4 on a scale relative to the busiest day, so a quiet team still sees contrast. */
function level(count: number, max: number) {
  if (count === 0 || max === 0) return 0;
  return Math.max(1, Math.ceil((count / max) * 4));
}

/**
 * A GitHub-style calendar: one column per week (Monday at the top), each square brighter the
 * more happened that day (completed tasks, unless `noun` says otherwise). Hover or focus a square for the exact number.
 */
export function CompletionHeatmap({ days, max, noun = ["task completed", "tasks completed"] }: { days: Day[]; max: number; noun?: [one: string, many: string] }) {
  const [hover, setHover] = useState<number | null>(null);
  const weeks: Day[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  // A month label over the first week that starts in that month.
  const months = weeks.map((w, i) => {
    const m = w[0].date.slice(0, 7);
    return i === 0 || m !== weeks[i - 1][0].date.slice(0, 7) ? fmt(w[0].date, { month: "short" }) : "";
  });
  const h = hover !== null ? days[hover] : null;
  const col = hover !== null ? Math.floor(hover / 7) : 0;

  return (
    <div>
      <div className="flex gap-2">
        {/* Day labels */}
        <div className="grid shrink-0 grid-rows-[auto_repeat(7,1fr)] gap-[3px] pt-px text-[10px] leading-none text-zinc-500">
          <span className="h-3" />
          {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
            <span key={i} className="flex items-center">{d}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" onMouseLeave={() => setHover(null)}>
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
            {months.map((m, i) => (
              <span key={i} suppressHydrationWarning className="h-3 overflow-visible whitespace-nowrap text-[10px] leading-none text-zinc-500">{m}</span>
            ))}
            {weeks.map((w, wi) => (
              <div key={wi} className="grid grid-rows-7 gap-[3px]" style={{ gridColumn: wi + 1, gridRow: 2 }}>
                {w.map((d, di) => {
                  const idx = wi * 7 + di;
                  const lv = level(d.count, max);
                  return (
                    <motion.button
                      key={d.date}
                      suppressHydrationWarning
                      type="button"
                      initial={{ opacity: 0, scale: 0.3 }}
                      animate={{ opacity: 1, scale: hover === idx ? 1.25 : 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 26, delay: hover === null ? wi * 0.018 + di * 0.01 : 0 }}
                      onMouseEnter={() => setHover(idx)}
                      onFocus={() => setHover(idx)}
                      onBlur={() => setHover(null)}
                      aria-label={`${d.count} ${noun[d.count === 1 ? 0 : 1]} on ${fmt(d.date, { weekday: "long", day: "numeric", month: "long" })}`}
                      className="aspect-square w-full cursor-default rounded-[3px] outline-none ring-violet-400/70 focus-visible:ring-2"
                      style={{ background: HEAT[lv] }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <AnimatePresence>
            {h && (
              <motion.div
                key="tip"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                className="pointer-events-none absolute -top-9 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-zinc-900/95 px-2.5 py-1.5 text-xs shadow-xl"
                style={{ left: `clamp(70px, ${((col + 0.5) / weeks.length) * 100}%, calc(100% - 70px))` }}
              >
                <b className="font-semibold text-white">{h.count}</b>
                <span className="text-zinc-400"> {noun[h.count === 1 ? 0 : 1]} · {fmt(h.date, { weekday: "short", day: "numeric", month: "short" })}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-zinc-500">
        Less
        {HEAT.map((c, i) => (
          <span key={i} className="h-2.5 w-2.5 rounded-[2px]" style={{ background: c }} />
        ))}
        More
      </div>
    </div>
  );
}
