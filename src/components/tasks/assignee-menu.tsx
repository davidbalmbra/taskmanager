"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, UserPlus, UserRound } from "lucide-react";
import { Avatar, cn } from "@/components/ui";
import { AvatarStack, type MemberLite } from "./bits";

const noop = () => () => {};

type Props = {
  members: MemberLite[];
  value: number[];
  onChange: (ids: number[]) => void;
  /** "compact" is the avatar-only trigger used on task rows; "field" shows names, for the drawer and new-task form. */
  variant?: "compact" | "field";
};

/**
 * Shows who is assigned and opens a checklist of project members to change it.
 * The menu is portalled to <body> so it isn't clipped by scrolling or collapsing containers.
 */
export function AssigneeMenu({ members, value, onChange, variant = "field" }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const chosen = value.map((id) => members.find((m) => m.id === id)).filter(Boolean) as MemberLite[];

  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const place = () => {
      const r = trigger.current!.getBoundingClientRect();
      const width = 240;
      const height = Math.min(320, 52 + members.length * 40);
      const up = r.bottom + height + 8 > window.innerHeight && r.top > height + 8;
      setPos({
        top: up ? r.top - height - 6 : r.bottom + 6,
        left: Math.max(8, Math.min(window.innerWidth - width - 8, variant === "compact" ? r.right - width : r.left)),
        up,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, members.length, variant]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !trigger.current?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);

  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={chosen.length ? `Assignees: ${chosen.map((m) => m.name).join(", ")}. Change` : "Assign someone"}
        title={chosen.length ? chosen.map((m) => m.name).join(", ") : "Unassigned"}
        className={cn(
          "flex cursor-pointer items-center gap-2 rounded-full transition-colors",
          variant === "compact"
            ? "p-0.5 hover:bg-white/[0.06]"
            : "min-h-8 border border-white/10 py-0.5 pl-0.5 pr-3 text-sm hover:border-white/20",
        )}
      >
        {chosen.length ? (
          <>
            <AvatarStack ids={value} members={members} size={variant === "compact" ? 22 : 24} />
            {variant === "field" && (
              <span className="truncate text-zinc-200">
                {chosen.length === 1 ? chosen[0].name : `${chosen.length} people`}
              </span>
            )}
          </>
        ) : (
          <>
            <span
              className={cn(
                "flex items-center justify-center rounded-full border border-dashed border-white/20 text-zinc-500",
                variant === "compact" ? "h-[22px] w-[22px]" : "h-6 w-6",
              )}
            >
              {variant === "compact" ? <UserPlus size={11} /> : <UserRound size={12} />}
            </span>
            {variant === "field" && <span className="text-zinc-500">Unassigned</span>}
          </>
        )}
      </button>
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menu}
                role="menu"
                aria-label="Assignees"
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.95, y: pos.up ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 500, damping: 32 }}
                style={{ top: pos.top, left: pos.left, transformOrigin: pos.up ? "bottom" : "top" }}
                className="fixed z-[200] w-60 overflow-hidden rounded-xl border border-white/10 bg-zinc-900/95 shadow-2xl shadow-black/50 backdrop-blur-xl"
              >
                <p className="border-b border-white/[0.06] px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Assign to</p>
                <div className="max-h-64 overflow-y-auto p-1">
                  {members.map((m) => {
                    const on = value.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={on}
                        onClick={() => toggle(m.id)}
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-white/[0.06]",
                          on ? "text-white" : "text-zinc-300",
                        )}
                      >
                        <Avatar name={m.name} size={24} />
                        <span className="min-w-0 flex-1 truncate">{m.name}</span>
                        <motion.span initial={false} animate={{ scale: on ? 1 : 0, opacity: on ? 1 : 0 }}>
                          <Check size={14} className="text-violet-300" />
                        </motion.span>
                      </button>
                    );
                  })}
                  {members.length === 0 && <p className="px-2 py-2 text-sm text-zinc-500">No members in this project yet.</p>}
                </div>
                {value.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="w-full cursor-pointer border-t border-white/[0.06] px-3 py-2 text-left text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-white"
                  >
                    Clear all
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
