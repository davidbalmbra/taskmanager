"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { LIVE_EVENT } from "@/components/live-updates";
import { useRouter } from "next/navigation";
import { ChevronRight, ListTodo, MessageSquare, Paperclip, Plus, Search, X } from "lucide-react";
import type { TaskListItem } from "@/lib/tasks";
import { PRIORITIES, PRIORITY_META, type Priority } from "@/lib/task-meta";
import { createTaskAction, toggleTaskDoneAction, updateTaskAction } from "@/app/actions/tasks";
import { Button, Card, Input, cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { saveBoardFiltersAction } from "@/app/actions/prefs";
import { DEFAULT_BOARD_FILTERS, type BoardFilters } from "@/lib/prefs-shared";
import { FilterMenu } from "./filter-menu";
import { Spinner } from "@/components/motion";
import { DoneCheck, DueChip, PriorityIcon, StatusDot, StatusPill, type MemberLite, type StatusLite } from "./bits";
import { NewTaskModal } from "./new-task-modal";
import { AssigneeMenu } from "./assignee-menu";

type Props = {
  projectId: string;
  tasks: TaskListItem[];
  statuses: StatusLite[];
  members: MemberLite[];
  meId: number;
  /** Where task links live; defaults to /projects/{id}. */
  basePath?: string;
  /** A personal list: no assignees anywhere. */
  personal?: boolean;
  /** This user's saved filters for this list. */
  initialFilters?: BoardFilters | null;
};
type Patch = { id: string } & Partial<Pick<TaskListItem, "statusId" | "priority" | "assigneeIds">>;

export function TaskBoard({ projectId, tasks, statuses, members, meId, basePath = `/projects/${projectId}`, personal = false, initialFilters }: Props) {
  const router = useRouter();
  const [, start] = useTransition();
  const [optimistic, apply] = useOptimistic(tasks, (list, p: Patch) => list.map((t) => (t.id === p.id ? { ...t, ...p } : t)));

  // Rows someone else just changed get a short glow.
  const [flashes, setFlashes] = useState<Record<string, number>>({});
  useEffect(() => {
    const on = (ev: Event) => {
      const e = (ev as CustomEvent<{ taskId?: string; actorId: number }>).detail;
      if (e.taskId && e.actorId !== meId) setFlashes((f) => ({ ...f, [e.taskId!]: Date.now() }));
    };
    window.addEventListener(LIVE_EVENT, on);
    return () => window.removeEventListener(LIVE_EVENT, on);
  }, [meId]);

  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<BoardFilters>(initialFilters ?? DEFAULT_BOARD_FILTERS);
  const { who, priority, showDone } = filters;
  // Remember the filters for this user and list, so they come back next visit.
  const changeFilters = (f: BoardFilters) => {
    setFilters(f);
    void saveBoardFiltersAction(personal ? "personal" : projectId, f);
  };
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [creating, setCreating] = useState<number | null | false>(false);

  const doneIds = new Set(statuses.filter((s) => s.isDone).map((s) => s.id));
  const defaultId = statuses.find((s) => s.isDefault)?.id ?? statuses.find((s) => !s.isDone)?.id ?? null;
  const firstDone = statuses.find((s) => s.isDone)?.id ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return optimistic
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .filter((t) => who === "any" || (who === "me" ? t.assigneeIds.includes(meId) : who === "none" ? t.assigneeIds.length === 0 : t.assigneeIds.includes(Number(who))))
      .filter((t) => priority === "any" || t.priority === priority)
      .sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  }, [optimistic, query, who, priority, meId]);

  const groups = statuses
    .filter((s) => showDone || !s.isDone)
    .map((s) => ({ status: s, items: filtered.filter((t) => t.statusId === s.id) }));
  const orphans = filtered.filter((t) => !statuses.some((s) => s.id === t.statusId));

  const open = (id: string) => router.push(`${basePath}/${id}`, { scroll: false });

  const setStatus = (id: string, statusId: number) =>
    start(async () => {
      apply({ id, statusId });
      await updateTaskAction(id, { statusId });
    });

  const setTaskPriority = (id: string, priority: Priority) =>
    start(async () => {
      apply({ id, priority });
      await updateTaskAction(id, { priority });
    });

  const setAssignees = (id: string, assigneeIds: number[]) =>
    start(async () => {
      apply({ id, assigneeIds });
      await updateTaskAction(id, { assigneeIds });
    });

  const toggle = (t: TaskListItem) =>
    start(async () => {
      apply({ id: t.id, statusId: doneIds.has(t.statusId ?? -1) ? defaultId : firstDone });
      await toggleTaskDoneAction(t.id);
    });

  const filtersOn = query || who !== "any" || priority !== "any";
  const total = optimistic.length;
  const doneCount = optimistic.filter((t) => doneIds.has(t.statusId ?? -1)).length;

  return (
    <div>
      {/* Toolbar */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks…" className="pl-9" aria-label="Search tasks" />
        </div>
        <FilterMenu value={filters} onChange={changeFilters} members={members} personal={personal} />
        {query && (
          <Button variant="ghost" onClick={() => setQuery("")} aria-label="Clear search">
            <X size={14} />
          </Button>
        )}
        <Button onClick={() => setCreating(null)}>
          <Plus size={16} /> New task
        </Button>
      </div>

      {total > 0 && (
        <div className="mb-5 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
              initial={{ width: 0 }}
              animate={{ width: `${(doneCount / total) * 100}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </div>
          <span className="text-xs tabular-nums text-zinc-400">{doneCount}/{total} done</span>
        </div>
      )}

      {total === 0 && (
        <Card className="mb-4 flex items-center gap-4 p-5">
          <motion.div animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
            <ListTodo className="text-violet-300" size={26} />
          </motion.div>
          <div className="flex-1">
            <p className="font-medium">No tasks yet</p>
            <p className="text-sm text-zinc-400">Type into any list below and press Enter, or create one with all the details.</p>
          </div>
          <Button onClick={() => setCreating(null)}><Plus size={16} /> New task</Button>
        </Card>
      )}
        <LayoutGroup>
          <div className="space-y-4">
            {groups.map(({ status, items }) => (
              <Card key={status.id} className="overflow-hidden">
                <div className="flex items-center gap-2.5 px-4 py-3">
                  <button
                    onClick={() => setCollapsed((c) => ({ ...c, [status.id]: !c[status.id] }))}
                    className="flex flex-1 cursor-pointer items-center gap-2.5 text-left"
                  >
                    <motion.span animate={{ rotate: collapsed[status.id] ? 0 : 90 }} className="text-zinc-500"><ChevronRight size={15} /></motion.span>
                    <StatusDot c={status.color} />
                    <span className="text-sm font-semibold">{status.name}</span>
                    <span className="rounded-full bg-white/[0.06] px-2 text-xs tabular-nums text-zinc-400">{items.length}</span>
                  </button>
                  <button onClick={() => setCreating(status.id)} className="cursor-pointer rounded-lg p-1 text-zinc-500 hover:bg-white/5 hover:text-white" title={`New task in ${status.name}`}>
                    <Plus size={15} />
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {!collapsed[status.id] && (
                    <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                      <ul className="border-t border-white/[0.05]">
                        <AnimatePresence initial={false} mode="popLayout">
                          {items.map((t) => (
                            <TaskRow
                              key={t.id}
                              task={t}
                              status={status}
                              statuses={statuses}
                              members={personal ? [] : members}
                              done={status.isDone}
                              flash={flashes[t.id]}
                              onOpen={() => open(t.id)}
                              onToggle={() => toggle(t)}
                              onStatus={(sid) => setStatus(t.id, sid)}
                              onPriority={(p) => setTaskPriority(t.id, p)}
                              onAssignees={personal ? undefined : (ids) => setAssignees(t.id, ids)}
                            />
                          ))}
                        </AnimatePresence>
                        {items.length === 0 && <li className="px-4 py-3 text-xs text-zinc-600">{filtersOn ? "No matching tasks" : "Nothing here"}</li>}
                      </ul>
                      <QuickAdd projectId={projectId} status={status} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </Card>
            ))}
            {orphans.length > 0 && (
              <Card className="p-4 text-sm text-zinc-400">{orphans.length} task(s) have no status. Open one to give it a status.</Card>
            )}
          </div>
        </LayoutGroup>

      <NewTaskModal
        open={creating !== false}
        onClose={() => setCreating(false)}
        projectId={projectId}
        statuses={statuses}
        members={members}
        personal={personal}
        initialStatusId={creating || defaultId}
        onCreated={(id) => open(id)}
      />
    </div>
  );
}

function TaskRow({
  task, status, statuses, members, done, onOpen, onToggle, onStatus, onPriority, onAssignees, flash,
}: {
  onPriority: (p: Priority) => void;
  /** Absent on personal lists, which have no assignees. */
  onAssignees?: (ids: number[]) => void;
  flash?: number;
  task: TaskListItem;
  status: StatusLite;
  statuses: StatusLite[];
  members: MemberLite[];
  done: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onStatus: (id: number) => void;
}) {
  return (
    <motion.li
      layout
      layoutId={`task-${task.id}`}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 400, damping: 34 }}
      onClick={onOpen}
      className="group relative flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-white/[0.04] px-4 py-2.5 last:border-b-0 hover:bg-white/[0.03]"
    >
      {flash && (
        <motion.span
          key={flash}
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-violet-500/25 via-fuchsia-500/15 to-transparent"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 2.2, ease: "easeOut" }}
        />
      )}
      <DoneCheck done={done} onToggle={onToggle} statusColor={done ? status.color : undefined} />
      <span className="flex shrink-0" onClick={(e) => e.stopPropagation()}>
        <SelectMenu
          label="Change priority"
          title={`${PRIORITY_META[task.priority].label} priority`}
          value={task.priority}
          onChange={onPriority}
          width={180}
          className="rounded-md p-0.5 transition-colors hover:bg-white/[0.08]"
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon p={p} /> }))}
        >
          <PriorityIcon p={task.priority} />
        </SelectMenu>
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-sm transition-colors max-sm:basis-[calc(100%-4.5rem)]", done ? "text-zinc-500 line-through" : "text-zinc-100")}>{task.title}</span>
      <span className="flex items-center gap-3 max-sm:w-full max-sm:justify-end">
      <span className="hidden items-center gap-3 text-xs text-zinc-500 sm:flex">
        {task.commentCount > 0 && <span className="flex items-center gap-1"><MessageSquare size={12} /> {task.commentCount}</span>}
        {task.attachmentCount > 0 && <span className="flex items-center gap-1"><Paperclip size={12} /> {task.attachmentCount}</span>}
      </span>
      <DueChip due={task.dueDate} done={done} />
      {onAssignees && <span className="shrink-0" onClick={(e) => e.stopPropagation()}><AssigneeMenu variant="compact" members={members} value={task.assigneeIds} onChange={onAssignees} /></span>}
      <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
        <SelectMenu
          label="Change status"
          value={task.statusId ?? -1}
          onChange={onStatus}
          width={200}
          align="end"
          options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))}
        >
          <StatusPill status={status} className="w-24 justify-start sm:w-28 transition-[filter] hover:brightness-125" />
        </SelectMenu>
      </span>
      </span>
    </motion.li>
  );
}

/** Type a title, press Enter: the task is created in this status and the field clears, ready for the next one. */
function QuickAdd({ projectId, status }: { projectId: string; status: StatusLite }) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLInputElement>(null);

  const add = () => {
    const t = title.trim();
    if (!t) return;
    setTitle("");
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("projectId", String(projectId));
      fd.set("title", t);
      fd.set("statusId", String(status.id));
      const r = await createTaskAction(fd);
      if (r.error) {
        setError(r.error);
        setTitle((cur) => cur || t);
      }
    });
  };

  return (
    <div className="border-t border-white/[0.05]">
      <label className="flex cursor-text items-center gap-3 px-4 py-2 text-zinc-500 focus-within:text-zinc-300">
        {pending ? <Spinner /> : <Plus size={15} className="shrink-0" />}
        <input
          ref={ref}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            } else if (e.key === "Escape") {
              setTitle("");
              ref.current?.blur();
            }
          }}
          maxLength={200}
          placeholder={`Add a task to ${status.name}…`}
          aria-label={`Quick add to ${status.name}`}
          className="min-w-0 flex-1 bg-transparent py-1 text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
        />
        {title.trim() && <span className="hidden text-[11px] text-zinc-500 sm:block">Enter to add</span>}
      </label>
      {error && <p className="px-4 pb-2 text-xs text-red-300">{error}</p>}
    </div>
  );
}
