"use client";

import { AnimatePresence, motion } from "motion/react";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, PartyPopper } from "lucide-react";
import type { MyTask } from "@/lib/tasks";
import { toggleTaskDoneAction, updateTaskAction } from "@/app/actions/tasks";
import { Card, cn } from "@/components/ui";
import { gradient } from "@/lib/colors";
import { DoneCheck, DueChip, PriorityIcon, StatusDot, StatusPill, type StatusLite } from "./bits";
import { SubtaskRing } from "./subtask-ring";
import { SelectMenu } from "@/components/popover";

const COLLAPSED = 8;

type Bucket = "Overdue" | "Today" | "Next 7 days" | "Later" | "No due date";

function bucketOf(due: string | null): Bucket {
  if (!due) return "No due date";
  const [y, m, d] = due.split("-").map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86400000);
  if (days < 0) return "Overdue";
  if (days === 0) return "Today";
  if (days <= 7) return "Next 7 days";
  return "Later";
}

const BUCKET_TONE: Record<Bucket, string> = {
  Overdue: "text-red-300",
  Today: "text-amber-300",
  "Next 7 days": "text-zinc-300",
  Later: "text-zinc-400",
  "No due date": "text-zinc-500",
};

type Patch = { type: "remove"; id: string } | { type: "status"; id: string; statusId: number };

export function MyTasks({ tasks, statuses, projectIcons }: { tasks: MyTask[]; statuses: StatusLite[]; projectIcons: Record<string, ReactNode> }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [list, apply] = useOptimistic(tasks, (cur, p: Patch) =>
    p.type === "remove" ? cur.filter((t) => t.id !== p.id) : cur.map((t) => (t.id === p.id ? { ...t, statusId: p.statusId } : t)),
  );
  const byId = new Map(statuses.map((s) => [s.id, s]));

  const act = (patch: Patch, fn: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      apply(patch);
      const r = await fn();
      setError(r.error ?? null);
    });

  const visible = expanded ? list : list.slice(0, COLLAPSED);
  const buckets = visible.map((t) => bucketOf(t.dueDate));

  return (
    <Card className="overflow-hidden">
      {list.length === 0 ? (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center px-6 py-10 text-center">
          <motion.span animate={{ rotate: [0, -12, 12, -6, 0] }} transition={{ duration: 1.2, delay: 0.4 }} className="mb-3 text-violet-300">
            <PartyPopper />
          </motion.span>
          <p className="font-medium">You&apos;re all caught up</p>
          <p className="mt-1 text-sm text-zinc-400">Nothing open is assigned to you right now.</p>
        </motion.div>
      ) : (
        <ul>
          <AnimatePresence initial={false}>
            {visible.map((t, i) => {
              const b = buckets[i];
              const header = i === 0 || b !== buckets[i - 1];
              const status = t.statusId ? byId.get(t.statusId) : undefined;
              return (
                <motion.li
                  key={t.id}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i, 10) * 0.035 } }}
                  exit={{ opacity: 0, x: 40, height: 0, transition: { duration: 0.35 } }}
                >
                  {header && (
                    <div className={cn("flex items-center gap-2 border-b border-white/[0.04] bg-white/[0.02] px-4 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider", BUCKET_TONE[b])}>
                      {b === "Overdue" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />}
                      {b}
                    </div>
                  )}
                  <div
                    onClick={() => router.push(t.personal ? `/personal/${t.id}` : `/projects/${t.projectId}/${t.id}`)}
                    className="group flex cursor-pointer items-center gap-3 border-b border-white/[0.04] px-4 py-2.5 hover:bg-white/[0.03]"
                  >
                    <DoneCheck done={false} onToggle={() => act({ type: "remove", id: t.id }, () => toggleTaskDoneAction(t.id))} />
                    <PriorityIcon p={t.priority} />
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span className="min-w-0 truncate text-sm text-zinc-100">{t.title}</span>
                      {t.requesterName && <span className="min-w-0 max-w-[40%] shrink-[2] truncate text-xs text-zinc-500/80">Requested by {t.requesterName}</span>}
                    </span>
                    <Link
                      href={t.personal ? "/personal" : `/projects/${t.projectId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="hidden max-w-40 items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200 md:flex"
                    >
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-on-accent" style={{ background: gradient(t.projectColor) }}>
                        {projectIcons[t.projectId]}
                      </span>
                      <span className="truncate">{t.projectName}</span>
                    </Link>
                    {t.subtaskCount > 0 && <SubtaskRing done={t.subtaskDone} total={t.subtaskCount} />}
                    <DueChip due={t.dueDate} done={false} />
                    <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
                      <SelectMenu
                        label="Change status"
                        value={t.statusId ?? -1}
                        width={200}
                        align="end"
                        onChange={(statusId) => {
                          const done = byId.get(statusId)?.isDone;
                          act(done ? { type: "remove", id: t.id } : { type: "status", id: t.id, statusId }, () => updateTaskAction(t.id, { statusId }));
                        }}
                        options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))}
                      >
                        <StatusPill status={status} className="w-28 justify-start transition-[filter] hover:brightness-125" />
                      </SelectMenu>
                    </span>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      {list.length > COLLAPSED && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.03] hover:text-zinc-200"
        >
          {expanded ? "Show less" : `Show all ${list.length}`}
          <ChevronDown size={14} className={cn("transition-transform", expanded && "rotate-180")} />
        </button>
      )}
      {error && <p className="border-t border-white/[0.04] px-4 py-2 text-xs text-red-300">{error}</p>}
    </Card>
  );
}
