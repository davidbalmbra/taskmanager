"use client";

import { AnimatePresence, motion, type TargetAndTransition } from "motion/react";
import { CheckSquare } from "lucide-react";
import { memo, useMemo, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/components/ui";
import { COLS, ROWS, widgetTitle, type WallConfig, type WallPayload, type Widget, type WidgetData } from "@/lib/wallboards-shared";
import { WallBackground } from "./background";
import { accentColor, useNow, useSize } from "./bits";
import { WidgetBody } from "./widgets";
import "./wall.css";

const spring = { type: "spring", stiffness: 90, damping: 18 } as const;
const PAGE: Record<WallConfig["transition"], { initial: TargetAndTransition; animate: TargetAndTransition; exit: TargetAndTransition }> = {
  slide: { initial: { x: "100%" }, animate: { x: "0%", transition: spring }, exit: { x: "-100%", transition: spring } },
  fade: { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.9 } }, exit: { opacity: 0, transition: { duration: 0.9 } } },
  zoom: { initial: { opacity: 0, scale: 0.5 }, animate: { opacity: 1, scale: 1, transition: spring }, exit: { opacity: 0, scale: 1.7, transition: { duration: 0.6 } } },
  flip: { initial: { rotateY: 100, opacity: 0 }, animate: { rotateY: 0, opacity: 1, transition: { ...spring, delay: 0.3 } }, exit: { rotateY: -100, opacity: 0, transition: { duration: 0.5 } } },
  scatter: { initial: {}, animate: {}, exit: { opacity: 0, transition: { duration: 0.5 } } },
};

/** Where a widget starts from when its page appears. "Scatter" throws each one in from its own side. */
function entrance(kind: WallConfig["transition"], w: Widget): TargetAndTransition {
  if (kind !== "scatter") return { opacity: 0, y: 50, scale: 0.9 };
  const dx = w.x + w.w / 2 - COLS / 2;
  const dy = w.y + w.h / 2 - ROWS / 2;
  return { opacity: 0, x: dx * 260 || 200, y: dy * 260 || -200, rotate: dx * 9, scale: 0.4 };
}

/** Changes a theme's `:root{…}` rule to apply inside one element, so a board can differ from the app around it. */
const scoped = (css: string, id: string) => css.replace(":root{", `[data-wall-theme="${id}"]{`);

/**
 * A wallboard, drawn at a fixed "1080p" size and scaled to fit its box. The editor and the list use
 * exactly this, so what you arrange is what the TV shows. Phones get one tall column instead.
 */
export function WallScreen({
  payload, config = payload.config, name = payload.name, pageId, still, stack, progress, overlay, children,
}: {
  payload: WallPayload;
  /** The layout being edited, when it's ahead of the data in `payload`. */
  config?: WallConfig;
  name?: string;
  pageId: string;
  /** A quiet preview: no loops, no page turning. */
  still?: boolean;
  /** Allow the single-column layout on narrow screens. */
  stack?: boolean;
  /** Shows which page is up and how long is left. */
  progress?: boolean;
  /** Drawn over the grid, in the grid's own coordinates (the editor's handles). */
  overlay?: ReactNode;
  children?: ReactNode;
}) {
  const [ref, box] = useSize<HTMLDivElement>();
  const themeId = useMemo(() => hash(payload.themeCss), [payload.themeCss]);
  const page = config.pages.find((p) => p.id === pageId) ?? config.pages[0];
  const text = config.textScale / 100;
  const column = !!stack && box.w > 0 && box.w < 700 && box.h > box.w;
  const scale = column ? box.w / 700 : (Math.min(box.w, box.h) / 1080) * text || 1;
  const W = box.w / scale;
  const H = box.h / scale;
  const gap = column ? 20 : config.gap / text;

  const header = config.header.show && (
    <header className="relative z-10 flex h-[84px] shrink-0 items-center gap-5 px-8 pt-4">
      <motion.span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent" initial={{ rotate: -180, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 160, damping: 13 }}>
        <CheckSquare size={30} />
      </motion.span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-shimmer w-fit max-w-full truncate text-4xl font-semibold tracking-tight">{name}</p>
        {config.header.appName && <p className="truncate text-xl text-zinc-400">{payload.appName}</p>}
      </div>
      {progress && config.pages.length > 1 && !column && <Pages config={config} current={page.id} />}
      {config.header.clock && <HeaderClock />}
    </header>
  );

  return (
    <div
      ref={ref}
      data-wall-theme={themeId}
      className={cn("relative h-full w-full bg-zinc-950 text-zinc-100", column ? "overflow-y-auto overflow-x-hidden" : "overflow-hidden", still && "wall-still")}
    >
      <style dangerouslySetInnerHTML={{ __html: scoped(payload.themeCss, themeId) }} />
      {box.w > 0 && column && (
        <>
          <div className="fixed inset-0"><WallBackground kind={config.background} /></div>
          <div className="relative" style={{ zoom: scale }}>
            {header}
            {config.pages.map((p) => (
              <div key={p.id} className="flex flex-col gap-5 p-5">
                {[...p.widgets].sort((a, b) => a.y - b.y || a.x - b.x).map((w, i) => (
                  <motion.div key={w.id} style={{ height: Math.max(w.type === "ticker" ? 110 : 210, w.h * 125) }} initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 8) * 0.08 }}>
                    <WidgetCard widget={w} data={payload.data[w.id]} config={config} statuses={payload.statuses} still={still} />
                  </motion.div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      {box.w > 0 && !column && (
        <div className="absolute left-0 top-0 flex flex-col overflow-hidden" style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          <WallBackground kind={config.background} />
          {header}
          <div className="relative min-h-0 flex-1" style={{ perspective: 2400 }}>
            <AnimatePresence initial={false}>
              <motion.div key={page.id} className="absolute" style={{ inset: Math.max(8, gap / 2) }} {...PAGE[config.transition]}>
                <AnimatePresence>
                  {page.widgets.map((w, i) => (
                    <motion.div
                      key={w.id}
                      className="absolute"
                      style={{ padding: gap / 2 }}
                      initial={{ ...place(w), ...entrance(config.transition, w) }}
                      animate={{ ...place(w), opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ type: "spring", stiffness: 170, damping: 21, delay: overlay ? 0 : 0.1 + i * 0.07 }}
                    >
                      <WidgetCard widget={w} data={payload.data[w.id]} config={config} statuses={payload.statuses} still={still} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            </AnimatePresence>
            {overlay && <div className="absolute" style={{ inset: Math.max(8, gap / 2) }}>{overlay}</div>}
          </div>
          {children}
        </div>
      )}
    </div>
  );
}

export const place = (r: { x: number; y: number; w: number; h: number }) => ({ left: `${(r.x / COLS) * 100}%`, top: `${(r.y / ROWS) * 100}%`, width: `${(r.w / COLS) * 100}%`, height: `${(r.h / ROWS) * 100}%` });

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `w${(h >>> 0).toString(36)}`;
}

const CARD: Record<WallConfig["cards"], string> = {
  glass: "border border-white/[0.1] bg-[color-mix(in_oklab,var(--color-zinc-900)_62%,transparent)] shadow-2xl shadow-black/25",
  solid: "border border-white/[0.06] bg-zinc-900 shadow-xl shadow-black/30",
  outline: "border-2 border-white/15",
  none: "",
};

const WidgetCard = memo(function WidgetCard({ widget, data, config, statuses, still }: { widget: Widget; data: WidgetData | undefined; config: WallConfig; statuses: WallPayload["statuses"]; still?: boolean }) {
  const strip = widget.h === 1 && !widget.showTitle;
  const version = useMemo(() => (data ? hash(JSON.stringify(data)) : ""), [data]);
  const accent = accentColor(widget.accent);
  return (
    <section
      className={cn("relative isolate flex h-full w-full flex-col overflow-hidden", CARD[config.cards], strip ? "px-4 py-2" : "p-6")}
      style={{ borderRadius: config.corners, "--a": accent } as CSSProperties}
    >
      {config.cards !== "none" && <span className="wall-loop pointer-events-none absolute -right-16 -top-16 -z-10 h-56 w-56 rounded-full" style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${accent} 30%, transparent), transparent)`, animation: "wall-glow 6s ease-in-out infinite" }} />}
      {/* A flash of light and a glowing edge each time this widget's data changes. */}
      {!still && version && (
        <motion.span key={version} className="pointer-events-none absolute inset-0 z-10 overflow-hidden" style={{ borderRadius: config.corners }} initial={{ boxShadow: `inset 0 0 0 3px ${accent}, inset 0 0 70px ${accent}`, opacity: 0.75 }} animate={{ opacity: 0 }} transition={{ duration: 1.8, ease: "easeOut" }}>
          <motion.span className="absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-[#fff]/25 to-transparent" initial={{ left: "-40%" }} animate={{ left: "130%" }} transition={{ duration: 1.1, ease: "easeInOut" }} />
        </motion.span>
      )}
      {widget.showTitle && (
        <h2 className="mb-3 flex shrink-0 items-center gap-3 text-[22px] font-medium leading-tight text-zinc-300">
          <span className="relative h-3 w-3 shrink-0 rounded-full" style={{ background: accent }}>
            <span className="wall-loop absolute inset-0 rounded-full" style={{ background: accent, animation: "wall-ping 3s ease-out infinite" }} />
          </span>
          <span className="truncate">{widgetTitle(widget, statuses)}</span>
        </h2>
      )}
      <WidgetBody widget={widget} data={data} still={still} />
    </section>
  );
});

function HeaderClock() {
  const now = useNow(1000);
  return (
    <div className="shrink-0 text-right leading-tight">
      <p className="text-4xl font-semibold tabular-nums">{new Date(now).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</p>
      <p className="text-xl text-zinc-400">{new Date(now).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
    </div>
  );
}

function Pages({ config, current }: { config: WallConfig; current: string }) {
  return (
    <div className="flex items-center gap-3 pr-4">
      {config.pages.map((p) => (
        <motion.span key={p.id} className="relative h-3 overflow-hidden rounded-full bg-white/15" animate={{ width: p.id === current ? 90 : 12 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} title={p.name}>
          {p.id === current && <span key={current} className="wall-loop absolute inset-0 origin-left rounded-full bg-violet-400" style={{ animation: `wall-timer ${config.rotateSeconds}s linear forwards` }} />}
        </motion.span>
      ))}
    </div>
  );
}
