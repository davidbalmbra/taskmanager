"use client";

import { motion } from "motion/react";
import { useId, useMemo, useRef, useState } from "react";
import { cn } from "./ui";

export { SERIES } from "@/lib/chart-colors";

const fmtDay = (d: string, long = false) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });

type Line = { key: string; label: string; color: string; values: number[] };

/**
 * Line chart over days with a crosshair and a tooltip that lists every series at that day.
 * Lines draw themselves in; `area` fills under a single series.
 */
export function LineChart({
  dates,
  lines,
  height = 220,
  area = false,
  compact = false,
  label,
}: {
  dates: string[];
  lines: Line[];
  height?: number;
  area?: boolean;
  compact?: boolean;
  label: string;
}) {
  const uid = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = height;
  const pad = compact ? { l: 4, r: 4, t: 8, b: 4 } : { l: 32, r: 8, t: 12, b: 26 };
  const max = Math.max(1, ...lines.flatMap((l) => l.values));
  const nice = niceMax(max);
  const n = dates.length;
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const ticks = compact ? [] : [0, nice / 2, nice].map((v) => Math.round(v));
  const every = Math.max(1, Math.ceil(n / 6));

  const paths = useMemo(
    () =>
      lines.map((l) => {
        const d = l.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
        const fill = `${d}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
        return { ...l, d, fill };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, n, nice, H],
  );

  const onMove = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className="relative" ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full overflow-visible"
        style={{ height: H }}
        role="img"
        aria-label={label}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          {paths.map((p) => (
            <linearGradient key={p.key} id={`${uid}-${p.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={p.color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={p.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-white/[0.06]" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        {area &&
          paths.map((p) => (
            <motion.path
              key={`f-${p.key}`}
              d={p.fill}
              fill={`url(#${uid}-${p.key})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.4 }}
            />
          ))}
        {paths.map((p, k) => (
          <motion.path
            key={p.key}
            d={p.d}
            fill="none"
            stroke={p.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.1, ease: "easeInOut", delay: 0.1 + k * 0.15 }}
          />
        ))}
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="currentColor" className="text-white/25" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {/* Markers and labels live in HTML so they keep their shape when the SVG stretches. */}
      {hover !== null &&
        paths.map((p) => (
          <span
            key={p.key}
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-zinc-950"
            style={{ left: `${(x(hover) / W) * 100}%`, top: y(p.values[hover]), background: p.color }}
          />
        ))}
      {!compact &&
        ticks.map((t) => (
          <span key={t} className="pointer-events-none absolute left-0 -translate-y-1/2 text-[10px] tabular-nums text-zinc-500" style={{ top: y(t) }}>
            {t}
          </span>
        ))}
      {!compact && (
        <div className="pointer-events-none relative h-0">
          {dates.map((d, i) =>
            i % every === 0 || i === n - 1 ? (
              <span
                key={d}
                suppressHydrationWarning // the browser's date style can differ from the server's
                className={cn(
                  "absolute whitespace-nowrap text-[10px] text-zinc-500",
                  i === n - 1 ? "-translate-x-full" : i === 0 ? "" : "-translate-x-1/2",
                  // Phones: every other label, so they don't collide.
                  i !== 0 && i !== n - 1 && (i / every) % 2 === 1 && "max-sm:hidden",
                  i !== n - 1 && i !== 0 && n - 1 - i < every * 1.5 && "max-sm:hidden",
                )}
                style={{ left: `${(x(i) / W) * 100}%`, top: -18, display: i !== n - 1 && n - 1 - i < every / 2 ? "none" : undefined }}
              >
                {fmtDay(d)}
              </span>
            ) : null,
          )}
        </div>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 min-w-36 rounded-lg border border-white/10 bg-zinc-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            top: 0,
            transform: `translateX(${hover > n / 2 ? "calc(-100% - 12px)" : "12px"})`,
          }}
        >
          <p className="mb-1 text-zinc-400">{fmtDay(dates[hover], true)}</p>
          {paths.map((p) => (
            <p key={p.key} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              <b className="tabular-nums text-white">{p.values[hover]}</b>
              <span className="text-zinc-400">{p.label}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Donut with a 2px surface gap between segments; hover a segment (or its legend row) to read it. */
export function Donut({ items, centerLabel }: { items: { key: string | number; label: string; color: string; value: number }[]; centerLabel: string }) {
  const [active, setActive] = useState<string | number | null>(null);
  const total = items.reduce((a, b) => a + b.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  const shown = items.filter((i) => i.value > 0);
  let acc = 0;
  const hit = active !== null ? items.find((i) => i.key === active) : null;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label={`${centerLabel}: ${items.map((i) => `${i.label} ${i.value}`).join(", ")}`}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="currentColor" strokeWidth="16" className="text-white/[0.05]" />
          {total > 0 &&
            shown.map((i, k) => {
              const len = (i.value / total) * C;
              const gap = shown.length > 1 ? Math.min(2, len / 2) : 0;
              const off = acc;
              acc += len;
              return (
                <motion.circle
                  key={i.key}
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke={i.color}
                  strokeWidth={active === i.key ? 20 : 16}
                  strokeDashoffset={-off}
                  initial={{ strokeDasharray: `0 ${C}` }}
                  animate={{ strokeDasharray: `${Math.max(0, len - gap)} ${C}` }}
                  transition={{ duration: 0.9, delay: 0.15 + k * 0.08, ease: "easeOut" }}
                  onPointerEnter={() => setActive(i.key)}
                  onPointerLeave={() => setActive(null)}
                  className="cursor-default transition-[stroke-width]"
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-semibold tabular-nums">{hit ? hit.value : total}</span>
          <span className="max-w-24 truncate text-[11px] text-zinc-400">{hit ? hit.label : centerLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {items.map((i) => (
          <li
            key={i.key}
            onPointerEnter={() => setActive(i.key)}
            onPointerLeave={() => setActive(null)}
            className={cn("flex items-center gap-2 rounded-md px-1.5 py-0.5 transition-colors", active === i.key && "bg-white/[0.05]")}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
            <span className="min-w-0 flex-1 truncate text-zinc-300">{i.label}</span>
            <span className="tabular-nums text-zinc-100">{i.value}</span>
            <span className="w-10 text-right text-xs tabular-nums text-zinc-500">{total ? Math.round((i.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bar that grows in; value text stays in text colours. */
export function BarRow({ label, value, max, color, suffix, delay = 0, icon }: { label: React.ReactNode; value: number; max: number; color: string; suffix?: React.ReactNode; delay?: number; icon?: React.ReactNode }) {
  return (
    <div className="group" title={typeof label === "string" ? `${label}: ${value}` : undefined}>
      <div className="mb-1 flex items-center gap-2 text-sm">
        {icon}
        <span className="min-w-0 flex-1 truncate text-zinc-300">{label}</span>
        <span className="tabular-nums text-zinc-100">{value}</span>
        {suffix}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${max ? (value / max) * 100 : 0}%` }}
          transition={{ type: "spring", stiffness: 90, damping: 18, delay }}
        />
      </div>
    </div>
  );
}

/** Progress ring for a project's share of done tasks. */
export function Ring({ value, color, size = 44 }: { value: number; color: string; size?: number }) {
  const R = 18;
  const C = 2 * Math.PI * R;
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="22" cy="22" r={R} fill="none" strokeWidth="4" stroke="currentColor" className="text-white/[0.07]" />
        <motion.circle
          cx="22"
          cy="22"
          r={R}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - value) }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-medium tabular-nums text-zinc-300">{Math.round(value * 100)}%</span>
    </span>
  );
}
