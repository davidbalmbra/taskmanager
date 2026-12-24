"use client";

import { motion, useReducedMotion } from "motion/react";
import { PartyPopper } from "lucide-react";
import { useEffect, useRef } from "react";
import type { WallPayload } from "@/lib/wallboards-shared";
import { COLORS } from "@/lib/colors";
import { WallAvatar } from "./bits";

export const CELEBRATE_MS = 7000;

/** Confetti across the whole board and a card saying what just got finished. */
export function Celebration({ done }: { done: NonNullable<WallPayload["latestDone"]> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || reduce) return;
    // offset sizes ignore the board's scaling, so this matches the 1080p layout.
    const W = (c.width = c.offsetWidth);
    const H = (c.height = c.offsetHeight);
    const colors = Object.values(COLORS).map((x) => x.hex);
    const bits = Array.from({ length: 260 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const power = 14 + Math.random() * 24;
      const lean = 0.25 + Math.random() * 0.75; // away from straight up, towards the middle
      return {
        x: side < 0 ? -10 : W + 10, y: H * (0.65 + Math.random() * 0.35), vx: -side * Math.sin(lean) * power, vy: -Math.cos(lean) * power * 1.15,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35, w: 8 + Math.random() * 12, h: 6 + Math.random() * 8, color: colors[i % colors.length], wait: Math.random() * 28, round: Math.random() < 0.25,
      };
    });
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.7);
      last = now;
      ctx.clearRect(0, 0, W, H);
      let alive = false;
      for (const b of bits) {
        if (b.wait > 0) {
          b.wait -= dt;
          alive = true;
          continue;
        }
        b.vy += 0.42 * dt;
        b.vx *= 0.985 ** dt;
        b.vy = Math.min(b.vy, 7 + b.h * 0.3);
        b.x += (b.vx + Math.sin(b.r * 2) * 1.4) * dt;
        b.y += b.vy * dt;
        b.r += b.vr * dt;
        if (b.y > H + 30) continue;
        alive = true;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.r);
        ctx.scale(1, Math.cos(b.r * 3));
        ctx.fillStyle = b.color;
        if (b.round) {
          ctx.beginPath();
          ctx.arc(0, 0, b.w / 2, 0, 7);
          ctx.fill();
        } else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  return (
    <motion.div className="pointer-events-none absolute inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--color-zinc-950)_80%,transparent),transparent_70%)]" />
      <div className="absolute inset-0 flex items-center justify-center p-16" style={{ perspective: 1200 }}>
        <motion.div
          initial={{ scale: 0.3, rotateX: -70, y: 200 }}
          animate={{ scale: 1, rotateX: 0, y: 0 }}
          exit={{ scale: 0.7, y: -120, opacity: 0 }}
          transition={{ type: "spring", stiffness: 170, damping: 15 }}
          className="relative max-w-[1200px] overflow-hidden rounded-[40px] border border-white/15 bg-zinc-900 px-20 py-14 text-center shadow-2xl shadow-black/60"
        >
          <span className="wall-loop absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/15 to-transparent" style={{ animation: "wall-shine 2.6s ease-in-out infinite" }} />
          <motion.span
            className="mx-auto mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent"
            animate={{ rotate: [0, -16, 14, -10, 8, 0], scale: [1, 1.2, 1] }}
            transition={{ duration: 1.3, repeat: Infinity, repeatDelay: 0.5 }}
          >
            <PartyPopper size={56} />
          </motion.span>
          <p className="text-3xl font-medium text-zinc-400">Task completed</p>
          <p className="mt-3 line-clamp-2 text-6xl font-semibold leading-tight text-zinc-50">{done.title}</p>
          <div className="mt-7 flex items-center justify-center gap-4 text-3xl text-zinc-300">
            {done.who.slice(0, 5).map((p, i) => (
              <motion.span key={p.key} initial={{ scale: 0, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 12, delay: 0.35 + i * 0.12 }}>
                <WallAvatar who={p} size={64} />
              </motion.span>
            ))}
            <span>{done.who.length ? done.who.map((p) => p.name).join(", ") : done.project}</span>
          </div>
        </motion.div>
      </div>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
    </motion.div>
  );
}
