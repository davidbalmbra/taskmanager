"use client";

import { useRef, type ReactNode, type Ref } from "react";
import { motion, useMotionValue, useReducedMotion, useTransform, type TargetAndTransition } from "motion/react";
import { AlarmClock, CalendarClock, CircleCheckBig, Flag, Flame, FolderPlus, Inbox, ListChecks, ListPlus, MailOpen, MessageCircle, MoveRight, Paperclip, ShieldCheck, Trash2, UserMinus, UserPlus, X, Mail } from "lucide-react";
import { Avatar, cn } from "../ui";
import { color } from "@/lib/colors";
import { PRIORITY_META, type Priority } from "@/lib/task-meta";
import type { NotificationItem, NotificationType } from "@/lib/notifications-shared";

type Look = { icon: typeof X; tint: string; move: TargetAndTransition };
const wiggle: TargetAndTransition = { rotate: [0, -18, 16, -10, 6, 0] };
const hop: TargetAndTransition = { y: [0, -5, 0, -2, 0] };
const pop: TargetAndTransition = { scale: [1, 1.4, 0.9, 1.1, 1] };
const slide: TargetAndTransition = { x: [0, 4, -2, 0] };

/** Each type has its own icon, colour and little movement. */
const LOOK: Record<NotificationType, Look> = {
  assigned: { icon: UserPlus, tint: "#a78bfa", move: pop },
  unassigned: { icon: UserMinus, tint: "#94a3b8", move: slide },
  requested: { icon: Inbox, tint: "#e879f9", move: hop },
  comment: { icon: MessageCircle, tint: "#38bdf8", move: hop },
  attached: { icon: Paperclip, tint: "#22d3ee", move: wiggle },
  status: { icon: MoveRight, tint: "#60a5fa", move: slide },
  due: { icon: CalendarClock, tint: "#fbbf24", move: wiggle },
  priority: { icon: Flag, tint: "#fb923c", move: wiggle },
  "subtasks.added": { icon: ListPlus, tint: "#22d3ee", move: hop },
  "subtasks.done": { icon: ListChecks, tint: "#34d399", move: pop },
  deleted: { icon: Trash2, tint: "#f87171", move: wiggle },
  "due.today": { icon: AlarmClock, tint: "#fbbf24", move: wiggle },
  "due.overdue": { icon: Flame, tint: "#f87171", move: hop },
  "project.added": { icon: FolderPlus, tint: "#34d399", move: pop },
  "project.role": { icon: ShieldCheck, tint: "#34d399", move: pop },
};

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const B = ({ children }: { children: ReactNode }) => <b className="font-medium text-zinc-100">{children}</b>;

function Sentence({ n }: { n: NotificationItem }) {
  const who = <B>{n.actorName?.split(" ")[0] ?? "Someone"}</B>;
  const task = <B>“{n.taskTitle ?? "a task"}”</B>;
  const d = n.data;
  switch (n.type) {
    case "assigned": return <>{who} assigned you {task}</>;
    case "unassigned": return <>{who} took you off {task}</>;
    case "requested": return <><B>{d.by ?? "Someone"}</B> requested {task}</>;
    case "comment": return <>{who} commented on {task}</>;
    case "attached": return <>{who} attached {d.files === 1 ? "a file" : `${d.files} files`} to {task}</>;
    case "status": return <>{who} moved {task} to <B>{d.to}</B></>;
    case "due": return d.to ? <>{who} set {task} due <B>{day(d.to)}</B></> : <>{who} removed the due date from {task}</>;
    case "priority": return <>{who} set {task} to <B>{PRIORITY_META[d.to as Priority]?.label.toLowerCase() ?? d.to}</B> priority</>;
    case "subtasks.added": return d.titles?.length === 1 ? <>{who} added <B>{d.titles[0]}</B> to {task}</> : <>{who} added {d.titles?.length} subtasks to {task}</>;
    case "subtasks.done": return <>{who} finished every subtask in {task}</>;
    case "deleted": return <>{who} deleted {task}</>;
    case "due.today": return <>{task} is due <B>today</B></>;
    case "due.overdue": return <>{task} was due <B>{d.dueDate ? day(d.dueDate) : "earlier"}</B> and is still open</>;
    case "project.added": return <>{who} added you to <B>{n.projectName}</B></>;
    case "project.role": return <>{who} made you {d.role === "admin" ? "an admin" : "a member"} of <B>{n.projectName}</B></>;
  }
}

/** Swipe distance that dismisses a row. */
const SWIPE = 110;

export function NotificationRow({
  ref,
  n,
  index,
  onOpen,
  onRead,
  onRemove,
}: {
  ref?: Ref<HTMLLIElement>;
  n: NotificationItem;
  index: number;
  onOpen: () => void;
  onRead: (read: boolean) => void;
  onRemove: () => void;
}) {
  const still = useReducedMotion();
  const look = LOOK[n.type] ?? LOOK.assigned;
  const Icon = n.type === "status" && n.data.done ? CircleCheckBig : look.icon;
  const tint = n.type === "status" && n.data.done ? "#34d399" : look.tint;
  const x = useMotionValue(0);
  const behind = useTransform(x, [-SWIPE, -20, 20, SWIPE], [1, 0, 0, 1]);
  const dragged = useRef(false);
  const delay = Math.min(index, 12) * 0.045;

  return (
    <motion.li
      ref={ref}
      layout
      data-notification={n.id}
      data-unread={!n.read}
      initial={{ opacity: 0, x: -40, scale: 0.92, filter: "blur(6px)" }}
      animate={{ opacity: 1, x: 0, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, x: 120, scale: 0.85, rotate: 4, transition: { duration: 0.28, delay: Math.min(index, 8) * 0.03 } }}
      transition={{ type: "spring", stiffness: 340, damping: 27, delay }}
      className="relative"
    >
      <motion.span aria-hidden style={{ opacity: behind }} className="absolute inset-0 flex items-center justify-between rounded-2xl bg-red-500/15 px-5 text-red-300">
        <Trash2 size={18} />
        <Trash2 size={18} />
      </motion.span>
      <motion.div
        drag="x"
        dragSnapToOrigin
        dragDirectionLock
        dragElastic={0.5}
        dragConstraints={{ left: 0, right: 0 }}
        style={{ x }}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={(_, info) => {
          if (Math.abs(info.offset.x) > SWIPE) onRemove();
          setTimeout(() => (dragged.current = false), 0);
        }}
        whileHover={{ scale: 1.012 }}
        className={cn(
          "group relative flex touch-pan-y select-none items-start gap-3 overflow-hidden rounded-2xl border p-3 transition-colors duration-500",
          n.read ? "border-white/[0.05] bg-zinc-900 hover:bg-zinc-800/80" : "border-violet-400/25 bg-[color-mix(in_oklab,var(--color-violet-500)_12%,var(--color-zinc-900))]",
        )}
      >
        {!n.read && (
          <>
            <motion.span
              aria-hidden
              className="absolute inset-y-2 left-0 w-1 origin-center rounded-full bg-gradient-to-b from-violet-400 to-fuchsia-400"
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 18, delay: delay + 0.15 }}
            />
            {!still && (
              <motion.span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 w-24 -skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                initial={{ left: "-30%" }}
                animate={{ left: "130%" }}
                transition={{ duration: 0.9, delay: delay + 0.25, ease: "easeInOut" }}
              />
            )}
          </>
        )}
        <button
          type="button"
          onClick={() => !dragged.current && onOpen()}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-violet-400/60"
        >
          <span className="relative mt-0.5 shrink-0">
            {n.actorId ? (
              <Avatar name={n.actorName ?? "?"} userId={n.actorId} size={36} />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ color: tint, background: `color-mix(in oklab, ${tint} 18%, transparent)` }}>
                <motion.span className="flex" animate={still ? undefined : look.move} transition={{ duration: 0.8, delay: delay + 0.3, repeat: n.read ? 0 : Infinity, repeatDelay: 3.5 }}>
                  <Icon size={18} />
                </motion.span>
              </span>
            )}
            {n.actorId && (
              <motion.span
                className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-zinc-900 bg-zinc-900"
                style={{ color: tint }}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 14, delay: delay + 0.2 }}
              >
                <motion.span className="flex" animate={still ? undefined : look.move} transition={{ duration: 0.8, delay: delay + 0.5 }}>
                  <Icon size={12} strokeWidth={2.6} />
                </motion.span>
              </motion.span>
            )}
          </span>
          <span className="min-w-0 flex-1 text-sm leading-snug">
            <span className="block break-words text-zinc-400">
              <Sentence n={n} />
            </span>
            {n.data.excerpt && (
              <span className="mt-1.5 line-clamp-2 block break-words rounded-lg rounded-tl-sm bg-white/[0.05] px-2.5 py-1.5 text-[13px] text-zinc-300">{n.data.excerpt}</span>
            )}
            <span className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color(n.projectColor).hex }} />
              <span className="truncate">{n.projectName}</span>
              <span className="shrink-0">· {ago(n.at)}</span>
            </span>
          </span>
        </button>
        <span className="relative z-10 flex shrink-0 flex-col gap-1">
          <RowButton label={n.read ? "Mark as unread" : "Mark as read"} onClick={() => onRead(!n.read)}>
            {n.read ? <Mail size={14} /> : <MailOpen size={14} />}
          </RowButton>
          <RowButton label="Remove" onClick={onRemove}>
            <X size={14} />
          </RowButton>
        </span>
      </motion.div>
    </motion.li>
  );
}

function RowButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      whileHover={{ scale: 1.2, rotate: 8 }}
      whileTap={{ scale: 0.8 }}
      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-zinc-500 outline-none hover:bg-white/[0.08] hover:text-zinc-100 focus-visible:ring-2 focus-visible:ring-violet-400/60"
    >
      {children}
    </motion.button>
  );
}

