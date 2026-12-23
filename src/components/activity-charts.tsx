"use client";

import { animate, AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./ui";

const fmt = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

/**
 * Plays the entrance of whatever is inside when it scrolls into view, rather than on page load.
 * The contents are laid out from the start (invisible), so nothing jumps, then mounted afresh.
 */
export function PlayInView({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -60px 0px" });
  return (
    <div ref={ref} className={className}>
      <div key={seen ? "play" : "wait"} className={cn("h-full", !seen && "invisible")}>{children}</div>
    </div>
  );
}

/** The dark bubble every chart here uses. `at` is 0-1 across the chart. */
function Tip({ at, children }: { at: number; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-60 rounded-lg border border-white/10 bg-zinc-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
      // Slides from left-aligned to right-aligned across the chart, so it never leaves the card.
      style={{ left: `${at * 100}%`, translate: `${-at * 100}% 0` }}
    >
      {children}
    </motion.div>
  );
}

const niceTop = (v: number) => {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 6, 8, 10].map((m) => m * p).find((x) => x >= v)!;
};

export type Layer = { key: string; label: string; color: string };

/** Stacked columns over time that grow from the baseline in a wave. Hover or focus one for its numbers. */
export function StackedColumns({ bins, layers, height = 220, label }: { bins: { from: string; to: string; values: Record<string, number> }[]; layers: Layer[]; height?: number; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = bins.map((b) => layers.reduce((n, l) => n + b.values[l.key], 0));
  const top = niceTop(Math.max(0, ...totals));
  const every = Math.max(1, Math.ceil(bins.length / 6));
  const span = (b: { from: string; to: string }) =>
    b.from === b.to ? fmt(b.from, { weekday: "short", day: "numeric", month: "short" }) : `${fmt(b.from, { day: "numeric", month: "short" })} – ${fmt(b.to, { day: "numeric", month: "short" })}`;
  return (
    <div role="group" aria-label={label}>
      <div className="flex gap-2">
        <div className="relative w-6 shrink-0 text-[10px] tabular-nums text-zinc-500" style={{ height }}>
          {[top, top / 2, 0].map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - t / top) * 100}%` }}>{t}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }} onPointerLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((t) => (
            <span key={t} className="absolute inset-x-0 h-px bg-white/[0.06]" style={{ top: `${t * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {bins.map((b, i) => (
              <button
                key={b.from}
                type="button"
                onPointerEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${span(b)}: ${totals[i]} ${totals[i] === 1 ? "action" : "actions"}${totals[i] ? ` (${layers.filter((l) => b.values[l.key]).map((l) => `${l.label} ${b.values[l.key]}`).join(", ")})` : ""}`}
                className={cn("flex h-full min-w-0 flex-1 cursor-default items-end justify-center rounded-md px-px outline-none transition-colors", hover === i && "bg-white/[0.05]")}
              >
                <motion.span
                  className="flex w-full max-w-6 origin-bottom flex-col-reverse gap-[2px]"
                  style={{ height: `${(totals[i] / top) * 100}%` }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1, opacity: hover === null || hover === i ? 1 : 0.45 }}
                  transition={{ scaleY: { type: "spring", stiffness: 170, damping: 17, delay: i * (0.5 / bins.length) }, opacity: { duration: 0.15 } }}
                >
                  {layers.filter((l) => b.values[l.key] > 0).map((l) => (
                    <span key={l.key} className="min-h-px w-full last:rounded-t-[4px]" style={{ flex: `${b.values[l.key]} 1 0`, background: l.color }} />
                  ))}
                </motion.span>
              </button>
            ))}
          </div>
          <AnimatePresence>
            {hover !== null && bins[hover] && (
              <Tip key="tip" at={(hover + 0.5) / bins.length}>
                <p className="mb-1 text-zinc-400">{span(bins[hover])} · <b className="text-white">{totals[hover]}</b> {totals[hover] === 1 ? "action" : "actions"}</p>
                {layers.filter((l) => bins[hover].values[l.key] > 0).map((l) => (
                  <p key={l.key} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                    <b className="tabular-nums text-white">{bins[hover].values[l.key]}</b>
                    <span className="text-zinc-400">{l.label}</span>
                  </p>
                ))}
              </Tip>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="ml-8 mt-2 flex text-[10px] text-zinc-500">
        {bins.map((b, i) => (
          <span key={b.from} className="relative h-3 min-w-0 flex-1">
            {(bins.length - 1 - i) % every === 0 && (
              <span className={cn("absolute whitespace-nowrap", i === bins.length - 1 && bins.length > 10 ? "right-0" : i === 0 ? "left-0" : "left-1/2 -translate-x-1/2")}>
                {fmt(b.from, bins.length <= 7 ? { weekday: "short" } : { day: "numeric", month: "short" })}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Weekday by hour: the bigger and brighter the dot, the more happened then. */
export function PunchCard({ data }: { data: number[][] }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const max = Math.max(1, ...data.flat());
  return (
    <div className="relative" onPointerLeave={() => setHover(null)}>
      <div className="grid items-center gap-y-0.5" style={{ gridTemplateColumns: "2rem repeat(24, minmax(0, 1fr))" }}>
        {data.map((row, d) => [
          <span key={`l${d}`} className="text-[10px] text-zinc-500">{WEEKDAYS[d]}</span>,
          ...row.map((n, h) => (
            <span
              key={`${d}-${h}`}
              role="img"
              aria-label={`${WEEKDAY_NAMES[d]} ${hourLabel(h)}: ${n}`}
              onPointerEnter={() => setHover([d, h])}
              className={cn("flex aspect-square items-center justify-center rounded-md transition-colors", hover?.[0] === d && hover[1] === h && "bg-white/[0.07]")}
            >
              {n === 0 ? (
                <span className="h-0.5 w-0.5 rounded-full bg-white/15" />
              ) : (
                <motion.span
                  className="rounded-full bg-violet-500"
                  style={{ width: `${28 + 64 * Math.sqrt(n / max)}%`, aspectRatio: 1 }}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 0.4 + 0.6 * (n / max) }}
                  transition={{ type: "spring", stiffness: 320, damping: 14, delay: h * 0.02 + d * 0.03 }}
                />
              )}
            </span>
          )),
        ])}
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="relative h-4 text-[10px] tabular-nums text-zinc-500">
            {h % 6 === 0 && <span className="absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap">{hourLabel(h)}</span>}
          </span>
        ))}
      </div>
      <AnimatePresence>
        {hover && (
          <Tip key="tip" at={(hover[1] + 1) / 25}>
            <b className="text-white">{data[hover[0]][hover[1]]}</b>
            <span className="text-zinc-400"> {data[hover[0]][hover[1]] === 1 ? "action" : "actions"} · {WEEKDAYS[hover[0]]} {hourLabel(hover[1])}–{hourLabel((hover[1] + 1) % 24)}</span>
          </Tip>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Plain columns for a handful of ordered groups, each with its number on top. */
export function Columns({ items, color, height = 170, unit }: { items: { label: string; count: number }[]; color: string; height?: number; unit: [one: string, many: string] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="flex gap-2">
      {items.map((it, i) => (
        <div key={it.label} className="group min-w-0 flex-1 text-center" title={`${it.label}: ${it.count} ${unit[it.count === 1 ? 0 : 1]}`}>
          <div className="flex flex-col items-center justify-end border-b border-white/10" style={{ height }}>
            <motion.span
              className={cn("mb-1 text-xs tabular-nums", it.count ? "text-zinc-200" : "text-zinc-600")}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 + i * 0.07 }}
            >
              {it.count}
            </motion.span>
            <motion.span
              className="w-full max-w-6 rounded-t-[4px] transition-[filter] group-hover:brightness-125"
              style={{ background: color }}
              initial={{ height: 0 }}
              animate={{ height: `${(it.count / max) * 82}%` }}
              transition={{ type: "spring", stiffness: 130, damping: 14, delay: i * 0.07 }}
            />
          </div>
          <span className="mt-1.5 block text-[10px] leading-tight text-zinc-500">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

/** One whole split into parts, sliding open left to right. */
export function SplitBar({ parts, label }: { parts: { key: string; label: string; color: string; value: number }[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  return (
    <div>
      <div className="h-7 overflow-hidden rounded-md bg-white/[0.05]" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value} (${pct(p.value)}%)`).join(", ")}`}>
        <motion.div className="flex h-full gap-[2px]" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}>
          {parts.filter((p) => p.value > 0).map((p) => (
            <span key={p.key} className="h-full min-w-1 rounded-[4px] transition-[filter] hover:brightness-125" style={{ flex: `${p.value} 1 0`, background: p.color }} title={`${p.label}: ${p.value} (${pct(p.value)}%)`} />
          ))}
        </motion.div>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {parts.map((p, i) => (
          <motion.li key={p.key} className="flex items-center gap-2" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.07 }}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate text-zinc-300">{p.label}</span>
            <span className="tabular-nums text-zinc-100">{p.value}</span>
            <span className="w-9 text-right text-xs tabular-nums text-zinc-500">{pct(p.value)}%</span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/** A tiny line that draws itself, ending in a dot. Decorative: the numbers are next to it. */
export function Sparkline({ values, color, height = 36, delay = 0 }: { values: number[]; color: string; height?: number; delay?: number }) {
  const max = Math.max(1, ...values);
  const x = (i: number) => (values.length < 2 ? 0 : (i / (values.length - 1)) * 100);
  const y = (v: number) => height - 4 - (v / max) * (height - 8);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join("");
  const last = values.at(-1) ?? 0;
  return (
    <div className="relative mr-1.5" style={{ height }} aria-hidden>
      {/* Wiped in with a clip: animating pathLength leaves gaps in a line that is stretched to fit. */}
      <motion.svg
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
        initial={{ clipPath: "inset(-10% 100% -10% -2%)" }}
        animate={{ clipPath: "inset(-10% -2% -10% -2%)" }}
        transition={{ duration: 1, ease: "easeInOut", delay }}
      >
        <path d={`${d}L100,${height}L0,${height}Z`} style={{ fill: color }} opacity={0.1} />
        <path d={d} fill="none" style={{ stroke: color }} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </motion.svg>
      <motion.span
        className="absolute -right-1 h-2 w-2 -translate-y-1/2 rounded-full ring-2 ring-zinc-950"
        style={{ top: y(last), background: color }}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 14, delay: delay + 0.9 }}
      />
    </div>
  );
}

/** Counts up to a number with a fixed number of decimals and an optional ending, such as "%" or " days". */
export function CountUp({ value, decimals = 0, suffix = "", className }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const still = useReducedMotion();
  const from = useRef(0);
  useEffect(() => {
    if (!inView) return;
    const show = (v: number) => {
      from.current = v;
      if (ref.current) ref.current.textContent = v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
    };
    if (still) return show(value);
    // Starts from the number on screen, so a live update rolls on instead of restarting at 0.
    const c = animate(from.current, value, { duration: 1.2, ease: [0.16, 1, 0.3, 1], onUpdate: show });
    return () => c.stop();
  }, [inView, value, decimals, suffix, still]);
  return <span ref={ref} className={className}>0{suffix}</span>;
}
