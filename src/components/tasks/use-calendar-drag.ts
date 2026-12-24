"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue, useSpring, useTransform, useVelocity } from "motion/react";

/** The drop target for "no due date". Days use their YYYY-MM-DD date. */
export const NO_DATE = "none";

type Origin = { id: string; from: string; width: number };
export type CalendarDrag = Origin & { over: string | null };

/**
 * Drags a task card onto any element marked [data-cal-drop]. Works with a mouse (moves after a few
 * pixels, so clicks still open the task) and with touch (hold first, so the page still scrolls).
 * Holding a card over a [data-cal-nav] button turns the page, for dragging to another month.
 */
export function useCalendarDrag({ onDrop, onNav }: { onDrop: (id: string, from: string, to: string) => void; onNav: (dir: 1 | -1) => void }) {
  const [drag, setDrag] = useState<CalendarDrag | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  // The card trails the pointer slightly and leans into the direction it's moving.
  const ghostX = useSpring(x, { stiffness: 900, damping: 48, mass: 0.5 });
  const ghostY = useSpring(y, { stiffness: 900, damping: 48, mass: 0.5 });
  const rotate = useSpring(useTransform(useVelocity(x), [-1400, 0, 1400], [-13, 0, 13], { clamp: true }), { stiffness: 320, damping: 22 });

  const handlers = useRef({ onDrop, onNav });
  useEffect(() => {
    handlers.current = { onDrop, onNav };
  });
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const begin = useCallback(
    (e: React.PointerEvent<HTMLElement>, id: string, from: string) => {
      if (e.button !== 0 || !e.isPrimary || cleanup.current) return;
      const el = e.currentTarget;
      const { pointerId } = e;
      const touch = e.pointerType === "touch";
      const box = el.getBoundingClientRect();
      const start = { x: e.clientX, y: e.clientY };
      // Where the pointer holds the copy. It's narrower than a wide row, and sits above a finger so the day stays visible.
      const width = Math.min(box.width, touch ? 190 : 260);
      const grip = { x: Math.min(start.x - box.left, width - 16), y: start.y - box.top + (touch ? 44 : 0) };
      const last = { ...start };
      let active = false;
      let over: string | null = null;
      let frame = 0;
      let nav: { dir: 1 | -1; timer: ReturnType<typeof setInterval> } | null = null;

      const stopNav = () => {
        if (nav) clearInterval(nav.timer);
        nav = null;
      };
      const locate = () => {
        const hit = document.elementFromPoint(last.x, last.y);
        const to = hit?.closest<HTMLElement>("[data-cal-drop]")?.dataset.calDrop ?? null;
        if (to !== over) {
          over = to;
          setDrag((d) => d && { ...d, over: to });
        }
        const attr = hit?.closest<HTMLElement>("[data-cal-nav]")?.dataset.calNav;
        const dir = attr === "1" ? 1 : attr === "-1" ? -1 : null;
        if (dir !== (nav?.dir ?? null)) {
          stopNav();
          if (dir) nav = { dir, timer: setInterval(() => handlers.current.onNav(dir), 650) };
        }
      };
      // Runs every frame of a drag: the page can turn or scroll under a still pointer.
      const tick = () => {
        const edge = 56;
        if (last.y < edge) window.scrollBy(0, (last.y - edge) / 4);
        else if (last.y > window.innerHeight - edge) window.scrollBy(0, (last.y - window.innerHeight + edge) / 4);
        locate();
        frame = requestAnimationFrame(tick);
      };
      const activate = () => {
        active = true;
        over = from;
        const origin: Origin = { id, from, width };
        for (const [v, s, n] of [[x, ghostX, last.x - grip.x], [y, ghostY, last.y - grip.y]] as const) {
          v.jump(n);
          s.jump(n);
        }
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        if (touch) navigator.vibrate?.(12);
        setDrag({ ...origin, over: from });
        frame = requestAnimationFrame(tick);
      };
      const hold = touch ? setTimeout(activate, 280) : undefined;

      const finish = (drop: boolean) => {
        clearTimeout(hold);
        cancelAnimationFrame(frame);
        if (active && drop) locate();
        stopNav();
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cancel);
        window.removeEventListener("blur", cancel);
        window.removeEventListener("keydown", key, true);
        document.removeEventListener("touchmove", hush);
        document.removeEventListener("contextmenu", hush);
        cleanup.current = null;
        if (!active) return;
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
        // The click that follows a drag must not open the task.
        const swallow = (ev: MouseEvent) => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        window.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallow, true), 60);
        setDrag(null);
        if (drop && over && over !== from) handlers.current.onDrop(id, from, over);
      };
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        last.x = ev.clientX;
        last.y = ev.clientY;
        const far = Math.hypot(last.x - start.x, last.y - start.y);
        if (!active) {
          // Moving before the hold is up means they're scrolling.
          if (touch) return far > 10 ? finish(false) : undefined;
          if (far < 6) return;
          activate();
        }
        x.set(last.x - grip.x);
        y.set(last.y - grip.y);
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId === pointerId) finish(true);
      };
      const cancel = () => finish(false);
      const key = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape" || !active) return;
        ev.stopPropagation();
        finish(false);
      };
      const hush = (ev: Event) => {
        if ((active || ev.type === "contextmenu") && ev.cancelable && (active || touch)) ev.preventDefault();
      };

      cleanup.current = cancel;
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("blur", cancel);
      window.addEventListener("keydown", key, true);
      document.addEventListener("touchmove", hush, { passive: false });
      document.addEventListener("contextmenu", hush);
    },
    [x, y, ghostX, ghostY],
  );

  return { drag, begin, ghost: { x: ghostX, y: ghostY, rotate } };
}
