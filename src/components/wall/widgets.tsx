"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CalendarCheck, Crown, Minus, PartyPopper, Radio, Sparkles, Trophy } from "lucide-react";
import { DynamicProjectIcon } from "@/components/dynamic-project-icon";
import { HEAT, SERIES } from "@/lib/chart-colors";
import { color, gradient } from "@/lib/colors";
import { PRIORITY_META } from "@/lib/task-meta";
import type { WallNews, WallTask, Widget, WidgetData } from "@/lib/wallboards-shared";
import { accentColor, bouncy, Empty, Flip, Odometer, PagedList, useNow, useSize, WallAvatar } from "./bits";

type Data<K extends WidgetData["kind"]> = Extract<WidgetData, { kind: K }>;
type Box = { w: number; h: number };
type Props<K extends WidgetData["kind"]> = { data: Data<K>; widget: Widget; box: Box; still?: boolean };

/** Draws a widget's body to fill whatever space it's been given. */
export function WidgetBody({ widget, data, still }: { widget: Widget; data: WidgetData | undefined; still?: boolean }) {
  const [ref, box] = useSize<HTMLDivElement>();
  return (
    <div ref={ref} className="relative min-h-0 min-w-0 flex-1">
      {box.w > 0 && box.h > 0 && <Body widget={widget} data={data} box={box} still={still} />}
    </div>
  );
}

function Body({ widget, data, box, still }: { widget: Widget; data: WidgetData | undefined; box: Box; still?: boolean }) {
  const p = { widget, box, still };
  if (widget.type === "clock") return <Clock {...p} />;
  if (widget.type === "countdown") return <Countdown {...p} />;
  if (widget.type === "text") return <Message {...p} />;
  if (!data)
    return (
      <div className="absolute inset-0 overflow-hidden rounded-2xl bg-white/[0.04]">
        <span className="wall-loop absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent" style={{ animation: "wall-shine 1.8s linear infinite" }} />
      </div>
    );
  switch (data.kind) {
    case "stat": return <Stat {...p} data={data} />;
    case "goal": return <Goal {...p} data={data} />;
    case "trend": return <Trend {...p} data={data} />;
    case "breakdown": return widget.options.style === "bars" ? <Bars {...p} data={data} /> : <DonutSplit {...p} data={data} />;
    case "projects": return <Projects {...p} data={data} />;
    case "people": return <People {...p} data={data} />;
    case "tasks": return <Tasks {...p} data={data} />;
    case "news": return <News {...p} data={data} />;
    case "heatmap": return <Heat {...p} data={data} />;
    case "ticker": return <Ticker {...p} data={data} />;
  }
}

const line = (values: number[], w: number, h: number, max: number, pad = 4) =>
  values.map((v, i) => `${i ? "L" : "M"}${((i / Math.max(1, values.length - 1)) * (w - pad * 2) + pad).toFixed(1)},${(pad + (1 - v / max) * (h - pad * 2)).toFixed(1)}`).join("");

/* ---------- Numbers ---------- */

function Stat({ data, widget, box }: Props<"stat">) {
  const id = useId().replace(/:/g, "");
  const c = accentColor(widget.accent);
  const hasSpark = widget.options.spark && data.spark.length > 1 && box.h > 90;
  const digits = data.value === null ? 1 : String(data.value).length + (data.unit ? 1 : 0);
  const size = Math.min(box.h * (hasSpark ? 0.55 : 0.85), (box.w * 0.85) / Math.max(2, digits * 0.62), 260);
  const sh = box.h * 0.37;
  const max = Math.max(1, ...data.spark) * 1.1;
  const d = hasSpark ? line(data.spark, box.w, sh, max) : "";
  const lastY = hasSpark ? 4 + (1 - data.spark[data.spark.length - 1] / max) * (sh - 8) : 0;
  const good = data.delta === null || data.delta === 0 || data.goodUp === null ? null : data.delta > 0 === data.goodUp;
  return (
    <>
      {hasSpark && (
        <svg className="absolute inset-x-0 bottom-0 overflow-visible" width={box.w} height={sh} aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={c} stopOpacity={0.35} />
              <stop offset="100%" stopColor={c} stopOpacity={0} />
            </linearGradient>
          </defs>
          <motion.path fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1, d: `${d}L${box.w - 4},${sh}L4,${sh}Z` }} transition={{ duration: 1.2 }} />
          <motion.path fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1, d }} transition={{ duration: 1.5, ease: "easeInOut" }} />
          <circle className="wall-loop" cx={box.w - 4} cy={lastY} r={8} fill={c} style={{ transformOrigin: `${box.w - 4}px ${lastY}px`, animation: "wall-ping 2.4s ease-out infinite" }} />
          <circle cx={box.w - 4} cy={lastY} r={7} fill={c} />
        </svg>
      )}
      <div className="relative flex items-start gap-4 font-semibold tracking-tight text-zinc-50" style={{ fontSize: size, height: hasSpark ? undefined : box.h, alignItems: hasSpark ? "flex-start" : "center" }}>
        {data.value === null ? <span className="text-zinc-500">–</span> : <Odometer value={data.value} decimals={data.unit === "d" && data.value % 1 ? 1 : 0} />}
        {data.unit && data.value !== null && <span className="self-end text-zinc-400" style={{ fontSize: size * 0.45, lineHeight: 1.4 }}>{data.unit === "%" ? "%" : "days"}</span>}
        {data.tone === "bad" && (
          <motion.span className="self-center text-red-300" style={{ fontSize: size * 0.4 }} animate={{ scale: [1, 1.18, 1], rotate: [0, -8, 8, 0] }} transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.6 }}>
            <AlertTriangle size={size * 0.38} />
          </motion.span>
        )}
        {data.delta !== null && box.w > 220 && (
          <motion.span
            key={data.delta}
            initial={{ scale: 0, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.5 }}
            className="ml-auto flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1 text-xl font-medium tracking-normal text-zinc-200"
            title="Compared with the period before"
          >
            <span className={good === null ? "text-zinc-400" : good ? "text-emerald-400" : "text-red-300"}>
              {data.delta > 0 ? <ArrowUp size={20} /> : data.delta < 0 ? <ArrowDown size={20} /> : <Minus size={20} />}
            </span>
            {Math.abs(data.delta)}
          </motion.span>
        )}
      </div>
    </>
  );
}

/** A glass orb that fills with moving liquid as the goal gets closer. */
function Goal({ data, widget, box }: Props<"goal">) {
  const id = useId().replace(/:/g, "");
  const c = accentColor(widget.accent);
  const share = data.target ? data.value / data.target : 0;
  const met = share >= 1;
  const wide = box.w > box.h * 1.5;
  const S = Math.min(wide ? box.w * 0.55 : box.w, wide ? box.h : box.h * 0.8);
  const R = 44;
  const C = 2 * Math.PI * R;
  const level = 100 - Math.min(1, share) * 84 - 8;
  return (
    <div className={`absolute inset-0 flex items-center justify-center ${wide ? "gap-8" : "flex-col gap-3"}`}>
      <motion.div className="relative shrink-0" style={{ width: S, height: S }} animate={met ? { scale: [1, 1.05, 1] } : { scale: 1 }} transition={{ duration: 1.6, repeat: met ? Infinity : 0 }}>
        <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={`${data.value} of ${data.target}`}>
          <defs>
            <clipPath id={`${id}c`}><circle cx="50" cy="50" r="38" /></clipPath>
          </defs>
          <circle cx="50" cy="50" r="38" className="fill-white/[0.05]" />
          <g clipPath={`url(#${id}c)`}>
            <motion.g initial={{ y: 100 }} animate={{ y: level }} transition={{ type: "spring", stiffness: 26, damping: 9 }}>
              {[0.35, 0.6].map((o, i) => (
                <path
                  key={o}
                  className="wall-loop"
                  d="M0 6 Q 12.5 0 25 6 T 50 6 T 75 6 T 100 6 T 125 6 T 150 6 T 175 6 T 200 6 V 120 H 0 Z"
                  fill={c}
                  opacity={o}
                  style={{ animation: `wall-slide-half ${7 - i * 2.5}s linear infinite ${i ? "reverse" : ""}`, transformBox: "fill-box" }}
                />
              ))}
            </motion.g>
          </g>
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="5" className="stroke-white/[0.08]" />
          <motion.circle cx="50" cy="50" r={R} fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" transform="rotate(-90 50 50)" strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - Math.min(1, share)) }} transition={{ type: "spring", stiffness: 30, damping: 12, delay: 0.2 }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center font-semibold text-zinc-50" style={{ fontSize: S * 0.25, textShadow: "0 2px 14px color-mix(in oklab, var(--color-zinc-950) 70%, transparent)" }}>
          <Odometer value={data.value} />
          <span className="text-zinc-200" style={{ fontSize: S * 0.085 }}>of {data.target}</span>
        </div>
        {met && [0, 1, 2, 3, 4].map((i) => (
          <Sparkles key={i} className="wall-loop absolute text-zinc-50" size={S * 0.1} style={{ left: `${[2, 84, 10, 78, 46][i]}%`, top: `${[14, 8, 78, 80, -4][i]}%`, animation: `wall-twinkle ${1.4 + i * 0.3}s ease-in-out ${i * 0.25}s infinite` }} />
        ))}
      </motion.div>
      {(wide || box.h - S > 34) && (
        <motion.p key={String(met)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center text-2xl font-medium text-zinc-300">
          {met ? "Goal reached!" : `${data.target - data.value} to go`}
        </motion.p>
      )}
    </div>
  );
}

/* ---------- Charts ---------- */

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 6, 8, 10].map((m) => m * p).find((m) => m >= v)!;
}
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

function Trend({ data, box }: Props<"trend">) {
  const id = useId().replace(/:/g, "");
  const legend = 44;
  const pad = { l: 46, r: 16, t: 12, b: 38 };
  const w = box.w;
  const h = Math.max(60, box.h - legend);
  const max = niceMax(Math.max(...data.created, ...data.completed));
  const n = data.dates.length;
  const x = (i: number) => pad.l + (i / Math.max(1, n - 1)) * (w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const path = (v: number[]) => v.map((a, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(a).toFixed(1)}`).join("");
  const series = [
    { key: "created", label: "Created", color: SERIES.created, values: data.created },
    { key: "completed", label: "Completed", color: SERIES.completed, values: data.completed },
  ];
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 150))));
  return (
    <>
      <div className="flex items-center gap-7 text-xl text-zinc-300" style={{ height: legend }}>
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-2.5">
            <span className="h-1 w-7 rounded-full" style={{ background: s.color }} />
            {s.label}
            <b className="text-zinc-50"><Odometer value={s.values.reduce((a, b) => a + b, 0)} /></b>
          </span>
        ))}
      </div>
      <div className="relative" style={{ height: h }}>
        <svg width={w} height={h} className="absolute inset-0 overflow-visible" role="img" aria-label="Tasks created and completed per day">
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`${id}${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.24} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <motion.line x1={pad.l} y1={y(t)} y2={y(t)} className="stroke-white/[0.09]" initial={{ x2: pad.l }} animate={{ x2: w - pad.r }} transition={{ duration: 0.9 }} />
              <text x={pad.l - 14} y={y(t) + 6} textAnchor="end" className="fill-zinc-400 text-lg tabular-nums">{t}</text>
            </g>
          ))}
          {data.dates.map((d, i) =>
            i === n - 1 || (i % every === 0 && n - 1 - i >= every * 0.7) ? (
              <text key={d} x={x(i)} y={h - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="fill-zinc-400 text-lg">{fmtDay(d)}</text>
            ) : null,
          )}
          {series.map((s, k) => {
            const d = path(s.values);
            const end = { x: x(n - 1), y: y(s.values[n - 1]) };
            return (
              <g key={s.key}>
                <motion.path fill={`url(#${id}${s.key})`} initial={{ opacity: 0 }} animate={{ opacity: 1, d: `${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z` }} transition={{ duration: 1, delay: 0.6 }} />
                <motion.path fill="none" stroke={s.color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1, d }} transition={{ duration: 1.6, delay: k * 0.25, ease: "easeInOut" }} />
                <circle className="wall-loop" r={7} fill="var(--color-white)" style={{ offsetPath: `path("${d}")`, offsetRotate: "0deg", animation: `wall-comet 6s ease-in-out ${2 + k * 3}s infinite backwards` }} />
                <circle className="wall-loop" cx={end.x} cy={end.y} r={9} fill={s.color} style={{ transformOrigin: `${end.x}px ${end.y}px`, animation: `wall-ping 2.4s ease-out ${k * 0.6}s infinite` }} />
                <motion.circle initial={{ cy: end.y }} animate={{ cy: end.y }} cx={end.x} r={8} fill={s.color} className="stroke-zinc-950" strokeWidth={2} />
              </g>
            );
          })}
        </svg>
      </div>
    </>
  );
}

function DonutSplit({ data, box }: Props<"breakdown">) {
  const items = data.items;
  const total = items.reduce((a, b) => a + b.value, 0);
  const wide = box.w > box.h * 1.25;
  const rowH = 38;
  const listH = items.length * rowH;
  const S = wide ? Math.min(box.h, box.w * 0.5) : Math.min(box.w, box.h - listH - 16);
  const showList = wide || S > 90;
  const D = showList ? S : Math.min(box.w, box.h);
  const R = 40;
  const C = 2 * Math.PI * R;
  const shown = items.filter((i) => i.value > 0);
  const arcs = shown.map((i, k) => ({ ...i, len: (i.value / total) * C, off: shown.slice(0, k).reduce((a, b) => a + (b.value / total) * C, 0) }));
  return (
    <div className={`absolute inset-0 flex items-center justify-center ${wide ? "gap-8" : "flex-col gap-4"}`}>
      <div className="relative shrink-0" style={{ width: D, height: D }}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={items.map((i) => `${i.label} ${i.value}`).join(", ")}>
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="11" className="stroke-white/[0.06]" />
          {arcs.map((a, k) => (
            <motion.circle
              key={a.key} cx="50" cy="50" r={R} fill="none" stroke={a.color} strokeWidth="11"
              initial={{ strokeDasharray: `0 ${C}`, strokeDashoffset: 0 }}
              animate={{ strokeDasharray: `${Math.max(0.5, a.len - (arcs.length > 1 ? 1 : 0))} ${C}`, strokeDashoffset: -a.off }}
              transition={{ type: "spring", stiffness: 45, damping: 14, delay: k * 0.1 }}
            />
          ))}
        </svg>
        <span className="wall-loop absolute inset-[-3%] rounded-full" style={{ background: "conic-gradient(transparent 0 82%, color-mix(in oklab, var(--color-white) 55%, transparent))", maskImage: "radial-gradient(closest-side, transparent 96.5%, black 97.5%)", animation: "wall-spin 9s linear infinite" }} aria-hidden />
        <div className="absolute inset-0 flex flex-col items-center justify-center font-semibold text-zinc-50" style={{ fontSize: D * 0.22 }}>
          <Odometer value={total} />
          <span className="font-normal text-zinc-400" style={{ fontSize: Math.max(14, D * 0.075) }}>tasks</span>
        </div>
      </div>
      {showList && (
        <ul className={wide ? "min-w-0 flex-1" : "w-full"}>
          {items.map((i, k) => (
            <motion.li key={i.key} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ ...bouncy, delay: 0.25 + k * 0.07 }} className="flex items-center gap-3 text-xl" style={{ height: rowH }}>
              <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: i.color }} />
              <span className="min-w-0 flex-1 truncate text-zinc-300">{i.label}</span>
              <b className="text-zinc-50"><Odometer value={i.value} /></b>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Bars({ data, box }: Props<"breakdown">) {
  const max = Math.max(1, ...data.items.map((i) => i.value));
  const rowH = Math.min(96, box.h / data.items.length);
  const bar = Math.max(6, Math.min(16, rowH * 0.2));
  return (
    <div className="absolute inset-0 flex flex-col justify-center">
      {data.items.map((i, k) => (
        <div key={i.key} className="flex flex-col justify-center gap-2" style={{ height: rowH }}>
          <div className="flex justify-between leading-none" style={{ fontSize: Math.min(24, rowH * 0.34) }}>
            <span className="truncate text-zinc-300">{i.label}</span>
            <b className="text-zinc-50"><Odometer value={i.value} /></b>
          </div>
          <Bar share={i.value / max} color={i.color} height={bar} delay={k * 0.09} />
        </div>
      ))}
    </div>
  );
}

function Bar({ share, color: c, height, delay = 0 }: { share: number; color: string; height: number; delay?: number }) {
  return (
    <div className="overflow-hidden rounded-full bg-white/[0.06]" style={{ height }}>
      <motion.div className="relative h-full overflow-hidden rounded-full" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${share * 100}%` }} transition={{ type: "spring", stiffness: 60, damping: 14, delay }}>
        <span className="wall-loop absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#fff]/45 to-transparent" style={{ animation: `wall-shine 4.5s ease-in-out ${delay * 3}s infinite` }} />
      </motion.div>
    </div>
  );
}

function Heat({ data, box }: Props<"heatmap">) {
  const weeks: Data<"heatmap">["days"][] = [];
  for (let i = 0; i < data.days.length; i += 7) weeks.push(data.days.slice(i, i + 7));
  const top = 28;
  const foot = box.h > 190 ? 40 : 0;
  const cell = Math.min((box.w + 4) / weeks.length, (box.h - top - foot + 4) / 7);
  const gap = Math.max(2, Math.min(5, cell * 0.14));
  const level = (n: number) => (n === 0 || !data.max ? 0 : Math.max(1, Math.ceil((n / data.max) * 4)));
  const month = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
  const width = cell * weeks.length;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center">
      <div className="relative" style={{ width, height: top + cell * 7 }} role="img" aria-label={`${data.total} tasks completed`}>
        {weeks.map((w, i) => (
          <span key={w[0].date}>
            {(i === 0 || month(w[0].date) !== month(weeks[i - 1][0].date)) && (i === 0 ? month(w[0].date) === month(weeks[Math.min(2, weeks.length - 1)][0].date) : true) && i < weeks.length - 1 && (
              <span className="absolute top-0 text-base leading-none text-zinc-400" style={{ left: i * cell }}>{month(w[0].date)}</span>
            )}
            {w.map((d, j) => {
              const lv = level(d.count);
              return (
                <span key={d.date} className="absolute rounded-[18%]" title={`${d.count} on ${fmtDay(d.date)}`} style={{ left: i * cell, top: top + j * cell, width: cell - gap, height: cell - gap, background: HEAT[lv], animation: `wall-pop 0.5s cubic-bezier(.2,1.6,.4,1) ${(i * 0.022 + j * 0.03).toFixed(2)}s backwards` }}>
                  {lv >= 3 && <span className="wall-loop absolute inset-0 rounded-[18%] bg-white" style={{ animation: `wall-glow ${2.4 + ((i * 7 + j) % 5) * 0.6}s ease-in-out infinite`, mixBlendMode: "overlay" }} />}
                </span>
              );
            })}
          </span>
        ))}
      </div>
      {foot > 0 && <p className="pt-3 text-xl text-zinc-400" style={{ height: foot }}><b className="text-zinc-50"><Odometer value={data.total} /></b> finished</p>}
    </div>
  );
}

/* ---------- Projects and people ---------- */

function Projects({ data, box, still }: Props<"projects">) {
  if (!data.items.length) return <Empty icon={<Sparkles size={44} />}>No projects to show</Empty>;
  // Fill the space: the column count that gives the largest tiles.
  const n = data.items.length;
  let best = { cols: 1, size: 0, w: 0, h: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const w = box.w / cols;
    const h = box.h / Math.ceil(n / cols);
    const size = Math.min(h * 0.76, w * 0.32, 150);
    if (size > best.size) best = { cols, size, w, h };
  }
  const { size: S } = best;
  // The text column fits about eleven letters before it has to cut a name short.
  const font = Math.max(14, Math.min(28, (best.w - S * 1.16 - 12) / 6));
  return (
    <>
      {data.items.map((p, i) => {
        const share = p.total ? p.done / p.total : 0;
        const C = 2 * Math.PI * 42;
        return (
          <motion.div
            key={p.id}
            className="absolute left-0 top-0 flex items-center"
            style={{ width: best.w, height: best.h, gap: S * 0.16, paddingRight: 12 }}
            initial={{ opacity: 0, scale: 0.6, x: (i % best.cols) * best.w, y: Math.floor(i / best.cols) * best.h }}
            animate={{ opacity: 1, scale: 1, x: (i % best.cols) * best.w, y: Math.floor(i / best.cols) * best.h }}
            transition={{ ...bouncy, delay: i * 0.06 }}
          >
            <span className="relative shrink-0" style={{ width: S, height: S }}>
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
                <circle cx="50" cy="50" r="42" fill="none" strokeWidth="8" className="stroke-white/[0.08]" />
                <motion.circle cx="50" cy="50" r="42" fill="none" strokeWidth="8" strokeLinecap="round" stroke={color(p.color).hex} strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - share) }} transition={{ type: "spring", stiffness: 35, damping: 13, delay: 0.2 + i * 0.08 }} />
              </svg>
              <span className={`absolute inset-[22%] flex items-center justify-center rounded-full text-on-accent ${still ? "" : "wall-loop"}`} style={{ background: gradient(p.color), animation: `wall-breathe ${3 + (i % 3) * 0.7}s ease-in-out infinite` }}>
                <DynamicProjectIcon name={p.icon} size={S * 0.27} />
              </span>
            </span>
            <span className="min-w-0" style={{ fontSize: font }}>
              <span className="block truncate font-medium text-zinc-100">{p.name}</span>
              <span className="block truncate text-zinc-400" style={{ fontSize: font * 0.8 }}>
                <b className="text-zinc-200"><Odometer value={share * 100} />%</b> · {p.open} open
              </span>
              {p.overdue > 0 && S > 60 && (
                <span className="flex items-center gap-1.5 whitespace-nowrap text-red-300" style={{ fontSize: font * 0.8 }}><AlertTriangle size={font * 0.75} />{p.overdue} overdue</span>
              )}
            </span>
          </motion.div>
        );
      })}
    </>
  );
}

/** Leaderboard and workload. Rows slide past each other as the order changes. */
function People({ data, widget, box }: Props<"people">) {
  const leaders = widget.type === "leaders";
  if (!data.items.length) return <Empty icon={leaders ? <Trophy size={44} /> : <CalendarCheck size={44} />}>{leaders ? "First one to finish a task takes the lead" : "Nobody has open tasks"}</Empty>;
  const rowH = Math.max(52, Math.min(108, box.h / data.items.length));
  const rows = data.items.slice(0, Math.max(1, Math.floor(box.h / rowH)));
  const max = Math.max(1, ...rows.map((r) => r.value));
  const c = accentColor(widget.accent);
  const av = Math.min(60, rowH * 0.68);
  return (
    <AnimatePresence>
      {rows.map((r, i) => (
        <motion.div
          key={r.who.key}
          className="absolute inset-x-0 top-0 flex items-center gap-4"
          style={{ height: rowH }}
          initial={{ opacity: 0, x: -60, y: i * rowH }}
          animate={{ opacity: 1, x: 0, y: i * rowH }}
          exit={{ opacity: 0, x: 60 }}
          transition={{ type: "spring", stiffness: 130, damping: 18, delay: i * 0.05 }}
        >
          <span className="relative shrink-0" style={{ height: av }}>
            <WallAvatar who={r.who} size={av} />
            {leaders && i === 0 && (
              <Crown size={av * 0.55} className="wall-loop absolute -top-[38%] left-[22%] fill-amber-300 text-amber-400" style={{ animation: "wall-bob 2.6s ease-in-out infinite" }} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="mb-1.5 flex items-baseline justify-between gap-3 leading-tight" style={{ fontSize: Math.min(26, rowH * 0.32) }}>
              <span className="truncate font-medium text-zinc-100">{r.who.name}</span>
              <span className="flex shrink-0 items-baseline gap-3 text-zinc-50">
                {!leaders && r.overdue > 0 && <span className="text-[0.78em] text-red-300">{r.overdue} overdue</span>}
                <b><Odometer value={r.value} /></b>
              </span>
            </span>
            <Bar share={r.value / max} color={c} height={Math.max(6, Math.min(12, rowH * 0.12))} delay={0.1 + i * 0.08} />
          </span>
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

/* ---------- Lists ---------- */

/** Stretch rows a little so a whole number of them fills the space. */
const fill = (height: number, row: number) => height / Math.max(1, Math.floor(height / row));

function due(t: WallTask): { text: string; className: string } | null {
  if (t.dueIn === null) return null;
  if (t.dueIn < 0) return { text: `${-t.dueIn}d overdue`, className: "bg-red-500/15 text-red-300" };
  if (t.dueIn === 0) return { text: "Today", className: "bg-amber-400/15 text-zinc-100" };
  if (t.dueIn === 1) return { text: "Tomorrow", className: "bg-white/[0.07] text-zinc-200" };
  return { text: t.dueIn < 7 ? new Date(`${t.due}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" }) : fmtDay(t.due!), className: "bg-white/[0.07] text-zinc-300" };
}

function Tasks({ data, widget, box, still }: Props<"tasks">) {
  const finished = widget.options.show === "done";
  const bad = widget.options.show === "overdue" || widget.options.show === "today" || widget.options.show === "urgent";
  if (!data.items.length) return <Empty icon={bad ? <PartyPopper size={48} /> : <CalendarCheck size={48} />}>{bad ? "All clear!" : "Nothing here yet"}</Empty>;
  const rowH = Math.min(100, fill(box.h, 84));
  return (
    <PagedList
      items={data.items} rowHeight={rowH} height={box.h} still={still} id={(t) => t.id}
      render={(t) => {
        const d = finished ? null : due(t);
        const p = PRIORITY_META[t.priority];
        const urgent = t.priority === "urgent" && !finished;
        return (
          <div className="flex items-center gap-4 rounded-2xl bg-white/[0.04] pr-4" style={{ height: rowH - 10 }}>
            <span className="relative h-full w-1.5 shrink-0 overflow-hidden rounded-l-2xl" style={{ background: finished ? color(t.statusColor).hex : p.color }} title={p.label}>
              {urgent && <span className="wall-loop absolute inset-0 bg-[#fff]" style={{ animation: "wall-glow 1.2s ease-in-out infinite" }} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[23px] font-medium leading-snug text-zinc-100">{t.title}</span>
              <span className="flex items-center gap-2 text-lg leading-snug text-zinc-400">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color(t.color).hex }} />
                <span className="truncate">{t.project}{!finished && (t.priority === "urgent" || t.priority === "high") ? ` · ${p.label}` : ""}</span>
              </span>
            </span>
            {box.w > 380 && t.people.length > 0 && (
              <span className="flex shrink-0 -space-x-3">
                {t.people.slice(0, box.w > 520 ? 4 : 2).map((w) => <WallAvatar key={w.key} who={w} size={42} />)}
              </span>
            )}
            {d && <span className={`shrink-0 rounded-full px-3.5 py-1 text-lg font-medium ${d.className}`}>{d.text}</span>}
          </div>
        );
      }}
    />
  );
}

function ago(iso: string, now: number) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function News({ data, box }: Props<"news">) {
  const now = useNow(30_000);
  if (!data.items.length) return <Empty icon={<Radio size={44} />}>Waiting for something to happen</Empty>;
  const rowH = Math.min(108, fill(box.h, 86));
  const rows = data.items.slice(0, Math.max(1, Math.floor(box.h / rowH)));
  return (
    <AnimatePresence initial>
      {rows.map((n: WallNews, i) => (
        <motion.div
          key={n.id}
          className="absolute inset-x-0 top-0 flex items-center gap-4"
          style={{ height: rowH }}
          initial={{ opacity: 0, x: -80, scale: 0.85, y: i * rowH }}
          animate={{ opacity: 1, x: 0, scale: 1, y: i * rowH }}
          exit={{ opacity: 0, x: 60 }}
          transition={{ type: "spring", stiffness: 170, damping: 20, delay: Math.min(i, 8) * 0.05 }}
        >
          <motion.span className="absolute inset-y-1 -inset-x-2 -z-10 rounded-2xl bg-violet-500/30" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 3.5, delay: 0.4 }} />
          <WallAvatar who={n.who ?? { key: "none", name: "Someone", photo: null }} size={50} />
          <span className="min-w-0 flex-1 leading-snug">
            <span className="line-clamp-2 text-[21px] text-zinc-400">
              <b className="font-medium text-zinc-100">{n.who?.name ?? "Someone"}</b> {n.verb}
              {n.strong && <b className="font-medium text-zinc-100"> {n.strong}</b>} <span className="text-zinc-100">“{n.title}”</span>
              {n.done && <PartyPopper size={20} className="ml-2 inline text-amber-300" />}
            </span>
            <span className="flex items-center gap-2 text-base text-zinc-400">
              <span className="h-2 w-2 rounded-full" style={{ background: color(n.color).hex }} />
              <span className="truncate">{n.project} · {ago(n.at, now)}</span>
            </span>
          </span>
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

function Ticker({ data, widget, box }: Props<"ticker">) {
  const strip = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!data.items.length) return <div className="absolute inset-0 flex items-center justify-center text-2xl text-zinc-500">Nothing to report yet</div>;
  const speed = { slow: 60, normal: 110, fast: 190 }[String(widget.options.speed)] ?? 110;
  const font = Math.min(44, Math.max(20, box.h * 0.42));
  // Enough copies to cover the strip, then the same again so sliding by half loops.
  const copies = width ? Math.max(1, Math.ceil(box.w / width)) : 1;
  const run = (k: number) => (
    <div key={k} ref={k === 0 ? strip : undefined} className="flex shrink-0 items-center" aria-hidden={k > 0}>
      {data.items.map((t) => (
        <span key={t.id} className="flex items-center whitespace-nowrap text-zinc-100" style={{ fontSize: font }}>
          <span className="wall-loop mx-8 inline-block h-3.5 w-3.5 rotate-45 rounded-[3px]" style={{ background: accentColor(t.color), animation: "wall-glow 2.4s ease-in-out infinite" }} />
          {t.text}
        </span>
      ))}
    </div>
  );
  return (
    <div className="absolute inset-0 flex items-center overflow-hidden" style={{ maskImage: "linear-gradient(90deg, transparent, black 5%, black 95%, transparent)" }}>
      <div className="wall-loop flex w-max" style={{ animation: width ? `wall-slide-half ${Math.round((width * copies) / speed)}s linear infinite` : undefined }}>
        {Array.from({ length: copies * 2 }, (_, k) => run(k))}
      </div>
    </div>
  );
}

/* ---------- Time and words ---------- */

function zoned(now: number, zone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: zone || undefined, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { h: Number(parts.hour), m: Number(parts.minute), s: Number(parts.second) };
}
const two = (n: number) => String(n).padStart(2, "0");

function Clock({ widget, box, still }: { widget: Widget; box: Box; still?: boolean }) {
  const o = widget.options;
  const now = useNow(still ? 60_000 : 1000);
  const zone = String(o.zone);
  const { h, m, s } = zoned(now, zone);
  const date = o.date && box.h > 100 ? new Date(now).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: zone || undefined }) : null;
  const c = accentColor(widget.accent);
  const area = box.h - (date ? 48 : 0);
  if (o.style === "analog") {
    const S = Math.min(box.w, area);
    // Counted from midnight so the hands only ever move forwards.
    const hand = (deg: number, len: number, width: number, stroke: string, smooth = true) => (
      <motion.line x1="50" y1="50" x2="50" y2={50 - len} stroke={stroke} strokeWidth={width} strokeLinecap="round" style={{ originX: "50px", originY: "50px", transformBox: "view-box" }} initial={{ rotate: 0 }} animate={{ rotate: deg }} transition={smooth ? { type: "spring", stiffness: 60, damping: 12 } : { type: "spring", stiffness: 420, damping: 14 }} />
    );
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        <svg viewBox="0 0 100 100" style={{ width: S, height: S }} role="img" aria-label={`${two(h)}:${two(m)}`}>
          <circle cx="50" cy="50" r="47" className="fill-white/[0.04] stroke-white/15" strokeWidth="1.5" />
          {Array.from({ length: 12 }, (_, i) => (
            <motion.line key={i} x1="50" x2="50" y1="7" y2={i % 3 ? 11 : 14} className="stroke-zinc-300" strokeWidth={i % 3 ? 1.2 : 2.2} strokeLinecap="round" transform={`rotate(${i * 30} 50 50)`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }} />
          ))}
          {hand(h * 30 + m / 2, 24, 4, "var(--color-zinc-100)")}
          {hand(h * 360 + m * 6, 34, 2.8, "var(--color-zinc-100)")}
          {o.seconds && !still && hand((h * 60 + m) * 360 + s * 6, 38, 1.2, c, false)}
          <circle cx="50" cy="50" r="3" fill={c} />
        </svg>
        {date && <span className="text-2xl text-zinc-300">{date}</span>}
      </div>
    );
  }
  const seconds = o.seconds && !still;
  const hh = o.hour12 ? String(h % 12 || 12) : two(h);
  const units = hh.length + 2 + (seconds ? 2 : 0);
  const suffix = o.hour12 ? 0.9 : 0;
  const size = Math.min(area / 1.25, box.w / (units * 0.82 + (seconds ? 2 : 1) * 0.36 + suffix));
  const colon = (k: string) => <motion.span key={k} className="flex justify-center font-semibold leading-none text-zinc-400" style={{ fontSize: size, width: "0.36em" }} animate={{ opacity: [1, 0.25, 1] }} transition={{ duration: 2, repeat: Infinity }}>:</motion.span>;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
      <div className="flex items-center" role="img" aria-label={`${two(h)}:${two(m)}`}>
        <span className="flex" style={{ gap: size * 0.05 }}>{[...hh].map((x, i) => <Flip key={`h${hh.length - i}`} c={x} size={size} />)}</span>
        {colon("c1")}
        <span className="flex" style={{ gap: size * 0.05 }}>{[...two(m)].map((x, i) => <Flip key={`m${i}`} c={x} size={size} />)}</span>
        {seconds && colon("c2")}
        {seconds && <span className="flex" style={{ gap: size * 0.05 }}>{[...two(s)].map((x, i) => <Flip key={`s${i}`} c={x} size={size} />)}</span>}
        {o.hour12 && <span className="self-end pl-3 text-zinc-400" style={{ fontSize: size * 0.32 }}>{h < 12 ? "am" : "pm"}</span>}
      </div>
      {date && <motion.span key={date} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="shrink-0 whitespace-nowrap text-2xl leading-[1.6] text-zinc-300">{date}</motion.span>}
    </div>
  );
}

function Countdown({ widget, box, still }: { widget: Widget; box: Box; still?: boolean }) {
  const now = useNow(still ? 60_000 : 1000);
  const { date, time, done } = widget.options;
  if (!date) return <Empty icon={<Sparkles size={40} />}>Pick a date in this widget&apos;s settings</Empty>;
  const left = Math.max(0, Math.floor((new Date(`${date}T${time}:00`).getTime() - now) / 1000));
  if (left === 0)
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <motion.p className="text-shimmer text-center font-semibold" style={{ fontSize: Math.min(box.h * 0.5, (box.w / Math.max(4, String(done).length)) * 1.7) }} animate={{ scale: [1, 1.08, 1], rotate: [0, -1.5, 1.5, 0] }} transition={{ duration: 2, repeat: Infinity }}>{String(done)}</motion.p>
      </div>
    );
  const parts: [string, string][] = [[String(Math.floor(left / 86400)), "days"], [two(Math.floor(left / 3600) % 24), "hours"], [two(Math.floor(left / 60) % 60), "minutes"]];
  if (!still) parts.push([two(left % 60), "seconds"]);
  const chars = parts.reduce((a, [v]) => a + v.length, 0);
  const size = Math.min(box.h * 0.55, box.w / (chars * 0.82 + (parts.length - 1) * 0.4));
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ gap: size * 0.4 }}>
      {parts.map(([v, label], k) => (
        <motion.span key={label} className="flex flex-col items-center gap-2" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...bouncy, delay: k * 0.1 }}>
          <span className="flex" style={{ gap: size * 0.05 }}>{[...v].map((x, i) => <Flip key={v.length - i} c={x} size={size} />)}</span>
          <span className="text-zinc-400" style={{ fontSize: Math.max(14, size * 0.2) }}>{label}</span>
        </motion.span>
      ))}
    </div>
  );
}

function Message({ widget, box, still }: { widget: Widget; box: Box; still?: boolean }) {
  const { body, size, align, effect } = widget.options;
  const text = String(body);
  const base = { s: 26, m: 40, l: 64, xl: 110 }[String(size)] ?? 64;
  // Shrink long messages until they fit: a rough count of letters per line and lines per box.
  const fits = (f: number) => text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * f * 0.56) / box.w)), 0) * f * 1.2 <= box.h && Math.max(...text.split(/\s+/).map((x) => x.length)) * f * 0.62 <= box.w;
  let font = base;
  while (font > 14 && !fits(font)) font -= 2;
  return (
    <div className="absolute inset-0 flex items-center" style={{ justifyContent: align === "left" ? "flex-start" : "center", textAlign: align === "left" ? "left" : "center" }}>
      <div className={`whitespace-pre-wrap break-words font-semibold leading-[1.2] ${effect === "shimmer" ? "text-shimmer" : ""} ${effect === "pulse" ? "wall-loop" : ""}`} style={{ fontSize: font, color: effect === "shimmer" ? undefined : widget.accent === "theme" ? "var(--color-zinc-50)" : accentColor(widget.accent), animation: effect === "pulse" ? "wall-breathe 2.6s ease-in-out infinite" : undefined }}>
        {effect === "wave" ? <Wave text={text} /> : effect === "type" && !still ? <Typewriter key={text} text={text} /> : text}
      </div>
    </div>
  );
}

function Wave({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  return words.map((word, i) => {
    if (/^\s*$/.test(word)) return word;
    const before = words.slice(0, i).join("").length;
    return (
      <span key={i} className="inline-block whitespace-nowrap">
        {[...word].map((c, k) => (
          <span key={k} className="wall-loop inline-block" style={{ animation: `wall-letter 3s ease-in-out ${((before + k) * 0.06).toFixed(2)}s infinite` }}>{c}</span>
        ))}
      </span>
    );
  });
}

function Typewriter({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    // Type it out, hold for a while, then start again.
    const t = setTimeout(() => setN(n >= text.length ? 0 : n + 1), n >= text.length ? 9000 : 70);
    return () => clearTimeout(t);
  }, [n, text]);
  return (
    <>
      {text.slice(0, n)}
      <span className="wall-loop" style={{ animation: "wall-caret 1s linear infinite" }}>|</span>
      <span className="invisible">{text.slice(n)}</span>
    </>
  );
}
