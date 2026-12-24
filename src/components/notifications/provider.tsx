"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { markTaskNotificationsReadAction } from "@/app/actions/notifications";
import { NotificationPanel } from "./panel";

/** Window event LiveUpdates sends when the server says this person's notifications changed. */
export const NOTIFY_EVENT = "tm-notify";
export type NotifyEvent = { unread?: number; fresh?: boolean };

type Point = { x: number; y: number };
type Orb = { id: number; from: Point; to: Point };
type Ctx = {
  unread: number;
  /** Goes up each time something arrives, which rings the bell. */
  rings: number;
  open: boolean;
  toggle: (from: HTMLElement) => void;
};

const NotificationContext = createContext<Ctx | null>(null);

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications needs NotificationProvider");
  return ctx;
}

const centre = (el: Element): Point => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** The bell on screen right now: the sidebar's, or the top bar's on a phone. */
function visibleBell() {
  return [...document.querySelectorAll("[data-notification-bell]")].find((b) => b.getBoundingClientRect().width > 0);
}

const watchVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

let nextOrb = 1;

/** Holds the unread count and the panel, and flies a spark into the bell when something arrives. */
export function NotificationProvider({ initialUnread, children }: { initialUnread: number; children: ReactNode }) {
  const pathname = usePathname();
  const still = useReducedMotion();
  const [unread, setUnread] = useState(initialUnread);
  const [seenInitial, setSeenInitial] = useState(initialUnread);
  const [rings, setRings] = useState(0);
  const [origin, setOrigin] = useState<Point | null>(null);
  const [orbs, setOrbs] = useState<Orb[]>([]);
  // A page refresh brings a newer count from the server.
  if (seenInitial !== initialUnread) {
    setSeenInitial(initialUnread);
    setUnread(initialUnread);
  }

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<NotifyEvent>).detail;
      if (typeof d.unread === "number") setUnread(d.unread);
      if (!d.fresh) return;
      const bell = visibleBell();
      if (!bell || still || document.hidden) return setRings((n) => n + 1);
      // The bell rings when the spark lands.
      const orb = { id: nextOrb++, from: { x: window.innerWidth - 60, y: window.innerHeight - 60 }, to: centre(bell) };
      setOrbs((list) => (list.length >= 4 ? list : [...list, orb]));
    };
    window.addEventListener(NOTIFY_EVENT, on);
    return () => window.removeEventListener(NOTIFY_EVENT, on);
  }, [still]);

  // Looking at a task reads its notifications, including ones that arrive while it's open.
  const hidden = useSyncExternalStore(watchVisibility, () => document.hidden, () => true);
  const taskId = /^\/(?:personal|projects\/[0-9a-f-]{36})\/([0-9a-f-]{36})$/.exec(pathname)?.[1];
  useEffect(() => {
    if (taskId && unread > 0 && !hidden) void markTaskNotificationsReadAction(taskId).catch(() => {});
  }, [taskId, unread, hidden]);

  const close = useCallback(() => setOrigin(null), []);
  const toggle = useCallback((from: HTMLElement) => setOrigin((o) => (o ? null : centre(from))), []);
  const open = origin !== null;
  const value = useMemo(() => ({ unread, rings, open, toggle }), [unread, rings, open, toggle]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <Portal>
        <AnimatePresence>{origin && <NotificationPanel key="panel" origin={origin} unread={unread} onClose={close} />}</AnimatePresence>
        {orbs.map((o) => (
          <Spark
            key={o.id}
            from={o.from}
            to={o.to}
            onLand={() => {
              setOrbs((list) => list.filter((x) => x.id !== o.id));
              setRings((n) => n + 1);
            }}
          />
        ))}
      </Portal>
    </NotificationContext.Provider>
  );
}

const never = () => () => {};
function Portal({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(never, () => true, () => false);
  return mounted ? createPortal(children, document.body) : null;
}

/** A glowing spark with a tail that arcs across the screen into the bell. */
function Spark({ from, to, onLand }: { from: Point; to: Point; onLand: () => void }) {
  const mid = { x: (from.x + to.x) / 2, y: Math.max(40, Math.min(from.y, to.y) - 60) };
  return (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <motion.span
          key={i}
          aria-hidden
          data-notification-spark=""
          className="pointer-events-none fixed left-0 top-0 z-[210] rounded-full bg-gradient-to-br from-violet-400 to-fuchsia-400"
          style={{
            width: 16 - i * 2,
            height: 16 - i * 2,
            marginLeft: -(8 - i),
            marginTop: -(8 - i),
            boxShadow: i === 0 ? "0 0 24px 6px color-mix(in oklab, var(--color-fuchsia-400) 70%, transparent)" : undefined,
          }}
          initial={{ x: from.x, y: from.y, scale: 0, opacity: 0 }}
          animate={{ x: [from.x, mid.x, to.x], y: [from.y, mid.y, to.y], scale: [0, 1.4, 0.5], opacity: [0, 1 - i * 0.14, i === 0 ? 1 : 0.2] }}
          transition={{ duration: 0.85, delay: i * 0.035, ease: "easeInOut" }}
          onAnimationComplete={i === 5 ? onLand : undefined}
        />
      ))}
    </>
  );
}
