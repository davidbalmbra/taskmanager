"use client";

import { AnimatePresence, Reorder, motion, useDragControls } from "motion/react";
import { useOptimistic, useState, useTransition } from "react";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import type { Subtask } from "@/lib/subtasks";
import { addSubtasksAction, deleteSubtaskAction, reorderSubtasksAction, updateSubtaskAction } from "@/app/actions/subtasks";
import { cn } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { DoneCheck } from "./bits";
import { Sparks, SubtaskRing, useJustTurnedOn } from "./subtask-ring";

type Change = { type: "edit"; id: string; patch: Partial<Subtask> } | { type: "remove"; id: string } | { type: "order"; ids: string[] };

function inOrder(list: Subtask[], ids: string[]) {
  const at = (s: Subtask) => {
    const i = ids.indexOf(s.id);
    return i < 0 ? ids.length : i;
  };
  return [...list].sort((a, b) => at(a) - at(b));
}

/** The tick-list inside a task. Changes show straight away and save in the background. */
export function Subtasks({ taskId, items }: { taskId: string; items: Subtask[] }) {
  const [, start] = useTransition();
  const [adding, startAdding] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  // The order while a row is being dragged; saved when it's dropped.
  const [dragging, setDragging] = useState<string[] | null>(null);
  // Rows present when the task opened cascade in; later ones appear at once.
  const [first] = useState(() => new Set(items.map((s) => s.id)));
  const [saved, apply] = useOptimistic(items, (list, c: Change) => {
    if (c.type === "remove") return list.filter((s) => s.id !== c.id);
    if (c.type === "order") return inOrder(list, c.ids);
    return list.map((s) => (s.id === c.id ? { ...s, ...c.patch } : s));
  });
  const list = dragging ? inOrder(saved, dragging) : saved;
  const ids = list.map((s) => s.id);
  const done = list.filter((s) => s.done).length;
  const complete = list.length > 0 && done === list.length;
  const celebrate = useJustTurnedOn(complete);

  const change = (c: Change, save: () => Promise<{ error?: string }>) =>
    start(async () => {
      apply(c);
      setError((await save()).error ?? null);
    });

  const reorder = (next: string[]) => {
    setDragging(null);
    if (next.join() !== items.map((s) => s.id).join()) change({ type: "order", ids: next }, () => reorderSubtasksAction(taskId, next));
  };

  const move = (id: string, by: number) => {
    const from = ids.indexOf(id);
    const to = from + by;
    if (to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    reorder(next);
  };

  const add = (titles: string[]) => {
    const clean = titles.map((t) => t.trim()).filter(Boolean);
    if (!clean.length) return;
    setText("");
    startAdding(async () => {
      const r = await addSubtasksAction(taskId, clean);
      setError(r.error ?? null);
      // Give the text back if it didn't save, unless they've started typing again.
      if (r.error) setText((cur) => cur || clean.join(" "));
    });
  };

  return (
    <section className="mb-6" aria-label="Subtasks">
      <div className="mb-2 flex h-6 items-center gap-3">
        <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-400">Subtasks</h3>
        <AnimatePresence initial={false}>
          {list.length > 0 && (
            <motion.div key="progress" className="flex flex-1 items-center gap-3" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
              <SubtaskRing done={done} total={list.length} size={22} />
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  className={cn("h-full rounded-full bg-gradient-to-r transition-colors duration-500", complete ? "from-emerald-500 to-emerald-300" : "from-violet-500 to-fuchsia-500")}
                  initial={{ width: 0 }}
                  animate={{ width: `${(done / list.length) * 100}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 18 }}
                />
                {celebrate && (
                  <motion.span
                    aria-hidden
                    className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/80 to-transparent"
                    initial={{ left: "-33%" }}
                    animate={{ left: "110%" }}
                    transition={{ duration: 0.9, delay: 0.3, ease: "easeInOut" }}
                  />
                )}
              </div>
              <AnimatePresence>
                {complete && (
                  <motion.span
                    initial={{ opacity: 0, scale: 0.5, width: 0 }}
                    animate={{ opacity: 1, scale: 1, width: "auto" }}
                    exit={{ opacity: 0, scale: 0.5, width: 0 }}
                    transition={{ type: "spring", stiffness: 400, damping: 18 }}
                    className="whitespace-nowrap text-xs font-medium text-emerald-300"
                  >
                    All done
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03]">
        <Reorder.Group axis="y" values={ids} onReorder={setDragging}>
          <AnimatePresence>
            {list.map((s, i) => (
              <Row
                key={s.id}
                item={s}
                delay={first.has(s.id) ? 0.15 + Math.min(i, 12) * 0.04 : 0}
                onToggle={() => change({ type: "edit", id: s.id, patch: { done: !s.done } }, () => updateSubtaskAction(s.id, { done: !s.done }))}
                onRename={(title) => change({ type: "edit", id: s.id, patch: { title } }, () => updateSubtaskAction(s.id, { title }))}
                onDelete={() => change({ type: "remove", id: s.id }, () => deleteSubtaskAction(s.id))}
                onMove={(by) => move(s.id, by)}
                onDrop={() => dragging && reorder(dragging)}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
        <label className="flex cursor-text items-center gap-3 px-3 py-2 text-zinc-500 focus-within:text-violet-300">
          <span className="flex w-5 shrink-0 justify-center">{adding ? <Spinner /> : <Plus size={16} />}</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                add([text]);
              } else if (e.key === "Escape") {
                setText("");
                e.currentTarget.blur();
              }
            }}
            onPaste={(e) => {
              // A pasted list becomes one subtask per line.
              const lines = e.clipboardData.getData("text/plain").split(/\r?\n/).filter((l) => l.trim());
              if (lines.length < 2) return;
              e.preventDefault();
              add(lines.map((l) => l.replace(/^\s*(?:[-*•]\s+)?(?:\[[ xX]?\]\s+)?/, "").slice(0, 200)));
            }}
            maxLength={200}
            placeholder={list.length ? "Add another subtask…" : "Add a subtask…"}
            aria-label="Add a subtask"
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          {text.trim() && <span className="hidden text-[11px] text-zinc-500 sm:block">Enter to add</span>}
        </label>
      </div>
      <FormError message={error} className="mt-2" />
    </section>
  );
}

function Row({ item, delay, onToggle, onRename, onDelete, onMove, onDrop }: {
  item: Subtask;
  delay: number;
  onToggle: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onMove: (by: number) => void;
  onDrop: () => void;
}) {
  const controls = useDragControls();
  const [draft, setDraft] = useState<string | null>(null);
  const justDone = useJustTurnedOn(item.done);

  const finish = () => {
    const title = draft?.trim();
    setDraft(null);
    if (title && title !== item.title) onRename(title);
  };

  return (
    <Reorder.Item
      value={item.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0, transition: { type: "spring", stiffness: 380, damping: 26, delay } }}
      exit={{ opacity: 0, x: 24, scale: 0.95, transition: { duration: 0.2 } }}
      whileDrag={{ scale: 1.02, zIndex: 10, boxShadow: "0 12px 32px rgb(0 0 0 / 0.45)", backgroundColor: "var(--color-zinc-900)" }}
      className="relative flex items-start gap-3 rounded-xl border-b border-white/[0.05] px-3 py-2"
    >
      {justDone && (
        <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
          <motion.span
            className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-400/20 to-transparent"
            initial={{ left: "-50%" }}
            animate={{ left: "110%" }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          />
        </span>
      )}
      <span className="relative mt-1 flex">
        <DoneCheck done={item.done} onToggle={onToggle} />
        {justDone && <Sparks distance={22} />}
      </span>
      {draft === null ? (
        <button type="button" onClick={() => setDraft(item.title)} title="Click to rename" className="min-w-0 flex-1 cursor-text py-1 text-left text-sm leading-5 [overflow-wrap:anywhere]">
          {/* The line draws itself through the text, across every wrapped row. */}
          <motion.span
            className={cn("bg-[linear-gradient(currentColor,currentColor)] bg-[position:0_55%] bg-no-repeat transition-colors duration-300", item.done ? "text-zinc-500" : "text-zinc-100")}
            initial={false}
            animate={{ backgroundSize: item.done ? "100% 1.5px" : "0% 1.5px" }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
          >
            {item.title}
          </motion.span>
        </button>
      ) : (
        <textarea
          value={draft}
          autoFocus
          rows={1}
          maxLength={200}
          onFocus={(e) => e.currentTarget.setSelectionRange(draft.length, draft.length)}
          onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              finish();
            } else if (e.key === "Escape") setDraft(null);
          }}
          aria-label="Subtask name"
          className="field-sizing-content min-w-0 flex-1 resize-none bg-transparent py-1 text-sm leading-5 text-zinc-100 outline-none"
        />
      )}
      <motion.button type="button" whileHover={{ scale: 1.15, rotate: -8 }} whileTap={{ scale: 0.85 }} onClick={onDelete} className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-300" title="Delete subtask" aria-label={`Delete ${item.title}`}>
        <Trash2 size={14} />
      </motion.button>
      <button
        type="button"
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          onMove(e.key === "ArrowUp" ? -1 : 1);
        }}
        className="-ml-2 cursor-grab touch-none rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-zinc-200 active:cursor-grabbing"
        title="Drag to reorder (or use the arrow keys)"
        aria-label={`Reorder ${item.title}`}
      >
        <GripVertical size={14} />
      </button>
    </Reorder.Item>
  );
}
