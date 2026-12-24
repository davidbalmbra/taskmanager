"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bell } from "lucide-react";
import { cn } from "../ui";
import { useNotifications } from "./provider";

/** The bell: swings and sends out ripples when something arrives, and nudges now and then while there's something unread. */
export function NotificationBell({ className }: { className?: string }) {
  const { unread, rings, open, toggle } = useNotifications();
  const still = useReducedMotion();
  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <motion.button
      type="button"
      data-notification-bell=""
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      title={label}
      onClick={(e) => toggle(e.currentTarget)}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.85 }}
      className={cn(
        "relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl outline-none transition-colors hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-violet-400/60",
        open ? "bg-white/[0.09] text-white" : unread ? "text-violet-300" : "text-zinc-400 hover:text-zinc-200",
        className,
      )}
    >
      {rings > 0 && !still && (
        <span key={rings} aria-hidden className="pointer-events-none absolute inset-0">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute inset-0 rounded-full border-2 border-fuchsia-400"
              initial={{ scale: 0.5, opacity: 0.8 }}
              animate={{ scale: 2.6, opacity: 0 }}
              transition={{ duration: 1.1, delay: i * 0.18, ease: "easeOut" }}
            />
          ))}
        </span>
      )}
      {/* The outer span rings on arrival, the inner one gives the occasional nudge. */}
      <motion.span
        key={rings}
        className="relative flex origin-top"
        animate={rings ? { rotate: [0, -28, 24, -18, 14, -8, 4, 0], scale: [1, 1.25, 1.2, 1.15, 1.1, 1.05, 1] } : undefined}
        transition={{ duration: 1.1, ease: "easeInOut" }}
      >
        <motion.span
          key={unread > 0 ? "nudge" : "rest"}
          className="flex origin-top"
          animate={unread > 0 && !still ? { rotate: [0, -10, 9, -6, 4, 0] } : { rotate: 0 }}
          transition={unread > 0 && !still ? { duration: 0.9, repeat: Infinity, repeatDelay: 7, delay: 4 } : undefined}
        >
          <Bell size={19} fill={unread ? "currentColor" : "none"} fillOpacity={0.25} />
        </motion.span>
      </motion.span>
      <AnimatePresence>
        {unread > 0 && (
          <motion.span
            key="badge"
            aria-hidden
            data-notification-count={unread}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, rotate: 90 }}
            transition={{ type: "spring", stiffness: 520, damping: 16 }}
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 px-1 text-[10px] font-semibold leading-none tabular-nums text-on-accent shadow-lg shadow-fuchsia-500/40"
          >
            <RollingCount n={unread} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/** A number that rolls to its next value like a mileage counter. */
export function RollingCount({ n }: { n: number }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={n} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
        {n > 99 ? "99+" : n}
      </motion.span>
    </AnimatePresence>
  );
}
