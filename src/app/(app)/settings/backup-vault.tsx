"use client";

import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useSpring } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Check, Database, File, FileText, History, Image as ImageIcon, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { cn } from "@/components/ui";
import { PHASES, type BackupJob } from "@/lib/backup-shared";

const SIZE = 176;
const R = 74;

/** How far the ring gets by the end of each phase (matches the steps in lib/backups.ts). */
const PHASE_END = { backup: [0.15, 0.3, 0.86, 0.98], restore: [0.15, 0.55, 0.9, 0.98] } as const;
const PHASE_MS = 550;

/**
 * Small backups finish in a blink. This walks through the phases one at a time, so each step is
 * seen, without ever running ahead of the real job. `shown` reaches 4 when the job is done.
 */
export function useJobPlayback(job: BackupJob | null) {
  const [play, setPlay] = useState<{ id?: string; shown: number }>({ id: job?.id, shown: 0 });
  if (job && play.id !== job.id) setPlay({ id: job.id, shown: 0 });
  const target = !job ? 0 : job.state === "done" ? 4 : job.phase;
  const { shown } = play;
  const failed = job?.state === "failed";
  useEffect(() => {
    if (failed || shown >= target) return;
    const t = setTimeout(() => setPlay((p) => ({ ...p, shown: p.shown + 1 })), PHASE_MS);
    return () => clearTimeout(t);
  }, [failed, shown, target]);
  if (!job) return { mode: "idle" as const, shown: 0, progress: 0 };
  if (failed) return { mode: "failed" as const, shown, progress: job.progress };
  if (shown >= 4) return { mode: "done" as const, shown, progress: 1 };
  const end = PHASE_END[job.type][shown];
  return { mode: "running" as const, shown, progress: job.state === "running" && job.phase === shown ? Math.min(job.progress, end) : end };
}

export type VaultMode = "idle" | "off" | "running" | "done" | "failed";

/** The animated centrepiece: a breathing shield that turns into a progress ring while files fly in (or out). */
export function Vault({ mode, progress = 0, restoring = false }: { mode: VaultMode; progress?: number; restoring?: boolean }) {
  const pct = useSpring(0, { stiffness: 90, damping: 22 });
  useEffect(() => pct.set(mode === "running" ? progress : mode === "done" ? 1 : 0), [pct, mode, progress]);
  const running = mode === "running";
  const dir = restoring ? -1 : 1;

  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      {/* Glow */}
      <motion.div
        className={cn("absolute inset-3 rounded-full blur-2xl", mode === "failed" ? "bg-red-500/40" : mode === "off" ? "bg-zinc-500/20" : "bg-gradient-to-br from-violet-500/50 to-fuchsia-500/40")}
        animate={{ scale: running ? [1, 1.25, 1] : [0.95, 1.08, 0.95], opacity: running ? [0.7, 1, 0.7] : [0.45, 0.75, 0.45] }}
        transition={{ duration: running ? 1.1 : 4, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Sonar pulses while idle */}
      {(mode === "idle" || mode === "done") &&
        [0, 1].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-6 rounded-full border border-violet-400/50"
            animate={{ scale: [0.85, 1.35], opacity: [0.6, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, delay: i * 1.6, ease: "easeOut" }}
          />
        ))}

      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0" aria-hidden>
        <defs>
          <linearGradient id="vault-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-violet-400)" />
            <stop offset="100%" stopColor="var(--color-fuchsia-400)" />
          </linearGradient>
        </defs>
        <motion.circle
          cx={SIZE / 2} cy={SIZE / 2} r={R + 8} fill="none" stroke="var(--color-violet-400)" strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray="2 10" strokeLinecap="round"
          style={{ transformOrigin: "center" }}
          animate={{ rotate: 360 * dir }}
          transition={{ duration: running ? 5 : 40, repeat: Infinity, ease: "linear" }}
        />
        <motion.circle
          cx={SIZE / 2} cy={SIZE / 2} r={R - 12} fill="none" stroke="var(--color-fuchsia-400)" strokeOpacity={0.3} strokeWidth={1} strokeDasharray="26 14"
          style={{ transformOrigin: "center" }}
          animate={{ rotate: -360 * dir }}
          transition={{ duration: running ? 3.5 : 28, repeat: Infinity, ease: "linear" }}
        />
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--color-white)" strokeOpacity={0.08} strokeWidth={7} />
        <motion.circle
          cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={mode === "failed" ? "var(--color-red-400)" : "url(#vault-ring)"} strokeWidth={7} strokeLinecap="round"
          style={{ pathLength: pct, rotate: -90, transformOrigin: "center" }}
          animate={{ opacity: running || mode === "done" ? 1 : 0 }}
        />
      </svg>

      {/* Satellites orbit the vault */}
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute inset-0"
          initial={{ rotate: i * 120 }}
          animate={{ rotate: i * 120 + 360 * dir }}
          transition={{ duration: running ? 2.6 : 16, repeat: Infinity, ease: "linear" }}
        >
          <span className={cn("absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full", mode === "failed" ? "bg-red-400" : i % 2 ? "bg-fuchsia-400" : "bg-violet-400")} />
        </motion.span>
      ))}

      {running && <FlyingFiles out={restoring} />}

      <motion.div
        className={cn(
          "absolute inset-[44px] flex items-center justify-center rounded-3xl border shadow-xl",
          mode === "failed" ? "border-red-500/40 bg-red-500/20 text-red-200" : mode === "off" ? "border-white/10 bg-white/[0.06] text-zinc-400" : "border-white/10 bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent shadow-violet-500/30",
        )}
        animate={
          running ? { scale: [1, 1.07, 1], rotate: 0, x: 0 }
          : mode === "failed" ? { scale: 1, x: [0, -9, 9, -7, 7, -3, 0] }
          : mode === "done" ? { scale: [1, 1.3, 0.94, 1], rotate: [0, -8, 6, 0], x: 0 }
          : { scale: [1, 1.03, 1], rotate: [0, -2, 2, 0], x: 0 }
        }
        transition={running ? { duration: 0.6, repeat: Infinity } : mode === "idle" || mode === "off" ? { duration: 5, repeat: Infinity, ease: "easeInOut" } : { duration: 0.6 }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={running ? (restoring ? "restore" : "run") : mode}
            initial={{ scale: 0, rotate: -90, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            exit={{ scale: 0, rotate: 90, opacity: 0, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 380, damping: 18 }}
          >
            {running ? (
              restoring ? (
                <motion.span className="block" animate={{ rotate: -360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><History size={36} /></motion.span>
              ) : (
                <Database size={36} />
              )
            ) : mode === "done" ? <Check size={42} strokeWidth={3} /> : mode === "failed" ? <X size={40} /> : mode === "off" ? <ShieldAlert size={38} /> : <ShieldCheck size={38} />}
          </motion.span>
        </AnimatePresence>
      </motion.div>

      <AnimatePresence>{mode === "done" && <Confetti />}</AnimatePresence>
    </div>
  );
}

const FILES = [File, ImageIcon, FileText, File, FileText, ImageIcon, File, FileText];

function FlyingFiles({ out }: { out: boolean }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
      {FILES.map((Icon, i) => {
        const a = (i / FILES.length) * Math.PI * 2 + 0.4;
        const far = { x: Math.cos(a) * 125 - 8, y: Math.sin(a) * 125 - 8, scale: 1.1, opacity: 0 };
        const near = { x: -8, y: -8, scale: 0.2, opacity: 0 };
        const [from, to] = out ? [near, far] : [far, near];
        return (
          <motion.span
            key={i}
            className={cn("absolute", i % 2 ? "text-fuchsia-300" : "text-violet-300")}
            initial={from}
            animate={{ x: [from.x, to.x], y: [from.y, to.y], scale: [from.scale, to.scale], opacity: [0, 1, 1, 0], rotate: [0, i % 2 ? 200 : -200] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.15, ease: out ? "easeOut" : "easeIn" }}
          >
            <Icon size={16} />
          </motion.span>
        );
      })}
    </div>
  );
}

const CONFETTI = ["bg-violet-400", "bg-fuchsia-400", "bg-emerald-400", "bg-amber-300", "bg-sky-400"];

function Confetti() {
  return (
    <motion.div className="pointer-events-none absolute left-1/2 top-1/2 z-10" exit={{ opacity: 0 }} aria-hidden>
      {Array.from({ length: 36 }, (_, i) => {
        // Scattered by index, so it looks random but renders the same every time.
        const a = i * 2.399;
        const d = 80 + ((i * 47) % 90);
        return (
          <motion.span
            key={i}
            className={cn("absolute h-2 w-1.5 rounded-[2px]", CONFETTI[i % CONFETTI.length])}
            initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
            animate={{ x: Math.cos(a) * d, y: [0, Math.sin(a) * d - 30, Math.sin(a) * d + 90], scale: [0, 1.2, 0.8], rotate: (i % 2 ? 1 : -1) * (240 + i * 20), opacity: [1, 1, 0] }}
            transition={{ duration: 1.5 + (i % 5) * 0.12, ease: "easeOut" }}
          />
        );
      })}
    </motion.div>
  );
}

/** The four steps of the running job, each ticking off as it finishes. */
export function PhaseList({ type, shown }: { type: BackupJob["type"]; shown: number }) {
  return (
    <ol className="space-y-2">
      {PHASES[type].map((label, i) => {
        const state = shown > i ? "done" : shown === i ? "now" : "next";
        return (
          <motion.li key={label} initial={{ opacity: 0, x: -14 }} animate={{ opacity: state === "next" ? 0.45 : 1, x: 0 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 300, damping: 26 }} className="flex items-center gap-3 text-sm">
            <span className={cn("relative flex h-5 w-5 items-center justify-center rounded-full border", state === "done" ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-300" : state === "now" ? "border-violet-400/70" : "border-white/15")}>
              {state === "done" && <motion.span initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}><Check size={12} strokeWidth={3} /></motion.span>}
              {state === "now" && <motion.span layoutId={`phase-${type}`} className="h-2 w-2 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />}
              {state === "now" && <motion.span className="absolute inset-0 rounded-full border border-violet-400" animate={{ scale: [1, 1.9], opacity: [0.7, 0] }} transition={{ duration: 1, repeat: Infinity }} />}
            </span>
            <span className={cn(state === "now" ? "text-shimmer font-medium" : state === "done" ? "text-zinc-300" : "text-zinc-500")}>{label}</span>
          </motion.li>
        );
      })}
    </ol>
  );
}

/** A percentage that glides to its new value. */
export function Percent({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const v = useMotionValue(0);
  useEffect(() => {
    const c = animate(v, value * 100, { duration: 0.5, ease: "easeOut" });
    return () => c.stop();
  }, [v, value]);
  useMotionValueEvent(v, "change", (n) => {
    if (ref.current) ref.current.textContent = `${Math.round(n)}%`;
  });
  return <span ref={ref} className="tabular-nums">0%</span>;
}

/** Text or a number that rolls up into place when it changes. */
export function Roll({ value, className }: { value: string | number; className?: string }) {
  return (
    <span className={cn("relative inline-flex overflow-hidden tabular-nums", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: "100%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-100%", opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 32 }}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
