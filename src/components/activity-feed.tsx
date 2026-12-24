"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Activity } from "lucide-react";
import type { ActivityItem } from "@/lib/reports";
import { PRIORITY_META, type Priority } from "@/lib/task-meta";
import { color } from "@/lib/colors";
import { Avatar } from "./ui";

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function verb(a: ActivityItem) {
  const d = a.data as Record<string, string | string[] | null>;
  switch (a.type) {
    case "task.created": return "added";
    case "task.requested": return "requested";
    case "task.renamed": return "renamed";
    case "task.description": return "updated the description of";
    case "task.status": return <>moved to <b className="font-medium text-zinc-200">{d.to}</b></>;
    case "task.priority": return <>set {PRIORITY_META[d.to as Priority]?.label.toLowerCase() ?? d.to} priority on</>;
    case "task.start": return d.to ? "changed the start date of" : "removed the start date from";
    case "task.due": return d.to ? "changed the due date of" : "removed the due date from";
    case "task.assignees": return (d.added as string[])?.length ? <>assigned <b className="font-medium text-zinc-200">{(d.added as string[]).join(", ")}</b> to</> : "changed assignees on";
    case "task.attached": return "attached files to";
    case "task.detached": return "removed a file from";
    case "task.subtask.added": return (d.titles as string[])?.length > 1 ? "added subtasks to" : "added a subtask to";
    case "task.subtask.done": return <>ticked off <b className="font-medium text-zinc-200">{d.subtask}</b> in</>;
    case "task.subtask.reopened": return "reopened a subtask in";
    case "task.subtask.renamed": return "renamed a subtask in";
    case "task.subtask.removed": return "removed a subtask from";
    case "task.deleted": return "deleted";
    case "comment": return "commented on";
    default: return "updated";
  }
}

export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (!items.length)
    return (
      <div className="flex flex-col items-center py-10 text-center text-sm text-zinc-500">
        <Activity size={20} className="mb-2 text-zinc-600" />
        Nothing has happened yet.
      </div>
    );
  return (
    <ol className="space-y-1">
      <AnimatePresence initial={false}>
        {items.map((a, i) => {
          const href = a.taskId && a.type !== "task.deleted" ? (a.personal ? `/personal/${a.taskId}` : `/projects/${a.projectId}/${a.taskId}`) : null;
          // People without a login (request pages) have no actor, so their name comes with the entry.
          const actor = a.actor ?? (typeof a.data.by === "string" ? a.data.by : null);
          const body = (
            <>
              <Avatar name={actor ?? "?"} userId={a.actorId} size={26} />
              <div className="min-w-0 flex-1 text-sm leading-snug">
                <p className="text-zinc-400">
                  <b className="font-medium text-zinc-100">{actor?.split(" ")[0] ?? "Someone"}</b> {verb(a)}{" "}
                  <span className="text-zinc-100">“{a.taskTitle ?? "a task"}”</span>
                </p>
                <p suppressHydrationWarning className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: color(a.projectColor).hex }} />
                  {a.projectName} · {ago(a.at)}
                </p>
              </div>
            </>
          );
          return (
            <motion.li
              key={a.id}
              layout
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 28, delay: Math.min(i, 10) * 0.04 }}
            >
              {href ? (
                <Link href={href} className="flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.04]">{body}</Link>
              ) : (
                <div className="flex items-start gap-3 px-2 py-2">{body}</div>
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}
