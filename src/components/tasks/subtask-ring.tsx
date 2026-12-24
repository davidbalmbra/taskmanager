"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/components/ui";

const SPARKS = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2);

/** A one-off burst of sparks from the middle of its (relative) parent. */
export function Sparks({ distance = 18 }: { distance?: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
      {SPARKS.map((a, i) => (
        <motion.span
          key={i}
          className={cn("absolute -ml-0.5 -mt-0.5 h-1 w-1 rounded-full", ["bg-violet-400", "bg-fuchsia-400", "bg-emerald-400"][i % 3])}
          initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
          animate={{ x: Math.cos(a) * distance, y: Math.sin(a) * distance, scale: 0, opacity: 0 }}
          transition={{ duration: 0.65, delay: (i % 3) * 0.03, ease: "easeOut" }}
        />
      ))}
    </span>
  );
}

/** True once `on` has gone from false to true on screen, so things that load already finished don't celebrate. */
export function useJustTurnedOn(on: boolean) {
  const [state, setState] = useState({ on, fired: false });
  if (state.on !== on) setState({ on, fired: on });
  return state.fired && on;
}

/** Progress through a task's subtasks: the ring fills with a spring and turns into a tick at the end. */
export function SubtaskRing({ done, total, size = 18, label = true }: { done: number; total: number; size?: number; label?: boolean }) {
  const gradientId = useId();
  const complete = total > 0 && done >= total;
  const celebrate = useJustTurnedOn(complete);
  // Counts changes, so each one sends a ripple out from the ring (but not the first render).
  const [seen, setSeen] = useState({ done, changes: 0 });
  if (seen.done !== done) setSeen({ done, changes: seen.changes + 1 });
  const stroke = Math.max(2.5, size * 0.14);
  const c = size / 2;
  const r = c - stroke / 2;
  const text = `${done} of ${total} subtasks done`;
  return (
    <span role="img" aria-label={text} title={text} className={cn("inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums transition-colors duration-500", complete ? "text-emerald-300" : "text-zinc-400")}>
      <motion.span
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
        animate={{ scale: complete ? [1, 1.35, 1] : 1, rotate: complete ? [0, 12, 0] : 0 }}
        transition={{ duration: 0.5 }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={complete ? "var(--color-emerald-400)" : "var(--color-violet-500)"} />
              <stop offset="100%" stopColor={complete ? "var(--color-emerald-300)" : "var(--color-fuchsia-500)"} />
            </linearGradient>
          </defs>
          <circle cx={c} cy={c} r={r} fill="none" strokeWidth={stroke} className="stroke-white/10" />
          <motion.circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: total ? done / total : 0, opacity: done ? 1 : 0 }}
            transition={{ pathLength: { type: "spring", stiffness: 110, damping: 16 }, opacity: { duration: 0.2 } }}
          />
        </svg>
        <AnimatePresence initial={false}>
          {complete && (
            <motion.span key="tick" className="absolute" initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 15, delay: 0.15 }}>
              <Check size={size * 0.5} strokeWidth={4} />
            </motion.span>
          )}
        </AnimatePresence>
        {seen.changes > 0 && (
          <motion.span
            key={seen.changes}
            aria-hidden
            className={cn("pointer-events-none absolute inset-0 rounded-full border", complete ? "border-emerald-400" : "border-violet-400")}
            initial={{ scale: 1, opacity: 0.8 }}
            animate={{ scale: 2, opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        )}
        {celebrate && <Sparks distance={size * 1.2} />}
      </motion.span>
      {label && (
        <span className="inline-flex">
          <span className="relative inline-flex overflow-hidden">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span key={done} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.25 }}>{done}</motion.span>
            </AnimatePresence>
          </span>
          /{total}
        </span>
      )}
    </span>
  );
}
