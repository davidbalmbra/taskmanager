"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Check, ChevronDown, Inbox, Paperclip } from "lucide-react";
import type { RequestItem } from "@/lib/request-pages-shared";
import { color } from "@/lib/colors";
import { formatBytes } from "@/lib/task-meta";
import { DueChip, PriorityIcon } from "@/components/tasks/bits";
import { spring } from "@/components/motion";
import { cn } from "@/components/ui";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
const dayTime = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One request: its status and a progress track. Opens to show every step, their own words and the history. */
export function RequestCard({ r, flash, delay }: { r: RequestItem; flash: boolean; delay: number }) {
  const [open, setOpen] = useState(false);
  const c = color(r.status.color).hex;
  return (
    <motion.li
      layout="position"
      data-request={r.id}
      data-flash={flash ? "" : undefined}
      initial={{ opacity: 0, y: 22, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: { ...spring, delay } }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
      whileHover={{ y: -2 }}
      className="relative rounded-2xl border border-white/[0.08] bg-white/[0.03] shadow-lg shadow-black/10 backdrop-blur-xl transition-colors hover:border-white/20"
    >
      <AnimatePresence>
        {flash && (
          <motion.span aria-hidden className="pointer-events-none absolute -inset-px rounded-2xl border-2" style={{ borderColor: c, boxShadow: `0 0 34px ${c}66` }} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.3, 1, 0.6] }} exit={{ opacity: 0 }} transition={{ duration: 1.6 }} />
        )}
      </AnimatePresence>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block w-full cursor-pointer rounded-2xl p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 sm:p-5">
        <span className="flex items-start gap-3">
          <span className="min-w-0 flex-1">
            <span className={cn("block break-words font-medium", r.done ? "text-zinc-300" : "text-white")}>{r.title}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
              <span suppressHydrationWarning>{r.done && r.completedAt ? `Done ${day(r.completedAt)}` : `Asked ${day(r.createdAt)}`}</span>
              {!r.done && <PriorityIcon p={r.priority} withLabel />}
              {!r.done && <span suppressHydrationWarning><DueChip due={r.dueDate} done={false} /></span>}
              {r.files.length > 0 && <span className="flex items-center gap-1"><Paperclip size={11} /> {r.files.length}</span>}
            </span>
          </span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={r.status.name}
              initial={{ opacity: 0, y: 10, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.8 }}
              transition={spring}
              className="inline-flex max-w-[45%] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
              style={{ background: `${c}24`, borderColor: `${c}40`, color: c }}
            >
              {r.done ? <Check size={12} strokeWidth={3} /> : <PulseDot c={c} still={r.waiting} />}
              <span className="truncate">{r.status.name}</span>
            </motion.span>
          </AnimatePresence>
          <motion.span animate={{ rotate: open ? 180 : 0 }} className="mt-1 shrink-0 text-zinc-500"><ChevronDown size={16} /></motion.span>
        </span>
        <Track r={r} open={open} delay={delay} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 280, damping: 32 }} className="overflow-hidden">
            <div className="space-y-4 border-t border-white/[0.06] px-4 pb-5 pt-4 sm:px-5">
              {r.details && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">{r.details}</p>}
              {r.files.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {r.files.map((f, i) => (
                    <li key={i} className="flex max-w-full items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-xs text-zinc-300">
                      <Paperclip size={12} className="shrink-0 text-zinc-500" /> <span className="truncate">{f.name}</span> <span className="shrink-0 text-zinc-500">{formatBytes(f.size)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <History r={r} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function PulseDot({ c, still }: { c: string; still: boolean }) {
  return (
    <span className="relative flex h-[7px] w-[7px] shrink-0">
      {!still && <motion.span className="absolute inset-0 rounded-full" style={{ background: c }} animate={{ scale: [1, 2.6], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }} />}
      <span className="relative h-full w-full rounded-full" style={{ background: c }} />
    </span>
  );
}

/** A segment per status: filled ones are behind, the current one shimmers until it's done. */
function Track({ r, open, delay }: { r: RequestItem; open: boolean; delay: number }) {
  const c = color(r.status.color).hex;
  return (
    <span className="mt-4 flex gap-1.5" role="img" aria-label={`Step ${r.step + 1} of ${r.steps.length}: ${r.status.name}`}>
      {r.steps.map((s, i) => {
        const reached = i <= r.step;
        const current = i === r.step && !r.done;
        return (
          <span key={i} className="min-w-0 flex-1">
            <span className="relative block h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
              <motion.span
                className="absolute inset-0 origin-left rounded-full"
                style={{ background: r.done ? c : `linear-gradient(90deg, ${color(s.color).hex}, ${c})` }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: reached ? 1 : 0 }}
                transition={{ duration: 0.45, delay: delay + 0.15 + (reached ? i : 0) * 0.14, ease: "easeOut" }}
              />
              {current && (
                <motion.span
                  className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                  initial={{ x: "-100%" }}
                  animate={{ x: "300%" }}
                  transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 0.8, ease: "easeInOut" }}
                />
              )}
            </span>
            <AnimatePresence initial={false}>
              {open && (
                <motion.span
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className={cn("block overflow-hidden text-[11px]", i === r.step ? "font-medium text-zinc-100" : reached ? "text-zinc-400" : "text-zinc-600")}
                >
                  <span className="block truncate pt-1.5">{s.name}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}

function History({ r }: { r: RequestItem }) {
  const items = [
    { key: "asked", at: r.createdAt, text: "You asked for this", c: "var(--color-violet-400)", icon: <Inbox size={11} /> },
    ...r.history.map((h) => ({ key: String(h.id), at: h.at, text: `Moved to ${h.to}`, c: color(h.color).hex, icon: h.done ? <Check size={11} strokeWidth={3} /> : null })),
  ].reverse();
  return (
    <ol className="relative space-y-3">
      <motion.span aria-hidden className="absolute bottom-2 left-[9px] top-2 w-px origin-top bg-white/10" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.5 }} />
      {items.map((h, i) => (
        <motion.li key={h.key} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.05 + Math.min(i, 8) * 0.05 }} className="relative flex items-center gap-3 text-sm">
          <span className="flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full text-zinc-950 ring-4 ring-zinc-950/40" style={{ background: h.c }}>{h.icon}</span>
          <span className="min-w-0 flex-1 text-zinc-300">{h.text}</span>
          <time suppressHydrationWarning dateTime={h.at} className="shrink-0 text-xs text-zinc-500">{dayTime(h.at)}</time>
        </motion.li>
      ))}
    </ol>
  );
}
