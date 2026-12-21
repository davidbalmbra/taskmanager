"use client";

import { AnimatePresence, Reorder, motion, useDragControls } from "motion/react";
import { useState, useTransition } from "react";
import { Bell, BellOff, CheckCircle2, GripVertical, Plus, Star, Trash2 } from "lucide-react";
import type { Status } from "@/lib/db/schema";
import { COLOR_NAMES, color } from "@/lib/colors";
import { Badge, Button, Input, Select, cn } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { Modal } from "@/components/modal";
import {
  createStatusAction, deleteStatusAction, reorderStatusesAction,
  setDefaultStatusAction, setStatusNotifyAction, updateStatusAction,
} from "@/app/actions/statuses";
import { Section } from "./section";

export function StatusesPanel({ statuses, taskCounts }: { statuses: Status[]; taskCounts: Record<number, number> }) {
  const [order, setOrder] = useState(statuses);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Status | null>(null);
  const [pending, start] = useTransition();

  // Pick up server changes (add, rename, delete).
  const [prev, setPrev] = useState(statuses);
  if (statuses !== prev) {
    setPrev(statuses);
    setOrder(statuses);
  }

  const run = (fn: () => Promise<{ error?: string } | undefined>) =>
    start(async () => {
      const r = await fn();
      setError(r?.error ?? null);
    });

  return (
    <Section
      title="Task statuses"
      text="These are the stages a task moves through, used by every project. Drag to reorder. Statuses marked “done” count as completed in reports, and the starred one is where new tasks start. Turn on the bell to email a task's requester when it moves into that status."
    >
      <Reorder.Group
        axis="y"
        values={order}
        onReorder={setOrder}
        className="space-y-2"
      >
        {order.map((s) => (
          <StatusRow
            key={s.id}
            status={s}
            count={taskCounts[s.id] ?? 0}
            disabled={pending}
            onDragEnd={() => run(() => reorderStatusesAction(order.map((x) => x.id)))}
            onSave={(v) => run(() => updateStatusAction(s.id, v))}
            onDefault={() => run(() => setDefaultStatusAction(s.id))}
            onNotify={(on) => {
              setOrder((cur) => cur.map((x) => (x.id === s.id ? { ...x, notifyRequester: on } : x)));
              run(() => setStatusNotifyAction(s.id, on));
            }}
            onDelete={() => setDeleting(s)}
          />
        ))}
      </Reorder.Group>

      <div className="mt-3"><FormError message={error} /></div>
      <AddStatus onAdd={(v) => run(() => createStatusAction(v))} pending={pending} />

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete status?">
        {deleting && (
          <DeleteStatus
            status={deleting}
            count={taskCounts[deleting.id] ?? 0}
            others={order.filter((s) => s.id !== deleting.id)}
            pending={pending}
            onCancel={() => setDeleting(null)}
            onConfirm={(moveTo) =>
              start(async () => {
                const r = await deleteStatusAction(deleting.id, moveTo);
                setError(r?.error ?? null);
                setDeleting(null);
              })
            }
          />
        )}
      </Modal>
    </Section>
  );
}

function StatusRow({
  status, count, disabled, onDragEnd, onSave, onDefault, onNotify, onDelete,
}: {
  status: Status;
  count: number;
  disabled: boolean;
  onDragEnd: () => void;
  onSave: (v: { name: string; color: string; isDone: boolean }) => void;
  onDefault: () => void;
  onNotify: (on: boolean) => void;
  onDelete: () => void;
}) {
  const controls = useDragControls();
  const [name, setName] = useState(status.name);
  const [showColors, setShowColors] = useState(false);
  const c = color(status.color);

  return (
    <Reorder.Item
      value={status}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      whileDrag={{ scale: 1.02, boxShadow: "0 20px 40px -10px rgba(0,0,0,0.5)" }}
      className="relative flex items-center gap-3 rounded-xl border border-white/[0.08] bg-zinc-900/80 px-3 py-2.5"
    >
      <button
        type="button"
        onPointerDown={(e) => controls.start(e)}
        className="cursor-grab touch-none text-zinc-600 hover:text-zinc-300 active:cursor-grabbing"
        aria-label="Drag to reorder"
      >
        <GripVertical size={16} />
      </button>

      <div className="relative">
        <motion.button
          type="button"
          whileHover={{ scale: 1.15 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setShowColors((v) => !v)}
          className="block h-5 w-5 cursor-pointer rounded-full ring-2 ring-white/10"
          style={{ background: c.hex }}
          aria-label="Change colour"
        />
        <AnimatePresence>
          {showColors && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute left-0 top-7 z-20 flex gap-1.5 rounded-xl border border-white/10 bg-zinc-900 p-2 shadow-2xl"
            >
              {COLOR_NAMES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setShowColors(false);
                    onSave({ name: status.name, color: n, isDone: status.isDone });
                  }}
                  className={cn("h-5 w-5 cursor-pointer rounded-full transition-transform hover:scale-125", n === status.color && "ring-2 ring-white")}
                  style={{ background: color(n).hex }}
                  aria-label={n}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name !== status.name && onSave({ name, color: status.color, isDone: status.isDone })}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        className="max-w-xs border-transparent bg-transparent py-1.5 focus:bg-white/[0.05]"
        maxLength={40}
        aria-label="Status name"
      />

      <span className="hidden text-xs text-zinc-500 sm:inline">{count} {count === 1 ? "task" : "tasks"}</span>

      <div className="ml-auto flex items-center gap-1.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          onClick={() => onNotify(!status.notifyRequester)}
          aria-pressed={status.notifyRequester}
          aria-label={`Email requesters when a task moves to ${status.name}`}
          className={cn(
            "cursor-pointer rounded-lg p-1.5 transition-colors",
            status.notifyRequester ? "bg-violet-500/15 text-violet-300" : "text-zinc-600 hover:bg-white/5 hover:text-zinc-300",
          )}
          title={status.notifyRequester ? `Requesters are emailed when a task moves to ${status.name}. Click to stop.` : `Click to email requesters when a task moves to ${status.name}`}
        >
          <motion.span key={String(status.notifyRequester)} className="block" initial={status.notifyRequester ? { rotate: -25 } : false} animate={{ rotate: [-25, 20, -12, 6, 0] }} transition={{ duration: 0.5 }}>
            {status.notifyRequester ? <Bell size={14} fill="currentColor" /> : <BellOff size={14} />}
          </motion.span>
        </motion.button>
        <button
          type="button"
          disabled={disabled || status.isDefault}
          onClick={() => onSave({ name: status.name, color: status.color, isDone: !status.isDone })}
          className={cn(
            "flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs transition-colors disabled:cursor-not-allowed",
            status.isDone ? "bg-emerald-500/15 text-emerald-300" : "text-zinc-500 hover:bg-white/5 hover:text-zinc-200",
          )}
          title={status.isDefault ? "The default status can't count as done" : "Toggle whether this status counts as done"}
        >
          <CheckCircle2 size={13} /> Done
        </button>
        <button
          type="button"
          disabled={disabled || status.isDefault || status.isDone}
          onClick={onDefault}
          className={cn(
            "cursor-pointer rounded-lg p-1.5 transition-colors disabled:cursor-default",
            status.isDefault ? "text-amber-300" : "text-zinc-600 hover:bg-white/5 hover:text-amber-300 disabled:opacity-40",
          )}
          title={status.isDefault ? "New tasks start here" : "Make this where new tasks start"}
        >
          <Star size={14} fill={status.isDefault ? "currentColor" : "none"} />
        </button>
        <button type="button" disabled={disabled} onClick={onDelete} className="cursor-pointer rounded-lg p-1.5 text-zinc-600 hover:bg-red-500/10 hover:text-red-300" title="Delete status">
          <Trash2 size={14} />
        </button>
      </div>
    </Reorder.Item>
  );
}

function AddStatus({ onAdd, pending }: { onAdd: (v: { name: string; color: string; isDone: boolean }) => void; pending: boolean }) {
  const [name, setName] = useState("");
  const [col, setCol] = useState("violet");
  return (
    <form
      className="mt-4 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd({ name, color: col, isDone: false });
        setName("");
      }}
    >
      <div className="w-36">
        <Select value={col} onChange={(e) => setCol(e.target.value)} aria-label="Colour">
          {COLOR_NAMES.map((n) => <option key={n} value={n}>{n[0].toUpperCase() + n.slice(1)}</option>)}
        </Select>
      </div>
      <div className="min-w-48 flex-1">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New status, e.g. Blocked" maxLength={40} aria-label="New status name" />
      </div>
      <Button type="submit" disabled={!name.trim() || pending}>{pending ? <Spinner /> : <Plus size={15} />} Add status</Button>
    </form>
  );
}

function DeleteStatus({ status, count, others, pending, onCancel, onConfirm }: { status: Status; count: number; others: Status[]; pending: boolean; onCancel: () => void; onConfirm: (moveTo: number) => void }) {
  const [moveTo, setMoveTo] = useState(String(others.find((s) => s.isDefault)?.id ?? others[0]?.id ?? ""));
  if (others.length === 0) return <p className="text-sm text-zinc-300">You need at least one status, so this one can&apos;t be deleted.</p>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-300">
        Delete <Badge className="bg-white/10 text-zinc-100">{status.name}</Badge>?{" "}
        {count > 0 ? <>Its {count} {count === 1 ? "task moves" : "tasks move"} to the status you choose.</> : "No tasks use it."}
      </p>
      {count > 0 && (
        <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Move tasks to">
          {others.map((s) => <option key={s.id} value={s.id}>Move to {s.name}</option>)}
        </Select>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="danger" disabled={pending} onClick={() => onConfirm(Number(moveTo))}>{pending ? <Spinner /> : <Trash2 size={15} />} Delete status</Button>
      </div>
    </div>
  );
}
