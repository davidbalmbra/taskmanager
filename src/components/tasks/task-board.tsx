"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import { LIVE_EVENT } from "@/components/live-updates";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, ListTodo, Minus, MessageSquare, Paperclip, LayoutTemplate, Plus, Repeat, Search, X } from "lucide-react";
import type { TaskListItem } from "@/lib/tasks";
import { PRIORITIES, PRIORITY_META, type Priority } from "@/lib/task-meta";
import { bulkDeleteTasksAction, bulkUpdateTasksAction, toggleTaskDoneAction, updateTaskAction } from "@/app/actions/tasks";
import { BulkBar, type BulkChange } from "./bulk-bar";
import { Button, Card, Input, cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { saveBoardFiltersAction, saveTaskViewAction } from "@/app/actions/prefs";
import { DEFAULT_BOARD_FILTERS, TASK_VIEWS, type BoardFilters, type TaskView } from "@/lib/prefs-shared";
import { FilterMenu } from "./filter-menu";
import { DoneCheck, DueChip, PriorityIcon, StatusDot, StatusPill, type MemberLite, type StatusLite } from "./bits";
import { SubtaskRing } from "./subtask-ring";
import { NewTaskModal } from "./new-task-modal";
import { clipboardFiles } from "./file-drop";
import { QuickAdd } from "./quick-add";
import { VIEWS, ViewSwitcher, type NewTaskDraft, type TaskPatch } from "./task-views";
import { RepeatsModal } from "./repeats-modal";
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
  /** The view this user last used for this list. */
  initialView?: TaskView;
};
type Patch = { id: string; removed?: boolean } & TaskPatch;

export function TaskBoard({ projectId, tasks, statuses, members, meId, basePath = `/projects/${projectId}`, personal = false, initialFilters, initialView = "list" }: Props) {
  const router = useRouter();
  const [, start] = useTransition();
  const [optimistic, apply] = useOptimistic(tasks, (list, patches: Patch | Patch[]) => {
    const byId = new Map((Array.isArray(patches) ? patches : [patches]).map((p) => [p.id, p]));
    return list.filter((t) => !byId.get(t.id)?.removed).map((t) => (byId.has(t.id) ? { ...t, ...byId.get(t.id), removed: undefined } : t));
  });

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
  const [view, setView] = useState<TaskView>(initialView);
  const [viewDir, setViewDir] = useState(1);
  const changeView = (v: TaskView) => {
    if (v === view) return;
    setViewDir(TASK_VIEWS.indexOf(v) > TASK_VIEWS.indexOf(view) ? 1 : -1);
    setView(v);
    setFlashes({}); // Old glows would play again in the new view.
    setPicked(new Set()); // Only the list has tick boxes.
    void saveTaskViewAction(personal ? "personal" : projectId, v);
  };
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [creating, setCreating] = useState<number | null | false>(false);
  // A screenshot or file pasted on the list (or into a quick-add box) opens New task with it attached.
  const [draft, setDraft] = useState<NewTaskDraft | null>(null);
  const startDraft = (d: NewTaskDraft) => {
    setDraft(d);
    setCreating(d.statusId ?? null);
  };
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      // Open dialogs (New task, the task drawer) handle their own pastes.
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const files = clipboardFiles(e);
      if (!files.length) return;
      e.preventDefault();
      startDraft({ files });
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);
  const [managing, setManaging] = useState<"repeats" | "templates" | false>(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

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

  /** Shows a change at once and saves it. If saving fails, the task goes back and a note says why. */
  const patchTask = (id: string, patch: TaskPatch) =>
    start(async () => {
      apply({ id, ...patch });
      const r = await updateTaskAction(id, patch);
      if (r.error) setBulkNote(r.error);
    });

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

  // ── Selecting several tasks to change at once ─────────────────────────
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [bulkBusy, startBulk] = useTransition();
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  // Only tasks still on screen count (others may have been filtered out or deleted).
  const visibleRows = groups.flatMap((g) => (collapsed[g.status.id] ? [] : g.items));
  // Tasks hidden by search, filters or "hide done" drop out, so nothing changes that you can't see.
  const selected = groups.flatMap((g) => g.items).filter((t) => picked.has(t.id));
  const selectedIds = selected.map((t) => t.id);
  // Forget picks that went out of view, so they don't come back selected later.
  if (selectedIds.length !== picked.size) setPicked(new Set(selectedIds));
  const setSel = (ids: Iterable<string>) => setPicked(new Set(ids));

  const pick = (id: string, shift: boolean) => {
    if (shift && anchor) {
      const order = visibleRows.map((t) => t.id);
      const a = order.indexOf(anchor);
      const b = order.indexOf(id);
      if (a >= 0 && b >= 0) {
        const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
        setSel(new Set([...picked, ...range]));
        return;
      }
    }
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
    setAnchor(id);
  };

  const pickGroup = (items: TaskListItem[]) => {
    const all = items.length > 0 && items.every((t) => picked.has(t.id));
    const next = new Set(picked);
    for (const t of items) {
      if (all) next.delete(t.id);
      else next.add(t.id);
    }
    setPicked(next);
  };

  useEffect(() => {
    if (picked.size === 0) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-popover], [role=dialog]")) setPicked(new Set());
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [picked.size]);

  const assignedCounts = selected.reduce<Record<number, number>>((m, t) => {
    for (const id of t.assigneeIds) m[id] = (m[id] ?? 0) + 1;
    return m;
  }, {});
  const allDone = selected.length > 0 && selected.every((t) => doneIds.has(t.statusId ?? -1));

  const report = (r: { error?: string; changed?: number; skipped?: number }, verb: string) => {
    if (r.error) setBulkNote(r.error);
    else if (r.skipped) setBulkNote(`${verb} ${r.changed}. ${r.skipped} couldn't be changed (you may not have permission).`);
    else setBulkNote(null);
  };

  const bulkChange = (c: BulkChange) =>
    startBulk(async () => {
      const ids = selectedIds;
      apply(
        selected.map((t) => {
          if ("statusId" in c) return { id: t.id, statusId: c.statusId };
          if ("done" in c) return { id: t.id, statusId: c.done ? firstDone : defaultId };
          if ("dueDate" in c) return { id: t.id, dueDate: c.dueDate };
          if ("priority" in c) return { id: t.id, priority: c.priority };
          if ("addAssignee" in c) return { id: t.id, assigneeIds: t.assigneeIds.includes(c.addAssignee) ? t.assigneeIds : [...t.assigneeIds, c.addAssignee] };
          if ("removeAssignee" in c) return { id: t.id, assigneeIds: t.assigneeIds.filter((a) => a !== c.removeAssignee) };
          return { id: t.id, assigneeIds: [] };
        }),
      );
      report(await bulkUpdateTasksAction({ ids, ...c }), "Updated");
    });

  const bulkDelete = () =>
    startBulk(async () => {
      const ids = selectedIds;
      apply(ids.map((id) => ({ id, removed: true })));
      setPicked(new Set());
      report(await bulkDeleteTasksAction(ids), "Deleted");
    });

  const ViewBody = VIEWS[view].Component;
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
        <Button variant="ghost" className="px-3" onClick={() => setManaging("repeats")} title="Repeating tasks" aria-label="Repeating tasks">
          <Repeat size={16} />
        </Button>
        <Button variant="ghost" className="px-3" onClick={() => setManaging("templates")} title="Templates" aria-label="Templates">
          <LayoutTemplate size={16} />
        </Button>
        <Button onClick={() => setCreating(null)}>
          <Plus size={16} /> New task
        </Button>
      </div>
      <AnimatePresence>
        {notice && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="status"
            onClick={() => setNotice(null)}
            className="-mt-2 mb-4 flex cursor-pointer items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/10 px-4 py-2 text-sm text-violet-100"
          >
            <Repeat size={14} /> {notice}
          </motion.p>
        )}
      </AnimatePresence>

      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 empty:hidden">
        {TASK_VIEWS.length > 1 && <ViewSwitcher value={view} onChange={changeView} />}
        {total > 0 && (
        <div className="flex min-w-48 flex-1 items-center gap-3">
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
      </div>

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
      {/* No initial={false} here: Motion would then skip every entrance inside the first view, confetti included. */}
      <AnimatePresence mode="wait" custom={viewDir}>
        <motion.div
          key={view}
          custom={viewDir}
          variants={{
            from: (d: number) => ({ opacity: 0, x: d * 48, filter: "blur(6px)" }),
            show: { opacity: 1, x: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } },
            to: (d: number) => ({ opacity: 0, x: d * -48, filter: "blur(6px)", transition: { duration: 0.14 } }),
          }}
          initial="from"
          animate="show"
          exit="to"
          transition={{ type: "spring", stiffness: 320, damping: 32 }}
        >
        {ViewBody ? (
          <ViewBody
            tasks={filtered}
            statuses={groups.map((g) => g.status)}
            allStatuses={statuses}
            members={members}
            personal={personal}
            meId={meId}
            projectId={projectId}
            filtersOn={Boolean(filtersOn)}
            flashes={flashes}
            onOpen={open}
            onToggle={toggle}
            onPatch={patchTask}
            onCreate={startDraft}
          />
        ) : (
        <LayoutGroup>
          <div className="space-y-4">
            {groups.map(({ status, items }) => (
              <Card key={status.id} className="overflow-hidden">
                <div className="group/head flex items-center gap-2.5 px-4 py-3">
                  {items.length > 0 && (
                    <SelectBox
                      state={items.every((t) => picked.has(t.id)) ? "all" : items.some((t) => picked.has(t.id)) ? "some" : "none"}
                      label={`Select all in ${status.name}`}
                      revealed={picked.size > 0}
                      onToggle={() => pickGroup(items)}
                    />
                  )}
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
                              selected={picked.has(t.id)}
                              selecting={picked.size > 0}
                              onSelect={(shift) => pick(t.id, shift)}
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
                      <QuickAdd projectId={projectId} status={status} onPasteFiles={(files, title) => startDraft({ files, statusId: status.id, title })} />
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
        )}
        </motion.div>
      </AnimatePresence>

      <BulkBar
        count={selected.length}
        statuses={statuses}
        members={members}
        assignedCounts={assignedCounts}
        allDone={allDone}
        personal={personal}
        busy={bulkBusy}
        onChange={bulkChange}
        onDelete={bulkDelete}
        onClear={() => setPicked(new Set())}
      />
      <AnimatePresence>
        {bulkNote && (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={() => setBulkNote(null)}
            className="mt-4 cursor-pointer rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-200"
          >
            {bulkNote}
          </motion.p>
        )}
      </AnimatePresence>
      {/* Room so the floating bar never covers the last row. */}
      {selected.length > 0 && <div className="h-20" />}

      <NewTaskModal
        open={creating !== false}
        onClose={() => {
          setCreating(false);
          setDraft(null);
        }}
        initialTitle={draft?.title}
        initialFiles={draft?.files}
        initialDueDate={draft?.dueDate}
        projectId={projectId}
        statuses={statuses}
        members={members}
        personal={personal}
        initialStatusId={creating || defaultId}
        // Stay on the list; the new row glows briefly so it is easy to spot.
        onCreated={(id) => setFlashes((f) => ({ ...f, [id]: Date.now() }))}
        onRepeatSaved={setNotice}
      />
      <RepeatsModal open={managing !== false} tab={managing || undefined} onClose={() => setManaging(false)} projectId={projectId} statuses={statuses} members={members} personal={personal} />
    </div>
  );
}

function TaskRow({
  task, status, statuses, members, done, onOpen, onToggle, onStatus, onPriority, onAssignees, flash, selected, selecting, onSelect,
}: {
  selected: boolean;
  /** Something is selected, so every row shows its box. */
  selecting: boolean;
  onSelect: (shift: boolean) => void;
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
      onClick={(e) => {
        // While picking tasks, a click (or Cmd/Ctrl/Shift-click) on the row selects instead of opening.
        if (selecting || e.metaKey || e.ctrlKey || e.shiftKey) {
          e.preventDefault();
          onSelect(e.shiftKey);
        } else onOpen();
      }}
      aria-selected={selected}
      className={cn(
        "group relative flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-white/[0.04] px-4 py-2.5 last:border-b-0 transition-colors",
        selected ? "bg-violet-500/[0.09] hover:bg-violet-500/[0.12]" : "hover:bg-white/[0.03]",
      )}
    >
      {selected && <motion.span layoutId={`sel-${task.id}`} aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-gradient-to-b from-violet-400 to-fuchsia-400" />}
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
      <SelectBox state={selected ? "all" : "none"} label={`Select ${task.title}`} revealed={selecting} onToggle={(shift) => onSelect(shift)} />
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
      <span className="flex min-w-0 flex-1 items-baseline gap-2 max-sm:basis-[calc(100%-6.25rem)]">
        <span className={cn("min-w-0 truncate text-sm transition-colors", done ? "text-zinc-500 line-through" : "text-zinc-100")}>{task.title}</span>
        {task.requesterName && <span className="min-w-0 max-w-[40%] shrink-[2] truncate text-xs text-zinc-500/80">Requested by {task.requesterName}</span>}
      </span>
      <span className="flex items-center gap-3 max-sm:w-full max-sm:justify-end">
      <span className="hidden items-center gap-3 text-xs text-zinc-500 sm:flex">
        {task.commentCount > 0 && <span className="flex items-center gap-1"><MessageSquare size={12} /> {task.commentCount}</span>}
        {task.attachmentCount > 0 && <span className="flex items-center gap-1"><Paperclip size={12} /> {task.attachmentCount}</span>}
      </span>
      {task.subtaskCount > 0 && <SubtaskRing done={task.subtaskDone} total={task.subtaskCount} />}
      {task.late && (
        <span title={done ? "Done after its day" : "Not done on its day"} className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
          Late
        </span>
      )}
      {task.repeats && <span title="Repeating task" aria-label="Repeating task" className="flex shrink-0 text-violet-300/80"><Repeat size={13} /></span>}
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

/**
 * A square tick box for picking tasks. It stays out of the way (shown on hover) until something
 * is selected, then shows on every row. Always shown on touch screens, which have no hover.
 */
function SelectBox({ state, label, revealed, onToggle }: { state: "all" | "some" | "none"; label: string; revealed: boolean; onToggle: (shift: boolean) => void }) {
  const on = state !== "none";
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={state === "all" ? true : state === "some" ? "mixed" : false}
      aria-label={label}
      whileTap={{ scale: 0.8 }}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(e.shiftKey);
      }}
      className={cn(
        "relative flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition-all",
        on
          ? "border-transparent bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent shadow-md shadow-violet-500/30"
          : revealed
            ? "border-white/40 hover:border-white/60"
            : "border-white/25 group-hover:border-white/45 group-hover/head:border-white/45 hover:!border-white/60",
      )}
    >
      <AnimatePresence initial={false}>
        {on && (
          <motion.span key={state} initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 22 }}>
            {state === "all" ? <Check size={12} strokeWidth={3.5} /> : <Minus size={12} strokeWidth={3.5} />}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
