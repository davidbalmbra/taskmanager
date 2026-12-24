"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { UserRound } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { color } from "@/lib/colors";
import type { WallPerson } from "@/lib/wallboards-shared";

export const bouncy = { type: "spring", stiffness: 260, damping: 22 } as const;

/** Sizes come from layout, not the screen, so they're the same however far the board is scaled. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      t = setTimeout(tick, ms - (Date.now() % ms));
    };
    t = setTimeout(tick, ms - (Date.now() % ms));
    return () => clearTimeout(t);
  }, [ms]);
  return now;
}

export const accentColor = (accent: string) => (accent === "theme" ? "var(--color-violet-400)" : color(accent).hex);

export function WallAvatar({ who, size }: { who: WallPerson; size: number }) {
  if (who.key === "none")
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-dashed border-white/20 text-zinc-400" style={{ width: size, height: size }}>
        <UserRound size={size * 0.5} />
      </span>
    );
  // "DB" (initials only) should still draw two letters.
  const name = /^[A-Z]{2}$/.test(who.name) ? who.name.split("").join(" ") : who.name;
  return <Avatar name={name} size={size} src={who.photo} />;
}

/** Digits that roll like a mechanical counter. */
export function Odometer({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const text = decimals ? value.toFixed(decimals) : Math.round(value).toLocaleString("en");
  const chars = [...text];
  return (
    <span className="inline-flex overflow-hidden tabular-nums leading-none" aria-label={text} role="img">
      {chars.map((c, i) => {
        // Keyed from the right, so the units stay the units when a digit is added.
        const key = chars.length - i;
        return /\d/.test(c) ? <Digit key={key} n={Number(c)} order={i} /> : <span key={`c${key}`} className="leading-[1.1]">{c}</span>;
      })}
    </span>
  );
}

function Digit({ n, order }: { n: number; order: number }) {
  return (
    <span className="relative inline-block h-[1.1em] overflow-hidden" aria-hidden>
      <span className="invisible leading-[1.1]">0</span>
      <motion.span className="absolute inset-x-0 top-0 flex flex-col items-center" initial={{ y: "0%" }} animate={{ y: `${-n * 10}%` }} transition={{ type: "spring", stiffness: 70, damping: 15, delay: order * 0.07 }}>
        {Array.from({ length: 10 }, (_, d) => (
          <span key={d} className="h-[1.1em] leading-[1.1]">{d}</span>
        ))}
      </motion.span>
    </span>
  );
}

/** One character on a split-flap tile. */
export function Flip({ c, size }: { c: string; size: number }) {
  return (
    <span className="relative inline-flex items-center justify-center overflow-hidden rounded-[0.12em] bg-white/[0.07] font-semibold tabular-nums text-zinc-50" style={{ fontSize: size, width: "0.76em", height: "1.2em", perspective: size * 4 }}>
      <AnimatePresence initial={false}>
        <motion.span
          key={c}
          className="absolute inset-0 flex items-center justify-center leading-none"
          initial={{ rotateX: 95, y: "-45%", opacity: 0 }}
          animate={{ rotateX: 0, y: "0%", opacity: 1 }}
          exit={{ rotateX: -95, y: "45%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 210, damping: 19 }}
        >
          {c}
        </motion.span>
      </AnimatePresence>
      <span className="absolute inset-x-0 top-1/2 h-px bg-zinc-950/50" />
    </span>
  );
}

/** Shows as many rows as fit. With more than that, takes turns between pages of them. */
export function PagedList<T>({ items, rowHeight, height, still, id, render, seconds = 8 }: { items: T[]; rowHeight: number; height: number; still?: boolean; id: (t: T) => string; render: (t: T, i: number) => React.ReactNode; seconds?: number }) {
  const per = Math.max(1, Math.floor(height / rowHeight + 0.01));
  const pages = Math.max(1, Math.ceil(items.length / per));
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (pages < 2 || still) return;
    const t = setInterval(() => setTurn((n) => n + 1), seconds * 1000);
    return () => clearInterval(t);
  }, [pages, still, seconds]);
  if (!height) return null;
  const page = turn % pages;
  const shown = items.slice(page * per, page * per + per);
  return (
    <>
      <AnimatePresence>
        {shown.map((t, i) => (
          <motion.div
            key={id(t)}
            className="absolute inset-x-0 top-0"
            style={{ height: rowHeight }}
            initial={{ opacity: 0, x: 90, y: i * rowHeight }}
            animate={{ opacity: 1, x: 0, y: i * rowHeight }}
            exit={{ opacity: 0, x: -90, transition: { duration: 0.35, delay: i * 0.03 } }}
            transition={{ ...bouncy, delay: i * 0.06 }}
          >
            {render(t, page * per + i)}
          </motion.div>
        ))}
      </AnimatePresence>
      {pages > 1 && (
        <div className="absolute -bottom-3 inset-x-0 flex justify-center gap-2">
          {Array.from({ length: Math.min(pages, 12) }, (_, i) => (
            <motion.span key={i} className="h-1.5 rounded-full bg-white" animate={{ width: i === page ? 22 : 6, opacity: i === page ? 0.7 : 0.2 }} />
          ))}
        </div>
      )}
    </>
  );
}

export function Empty({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={bouncy} className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center text-2xl text-zinc-400">
      <span className="wall-loop text-zinc-300" style={{ animation: "wall-bob 3s ease-in-out infinite" }}>{icon}</span>
      {children}
    </motion.div>
  );
}
