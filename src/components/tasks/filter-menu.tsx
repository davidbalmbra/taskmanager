"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Flag, SlidersHorizontal, UserRound, Users, UserX } from "lucide-react";
import { Avatar, cn } from "@/components/ui";
import { OptionList, PopoverPanel, menuKeys, usePopover, type Option } from "@/components/popover";
import { PRIORITIES, PRIORITY_META } from "@/lib/task-meta";
import { DEFAULT_BOARD_FILTERS, type BoardFilters } from "@/lib/prefs-shared";
import { PriorityIcon, type MemberLite } from "./bits";

type View = "root" | "who" | "priority";

/**
 * One "Filters" button holding the assignee and priority filters (each a sub-menu) and the
 * "Hide done" switch, so the toolbar stays small.
 */
export function FilterMenu({
  value,
  onChange,
  members,
  personal,
}: {
  value: BoardFilters;
  onChange: (f: BoardFilters) => void;
  members: MemberLite[];
  personal?: boolean;
}) {
  const pop = usePopover({ width: 264, align: "end", maxHeight: 380 });
  const { setTrigger } = pop;
  const [view, setView] = useState<View>("root");
  const [dir, setDir] = useState(1);
  const go = (v: View) => {
    setDir(v === "root" ? -1 : 1);
    setView(v);
  };

  const whoOptions: Option<string>[] = [
    { value: "any", label: "Anyone", icon: <Users size={14} className="text-zinc-400" /> },
    { value: "me", label: "Assigned to me", icon: <UserRound size={14} className="text-zinc-400" /> },
    { value: "none", label: "Unassigned", icon: <UserX size={14} className="text-zinc-400" /> },
    ...members.map((m) => ({ value: String(m.id), label: m.name, icon: <Avatar name={m.name} userId={m.id} size={18} /> })),
  ];
  const priorityOptions: Option<string>[] = [
    { value: "any", label: "Any priority", icon: <Flag size={14} className="text-zinc-400" /> },
    ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon p={p} /> })),
  ];
  const whoLabel = whoOptions.find((o) => o.value === value.who)?.label ?? "Anyone";
  const priorityLabel = priorityOptions.find((o) => o.value === value.priority)?.label ?? "Any priority";

  const active = (!personal && value.who !== "any" ? 1 : 0) + (value.priority !== "any" ? 1 : 0) + (value.showDone ? 0 : 1);

  return (
    <>
      <button
        ref={setTrigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={pop.open}
        aria-label={active ? `Filters, ${active} on` : "Filters"}
        onClick={() => {
          setView("root");
          pop.setOpen((o) => !o);
        }}
        className={cn(
          "flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm transition-colors",
          active ? "border-violet-400/40 bg-violet-500/10 text-white" : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/20 hover:text-white",
        )}
      >
        <SlidersHorizontal size={15} />
        <span>Filters</span>
        <AnimatePresence>
          {active > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-500 px-1.5 text-[11px] font-semibold leading-none text-on-accent"
            >
              {active}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <PopoverPanel pop={pop} label="Filters">
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={view}
              custom={dir}
              initial={{ x: dir * 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: dir * -40, opacity: 0 }}
              transition={{ type: "spring", stiffness: 520, damping: 40 }}
              className="flex max-h-[378px] flex-col"
            >
              {view === "root" ? (
                <Root
                  personal={personal}
                  whoLabel={whoLabel}
                  priorityLabel={priorityLabel}
                  value={value}
                  onChange={onChange}
                  go={go}
                  active={active}
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => go("root")}
                    className="flex shrink-0 cursor-pointer items-center gap-1.5 border-b border-white/[0.06] px-2.5 py-2 text-xs font-medium text-zinc-400 hover:text-white"
                  >
                    <ChevronLeft size={14} /> {view === "who" ? "Assignee" : "Priority"}
                  </button>
                  <OptionList
                    options={view === "who" ? whoOptions : priorityOptions}
                    value={view === "who" ? value.who : value.priority}
                    onPick={(v) => {
                      onChange(view === "who" ? { ...value, who: v } : { ...value, priority: v as BoardFilters["priority"] });
                      go("root");
                    }}
                  />
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </PopoverPanel>
    </>
  );
}

function Root({
  personal,
  whoLabel,
  priorityLabel,
  value,
  onChange,
  go,
  active,
}: {
  personal?: boolean;
  whoLabel: string;
  priorityLabel: string;
  value: BoardFilters;
  onChange: (f: BoardFilters) => void;
  go: (v: View) => void;
  active: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-menu-item]")?.focus({ preventScroll: true });
  }, []);
  const row =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-200 outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08]";
  return (
    <div ref={ref} className="p-1" onKeyDown={menuKeys}>
      {!personal && (
        <button type="button" role="menuitem" data-menu-item="" className={row} onClick={() => go("who")} onKeyDown={(e) => e.key === "ArrowRight" && go("who")}>
          <Users size={14} className="shrink-0 text-zinc-400" />
          <span className="flex-1">Assignee</span>
          <span className={cn("max-w-28 truncate text-xs", value.who !== "any" ? "text-violet-300" : "text-zinc-500")}>{whoLabel}</span>
          <ChevronRight size={14} className="shrink-0 text-zinc-500" />
        </button>
      )}
      <button type="button" role="menuitem" data-menu-item="" className={row} onClick={() => go("priority")} onKeyDown={(e) => e.key === "ArrowRight" && go("priority")}>
        <Flag size={14} className="shrink-0 text-zinc-400" />
        <span className="flex-1">Priority</span>
        <span className={cn("max-w-28 truncate text-xs", value.priority !== "any" ? "text-violet-300" : "text-zinc-500")}>{priorityLabel}</span>
        <ChevronRight size={14} className="shrink-0 text-zinc-500" />
      </button>
      <div className="my-1 h-px bg-white/[0.06]" />
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={!value.showDone}
        data-menu-item=""
        className={row}
        onClick={() => onChange({ ...value, showDone: !value.showDone })}
      >
        <Eye size={14} className="shrink-0 text-zinc-400" />
        <span className="flex-1">Hide done</span>
        <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", value.showDone ? "bg-white/10" : "bg-violet-500")}>
          <motion.span
            initial={false}
            animate={{ x: value.showDone ? 2 : 18 }}
            transition={{ type: "spring", stiffness: 600, damping: 35 }}
            className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow"
          />
        </span>
      </button>
      {active > 0 && (
        <>
          <div className="my-1 h-px bg-white/[0.06]" />
          <button type="button" role="menuitem" data-menu-item="" className={cn(row, "text-xs text-zinc-400")} onClick={() => onChange(DEFAULT_BOARD_FILTERS)}>
            Reset filters
          </button>
        </>
      )}
    </div>
  );
}
