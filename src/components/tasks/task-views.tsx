"use client";

import { motion } from "motion/react";
import type { ComponentType } from "react";
import { CalendarDays, ChartGantt, Columns3, List, type LucideIcon } from "lucide-react";
import type { TaskListItem } from "@/lib/tasks";
import { TASK_VIEWS, type TaskView } from "@/lib/prefs-shared";
import { cn } from "@/components/ui";
import type { MemberLite, StatusLite } from "./bits";
import { CalendarView } from "./calendar-view";
import { KanbanBoard } from "./kanban-board";
import { TimelineView } from "./timeline-view";

/** Fields a view can change on a task. */
export type TaskPatch = Partial<Pick<TaskListItem, "statusId" | "priority" | "assigneeIds" | "startDate" | "dueDate">>;

/** What New task starts with when it is opened from a view, a paste or a quick-add box. */
export type NewTaskDraft = { statusId?: number; dueDate?: string; title?: string; files?: File[] };

/** What TaskBoard hands to every view. It keeps the data, search, filters, saving and dialogs. */
export type TaskViewProps = {
  /** Already searched, filtered and sorted. May still hold tasks whose status is hidden. */
  tasks: TaskListItem[];
  /** The statuses to show: done ones are left out when "Hide done" is on. */
  statuses: StatusLite[];
  allStatuses: StatusLite[];
  members: MemberLite[];
  /** A personal list has no assignees. */
  personal: boolean;
  meId: number;
  projectId: string;
  /** A search or filter is on, so an empty view may just mean "no matches". */
  filtersOn: boolean;
  /** Task id to the time it was last created or changed by someone else, for a short glow. */
  flashes: Record<string, number>;
  onOpen: (id: string) => void;
  onToggle: (task: TaskListItem) => void;
  /** Shows the change at once and saves it. */
  onPatch: (id: string, patch: TaskPatch) => void;
  /** Opens New task with these fields filled in. */
  onCreate: (draft: NewTaskDraft) => void;
};

/** One entry per view in TASK_VIEWS. The list has no Component: TaskBoard draws it itself. */
export const VIEWS: Record<TaskView, { label: string; icon: LucideIcon; Component?: ComponentType<TaskViewProps> }> = {
  list: { label: "List", icon: List },
  board: { label: "Board", icon: Columns3, Component: KanbanBoard },
  calendar: { label: "Calendar", icon: CalendarDays, Component: CalendarView },
  timeline: { label: "Timeline", icon: ChartGantt, Component: TimelineView },
};

export function ViewSwitcher({ value, onChange }: { value: TaskView; onChange: (v: TaskView) => void }) {
  return (
    <div role="group" aria-label="View" className="flex rounded-xl border border-white/10 bg-white/[0.04] p-1">
      {TASK_VIEWS.map((v) => {
        const { label, icon: Icon } = VIEWS[v];
        const on = v === value;
        return (
          <motion.button
            key={v}
            type="button"
            aria-pressed={on}
            aria-label={`${label} view`}
            title={`${label} view`}
            whileTap={{ scale: 0.93 }}
            onClick={() => onChange(v)}
            className={cn("relative flex h-8 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors", on ? "text-on-accent" : "text-zinc-400 hover:text-white")}
          >
            {on && (
              <motion.span
                layoutId="task-view-pill"
                aria-hidden
                className="absolute inset-0 rounded-lg bg-gradient-to-r from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/25"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <motion.span
              className="relative flex"
              initial={false}
              animate={on ? { rotate: [0, -14, 10, 0], scale: [1, 1.25, 1] } : { rotate: 0, scale: 1 }}
              transition={{ duration: 0.45 }}
            >
              <Icon size={15} />
            </motion.span>
            <span className={cn("relative", !on && "max-sm:hidden")}>{label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
