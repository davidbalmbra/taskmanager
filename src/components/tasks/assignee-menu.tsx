"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { Check, ChevronDown, UserPlus, UserRound } from "lucide-react";
import { Avatar, cn, fieldTrigger } from "@/components/ui";
import { PopoverPanel, menuKeys, usePopover } from "@/components/popover";
import { AvatarStack, type MemberLite } from "./bits";

type Props = {
  members: MemberLite[];
  value: number[];
  onChange: (ids: number[]) => void;
  /** "compact" is the avatar-only trigger used on task rows; "field" shows names, for the drawer and new-task form. */
  variant?: "compact" | "field";
  /** Extra classes for the field trigger, e.g. "h-9" in the task drawer. */
  className?: string;
};

/**
 * Shows who is assigned and opens a list of project members to change it.
 * A plain click picks and closes. Holding Shift while clicking keeps the menu open to pick
 * several people; letting go of Shift then closes it.
 */
export function AssigneeMenu({ members, value, onChange, variant = "field", className }: Props) {
  const pop = usePopover({ width: 240, align: variant === "compact" ? "end" : "start" });
  const { setTrigger } = pop;
  const multi = useRef(false);
  const chosen = value.map((id) => members.find((m) => m.id === id)).filter(Boolean) as MemberLite[];
  const { open, close } = pop;

  useEffect(() => {
    if (!open) {
      multi.current = false;
      return;
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === "Shift" && multi.current) close(true);
    };
    const blur = () => {
      if (multi.current) close();
    };
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [open, close]);

  const pick = (id: number, shift: boolean) => {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
    if (shift) multi.current = true;
    else close(true);
  };

  return (
    <>
      <button
        ref={setTrigger}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          pop.setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={pop.open}
        aria-label={chosen.length ? `Assignees: ${chosen.map((m) => m.name).join(", ")}. Change` : "Assign someone"}
        title={chosen.length ? chosen.map((m) => m.name).join(", ") : "Unassigned"}
        className={cn(
          variant === "compact" ? "flex cursor-pointer items-center gap-2 rounded-full p-0.5 transition-colors hover:bg-white/[0.06]" : cn(fieldTrigger, "pl-2", className),
        )}
      >
        {chosen.length ? (
          <>
            <AvatarStack ids={value} members={members} size={22} />
            {variant === "field" && (
              <span className="min-w-0 flex-1 truncate text-zinc-200">{chosen.length === 1 ? chosen[0].name : `${chosen.length} people`}</span>
            )}
          </>
        ) : (
          <>
            <span
              className={cn(
                "flex items-center justify-center rounded-full border border-dashed border-white/20 text-zinc-500",
                "h-[22px] w-[22px] shrink-0",
              )}
            >
              {variant === "compact" ? <UserPlus size={11} /> : <UserRound size={12} />}
            </span>
            {variant === "field" && <span className="flex-1 text-zinc-500">Unassigned</span>}
          </>
        )}
        {variant === "field" && <ChevronDown size={15} className={cn("shrink-0 text-zinc-500 transition-transform", pop.open && "rotate-180")} />}
      </button>
      <PopoverPanel pop={pop} label="Assignees">
        <p className="border-b border-white/[0.06] px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Assign to
          <span className="ml-1.5 normal-case tracking-normal text-zinc-600">· hold Shift for several</span>
        </p>
        <List members={members} value={value} onPick={pick} />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange([]);
              close(true);
            }}
            className="w-full shrink-0 cursor-pointer border-t border-white/[0.06] px-3 py-2 text-left text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-white"
          >
            Clear all
          </button>
        )}
      </PopoverPanel>
    </>
  );
}

function List({ members, value, onPick }: { members: MemberLite[]; value: number[]; onPick: (id: number, shift: boolean) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>("[data-menu-item]")?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={list} className="min-h-0 flex-1 overflow-y-auto p-1" onKeyDown={menuKeys}>
      {members.map((m) => {
        const on = value.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={on}
            data-menu-item=""
            onClick={(e) => onPick(m.id, e.shiftKey)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08]",
              on ? "text-white" : "text-zinc-300",
            )}
          >
            <Avatar name={m.name} userId={m.id} size={24} />
            <span className="min-w-0 flex-1 truncate">{m.name}</span>
            <motion.span initial={false} animate={{ scale: on ? 1 : 0, opacity: on ? 1 : 0 }}>
              <Check size={14} className="text-violet-300" />
            </motion.span>
          </button>
        );
      })}
      {members.length === 0 && <p className="px-2 py-2 text-sm text-zinc-500">No members in this project yet.</p>}
    </div>
  );
}
