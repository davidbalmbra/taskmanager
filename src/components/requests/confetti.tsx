"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";

const COLORS = ["var(--color-violet-400)", "var(--color-fuchsia-400)", "var(--tm-aurora-3)", "#34d399", "#fbbf24"];

/** A burst of theme-coloured paper from the top of the screen. Change `burst` to fire again; 0 is quiet. */
export function Confetti({ burst }: { burst: number }) {
  const still = useReducedMotion();
  if (still) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      <AnimatePresence>{burst > 0 && <Burst key={burst} seed={burst} />}</AnimatePresence>
    </div>
  );
}

function Burst({ seed }: { seed: number }) {
  const bits = useMemo(() => {
    // Repeatable scatter, so rendering twice gives the same confetti.
    const rnd = (i: number, k: number) => {
      const v = Math.sin(seed * 78.233 + i * 12.9898 + k * 37.719) * 43758.5453;
      return v - Math.floor(v);
    };
    return Array.from({ length: 70 }, (_, i) => ({
      i,
      side: i % 2 ? 1 : -1,
      x: 6 + rnd(i, 1) * 44,
      up: 30 + rnd(i, 2) * 45,
      spin: (rnd(i, 3) - 0.5) * 1400,
      size: 6 + rnd(i, 4) * 7,
      round: rnd(i, 5) > 0.7,
      delay: rnd(i, 6) * 0.18,
      time: 2 + rnd(i, 7) * 1.4,
    }));
  }, [seed]);
  return bits.map((b) => (
    <motion.span
      key={b.i}
      className="absolute"
      style={{ left: b.side > 0 ? "-2%" : "102%", bottom: "12%", width: b.size, height: b.round ? b.size : b.size * 0.5, borderRadius: b.round ? 99 : 2, background: COLORS[b.i % COLORS.length] }}
      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
      animate={{ x: [0, `${b.side * b.x * 0.75}vw`, `${b.side * b.x}vw`], y: [0, `${-b.up}vh`, "30vh"], rotate: b.spin, rotateX: b.spin * 1.5, opacity: [1, 1, 0] }}
      transition={{ duration: b.time, delay: b.delay, times: [0, 0.35, 1], ease: ["easeOut", "easeIn"] }}
    />
  ));
}
