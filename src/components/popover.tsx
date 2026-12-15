"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "./ui";

const noop = () => () => {};

/**
 * Open/close state and placement for a menu anchored to a trigger. Menus render in a portal on
 * <body> so overflow-hidden cards can't clip them. Clicks inside any element marked
 * [data-popover] count as inside, so a menu opened from another menu doesn't close its parent.
 */
export function usePopover({ width = 240, align = "start", maxHeight = 320 }: { width?: number; align?: "start" | "end"; maxHeight?: number } = {}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  // Elements are kept in state (callback refs) rather than refs, so they can be read while rendering.
  const [triggerEl, trigger] = useState<HTMLButtonElement | null>(null);
  const [panelEl, panel] = useState<HTMLDivElement | null>(null);
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  const close = useCallback((focusTrigger = false) => {
    setOpen(false);
    if (focusTrigger) triggerEl?.focus();
  }, [triggerEl]);

  useLayoutEffect(() => {
    if (!open || !triggerEl) return;
    const place = () => {
      const r = triggerEl.getBoundingClientRect();
      const h = Math.min(maxHeight, panelEl?.offsetHeight ?? maxHeight);
      const up = r.bottom + h + 8 > window.innerHeight && r.top > h + 8;
      const left = align === "end" ? r.right - width : r.left;
      setPos({ top: up ? r.top - h - 6 : r.bottom + 6, left: Math.max(8, Math.min(window.innerWidth - width - 8, left)), up });
    };
    place();
    const raf = requestAnimationFrame(place); // again once the panel has its real height
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, width, align, maxHeight, triggerEl, panelEl]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (triggerEl?.contains(t) || t.closest?.("[data-popover]")) return;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(true);
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, close, triggerEl]);

  return { open, setOpen, close, pos, setTrigger: trigger, setPanel: panel, mounted, width, maxHeight };
}

type Pop = ReturnType<typeof usePopover>;

export function PopoverPanel({ pop, label, children, className }: { pop: Pop; label: string; children: ReactNode; className?: string }) {
  const { mounted, open, pos, width, maxHeight, setPanel } = pop;
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={setPanel}
          data-popover=""
          role="menu"
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, scale: 0.95, y: pos?.up ? 6 : -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.12 } }}
          transition={{ type: "spring", stiffness: 500, damping: 32 }}
          style={{
            top: pos?.top ?? -9999,
            left: pos?.left ?? -9999,
            width: width,
            maxHeight: maxHeight,
            transformOrigin: pos?.up ? "bottom" : "top",
          }}
          className={cn(
            "fixed z-[200] flex flex-col overflow-hidden rounded-xl border border-white/10 bg-zinc-900/95 shadow-2xl shadow-black/50 backdrop-blur-xl",
            className,
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Move focus between menu items with the arrow keys. */
export function menuKeys(e: React.KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-menu-item]")];
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
  items[next].focus();
}

export type Option<T extends string | number> = { value: T; label: string; icon?: ReactNode };

export function OptionList<T extends string | number>({
  options,
  value,
  onPick,
}: {
  options: Option<T>[];
  value: T;
  onPick: (v: T) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Focus the current choice when the list appears, so arrows and Enter work straight away.
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? list.current?.querySelector<HTMLElement>("[data-menu-item]");
    el?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={list} className="overflow-y-auto p-1" onKeyDown={menuKeys}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="menuitemradio"
            aria-checked={on}
            data-menu-item=""
            onClick={() => onPick(o.value)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08]",
              on ? "text-white" : "text-zinc-300",
            )}
          >
            {o.icon && <span className="flex w-4 shrink-0 justify-center">{o.icon}</span>}
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {on && <Check size={14} className="shrink-0 text-violet-300" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A single-choice dropdown that replaces a native <select>. Pass `children` to draw a custom
 * trigger (such as a status pill); otherwise it looks like a form field.
 */
export function SelectMenu<T extends string | number>({
  value,
  options,
  onChange,
  label,
  children,
  width = 220,
  align = "start",
  className,
  title,
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  label: string;
  children?: ReactNode;
  width?: number;
  align?: "start" | "end";
  className?: string;
  title?: string;
}) {
  const pop = usePopover({ width, align });
  const { setTrigger } = pop;
  const current = options.find((o) => o.value === value);
  return (
    <>
      <button
        ref={setTrigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={pop.open}
        aria-label={`${label}: ${current?.label ?? "none"}`}
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          pop.setOpen((o) => !o);
        }}
        className={cn(
          children
            ? "flex cursor-pointer items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
            : "flex w-full cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left text-sm text-white outline-none transition-colors hover:border-white/20 focus-visible:border-violet-400/60",
          className,
        )}
      >
        {children ?? (
          <>
            {current?.icon && <span className="flex w-4 justify-center">{current.icon}</span>}
            <span className="min-w-0 flex-1 truncate">{current?.label ?? "Choose…"}</span>
            <ChevronDown size={15} className={cn("shrink-0 text-zinc-500 transition-transform", pop.open && "rotate-180")} />
          </>
        )}
      </button>
      <PopoverPanel pop={pop} label={label}>
        <OptionList
          options={options}
          value={value}
          onPick={(v) => {
            pop.close(true);
            if (v !== value) onChange(v);
          }}
        />
      </PopoverPanel>
    </>
  );
}
