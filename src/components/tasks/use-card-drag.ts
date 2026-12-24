"use client";

import { animate, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity } from "motion/react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export type DragState<T> = {
  item: T;
  /** Column id the pointer is over. Starts as the card's own column. */
  over: number | null;
  width: number;
  height: number;
  /** "drop": let go, and the card is flying into its slot. */
  phase: "drag" | "drop";
};

type Session<T> = {
  item: T;
  from: number | null;
  over: number | null;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Where in the card it was grabbed. */
  dx: number;
  dy: number;
  el: HTMLElement;
  touch: boolean;
  active: boolean;
  hold?: ReturnType<typeof setTimeout>;
  frame?: number;
  end: () => void;
};

const MOUSE_SLOP = 5;
const TOUCH_SLOP = 10;
const TOUCH_HOLD_MS = 220;
const EDGE = 70;
/** Fastest edge scroll, in pixels per millisecond. */
const SCROLL_SPEED = 1;

/**
 * Drag cards between columns with a mouse, pen or finger (press and hold on touch, so swiping
 * still scrolls). Columns carry data-column={id}, and the open slot carries data-slot.
 */
export function useCardDrag<T extends { id: string }>({
  scroller,
  onDrop,
}: {
  scroller: HTMLElement | null;
  onDrop: (item: T, to: number, at: { x: number; y: number }) => void;
}) {
  const [drag, setDrag] = useState<DragState<T> | null>(null);
  const still = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const speed = useVelocity(x);
  // The card leans into the direction it is thrown.
  const tilt = useSpring(useTransform(speed, [-1600, 0, 1600], [-11, 0, 11]), { stiffness: 260, damping: 18 });

  const session = useRef<Session<T> | null>(null);
  /** A drop that is still flying to its slot, so it's never lost if the board closes first. */
  const landing = useRef<(() => void) | null>(null);
  const justDragged = useRef(false);
  const dropRef = useRef(onDrop);
  useEffect(() => {
    dropRef.current = onDrop;
  }, [onDrop]);

  // Stops the page from scrolling under a finger that is holding a card. This has to be in place
  // before the touch starts and can't be passive, so React's own handler won't do.
  useEffect(() => {
    if (!scroller) return;
    const block = (e: TouchEvent) => {
      if (session.current?.active && e.cancelable) e.preventDefault();
    };
    scroller.addEventListener("touchmove", block, { passive: false });
    return () => scroller.removeEventListener("touchmove", block);
  }, [scroller]);

  useEffect(
    () => () => {
      session.current?.end();
      landing.current?.();
    },
    [],
  );

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, item: T, from: number | null) => {
      justDragged.current = false;
      const target = e.target as Element;
      // Menus opened from a card render elsewhere on the page, but their events still arrive here.
      if (!e.currentTarget.contains(target) || target.closest("button, a, input, textarea, [data-popover]")) return;
      if (e.button !== 0 || !e.isPrimary || session.current || landing.current || !scroller) return;

      const el = e.currentTarget;
      const box = el.getBoundingClientRect();
      const pointer = e.pointerId;

      const hit = (px: number) => {
        let best: number | null = null;
        let gap = Infinity;
        for (const col of scroller.querySelectorAll<HTMLElement>("[data-column]")) {
          const r = col.getBoundingClientRect();
          const d = px < r.left ? r.left - px : px > r.right ? px - r.right : 0;
          if (d < gap) {
            gap = d;
            best = Number(col.dataset.column);
          }
        }
        return best;
      };

      const follow = () => {
        const s = session.current;
        if (!s?.active) return;
        x.set(s.x - s.dx);
        y.set(s.y - s.dy);
        const over = hit(s.x);
        if (over !== s.over) {
          s.over = over;
          setDrag((d) => d && { ...d, over });
        }
      };

      // Scrolls the board sideways and the page up or down while a card is held near an edge.
      let last = 0;
      const tick = (now: number) => {
        const s = session.current;
        if (!s?.active) return;
        const step = Math.min(40, last ? now - last : 16) * SCROLL_SPEED;
        last = now;
        const r = scroller.getBoundingClientRect();
        const pull = (near: number) => Math.max(0, Math.min(1, near / EDGE)) * step;
        const left = Math.max(0, r.left);
        const right = Math.min(window.innerWidth, r.right);
        const sx = pull(s.x - (right - EDGE)) - pull(left + EDGE - s.x);
        const sy = pull(s.y - (window.innerHeight - EDGE)) - pull(EDGE - s.y);
        if (sx) scroller.scrollLeft += sx;
        if (sy) window.scrollBy(0, sy);
        if (sx || sy) follow();
        s.frame = requestAnimationFrame(tick);
      };

      const lift = () => {
        const s = session.current;
        if (!s) return;
        s.active = true;
        justDragged.current = true;
        window.getSelection()?.removeAllRanges();
        const r = el.getBoundingClientRect();
        s.dx = s.startX - r.left;
        s.dy = s.startY - r.top;
        x.jump(s.x - s.dx);
        y.jump(s.y - s.dy);
        if (s.touch) navigator.vibrate?.(12);
        setDrag({ item, over: from, width: r.width, height: r.height, phase: "drag" });
        s.frame = requestAnimationFrame(tick);
      };

      const move = (ev: PointerEvent) => {
        const s = session.current;
        if (!s || ev.pointerId !== pointer) return;
        s.x = ev.clientX;
        s.y = ev.clientY;
        if (s.active) return follow();
        const far = Math.hypot(s.x - s.startX, s.y - s.startY);
        if (s.touch) {
          if (far > TOUCH_SLOP) s.end(); // A swipe: leave it to the browser to scroll.
        } else if (far > MOUSE_SLOP) lift();
      };

      const finish = (commit: boolean) => {
        const s = session.current;
        if (!s) return;
        const { active, over } = s;
        s.end();
        if (!active) return;
        const to = commit ? over : from;
        const moved = to !== null && to !== from;
        setDrag((d) => d && { ...d, over: to, phase: "drop" });

        const settle = () => {
          if (!landing.current) return;
          landing.current = null;
          setDrag(null);
          if (moved) dropRef.current(item, to, { x: x.get() + box.width / 2, y: y.get() + box.height / 2 });
        };
        landing.current = settle;
        // Wait for the slot to be drawn where the card will land, then fly there.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (!landing.current) return;
            const slot = scroller.querySelector<HTMLElement>("[data-slot]")?.getBoundingClientRect();
            if (!slot || still) return settle();
            const fly = { type: "spring", stiffness: 520, damping: 36, restDelta: 0.5, restSpeed: 20 } as const;
            void Promise.all([animate(x, slot.left, fly), animate(y, slot.top, fly)]).then(settle);
          }),
        );
      };

      const up = (ev: PointerEvent) => ev.pointerId === pointer && finish(true);
      const cancel = (ev: PointerEvent) => ev.pointerId === pointer && finish(false);
      const key = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape" || !session.current?.active) return;
        ev.preventDefault();
        ev.stopPropagation();
        finish(false);
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("keydown", key, true);

      const s: Session<T> = {
        item, from, over: from, el,
        startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
        dx: 0, dy: 0,
        touch: e.pointerType === "touch",
        active: false,
        end: () => {
          clearTimeout(s.hold);
          if (s.frame) cancelAnimationFrame(s.frame);
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", cancel);
          window.removeEventListener("keydown", key, true);
          session.current = null;
        },
      };
      session.current = s;
      if (s.touch) s.hold = setTimeout(lift, TOUCH_HOLD_MS);
    },
    [scroller, still, x, y],
  );

  /** True for the click that a browser fires right after a drag, which shouldn't open the task. */
  const wasDragged = useCallback(() => {
    const v = justDragged.current;
    justDragged.current = false;
    return v;
  }, []);

  return { drag, x, y, tilt, onPointerDown, wasDragged };
}
