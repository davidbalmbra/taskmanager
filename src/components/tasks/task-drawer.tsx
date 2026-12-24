"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal, flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Clock, Download, FileText, History, Hourglass, LayoutTemplate, MessageSquare, Paperclip, Pencil, Repeat, Send, Trash2, X,
} from "lucide-react";
import type { TaskDetail } from "@/lib/tasks";
import { PRIORITIES, PRIORITY_META, formatBytes, type Priority } from "@/lib/task-meta";
import {
  addCommentAction, deleteAttachmentAction, deleteCommentAction, deleteTaskAction,
  editCommentAction, toggleTaskDoneAction, updateTaskAction, uploadAttachmentsAction,
} from "@/app/actions/tasks";
import { Avatar, Button, Input, Label, Textarea, cn } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { DoneCheck, PriorityIcon, StatusDot, type MemberLite, type StatusLite } from "./bits";
import { SelectMenu } from "@/components/popover";
import { AssigneeMenu } from "./assignee-menu";
import { clipboardFiles } from "./file-drop";
import { ImageViewer, isViewableImage } from "./image-viewer";
import { RequesterPicker } from "./requester-picker";
import { FileDrop } from "./file-drop";
import { Subtasks } from "./subtasks";
import { RepeatsModal } from "./repeats-modal";
import { formatDay } from "./repeat-fields";

const noop = () => () => {};

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function TaskDrawer({ detail, statuses, members, meId, basePath, personal = false }: { detail: TaskDetail | null; statuses: StatusLite[]; members: MemberLite[]; meId: number; basePath?: string; personal?: boolean }) {
  const router = useRouter();
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  const close = () => detail && router.push(basePath ?? `/projects/${detail.projectId}`, { scroll: false });

  useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" &&
      !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) &&
      // A modal on top (e.g. Save as template) closes first.
      !document.querySelector('[role="dialog"][aria-modal="true"]') &&
      close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {detail && (
        <motion.div key="drawer" className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={close} />
          <motion.aside
            role="dialog"
            aria-label={detail.title}
            className="absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col border-l border-white/10 bg-zinc-950/95 shadow-2xl backdrop-blur-xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
          >
            <DrawerBody key={detail.id} detail={detail} statuses={statuses} members={members} meId={meId} onClose={close} personal={personal} />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function DrawerBody({ detail, statuses, members, meId, onClose, personal }: { detail: TaskDetail; statuses: StatusLite[]; members: MemberLite[]; meId: number; onClose: () => void; personal: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(detail.title);
  const [description, setDescription] = useState(detail.description);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [templating, setTemplating] = useState<"draft" | "repeats" | false>(false);
  const status = statuses.find((s) => s.id === detail.statusId);
  const done = Boolean(status?.isDone);
  const taskFiles = detail.attachments.filter((a) => !a.commentId);
  const images = detail.attachments.filter((a) => isViewableImage(a.mimeType));
  const [viewing, setViewing] = useState<number | null>(null);
  const openImage = (id: string) => setViewing(images.findIndex((a) => a.id === id));

  const save = (patch: Parameters<typeof updateTaskAction>[1]) =>
    start(async () => {
      const r = await updateTaskAction(detail.id, patch);
      setError(r.error ?? null);
    });

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.error ?? null);
    });

  // Paste a screenshot or file anywhere in the open task (outside the comment box) to attach it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const files = clipboardFiles(e);
      if (!files.length) return;
      e.preventDefault();
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      start(async () => {
        const r = await uploadAttachmentsAction(detail.id, fd);
        setError(r.error ?? null);
      });
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [detail.id]);

  return (
    <>
      {/* Header */}
      <div className="flex items-start gap-3 border-b border-white/[0.06] px-6 py-5">
        <div className="pt-1.5"><DoneCheck done={done} onToggle={() => run(() => toggleTaskDoneAction(detail.id))} disabled={pending} statusColor={status?.color} /></div>
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
          onBlur={() => title.trim() && title !== detail.title && save({ title })}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
          rows={1}
          maxLength={200}
          className={cn("field-sizing-content min-w-0 flex-1 resize-none bg-transparent text-xl font-semibold outline-none", done && "text-zinc-400 line-through")}
          aria-label="Task title"
        />
        {pending && <span className="pt-2"><Spinner /></span>}
        <motion.button whileHover={{ rotate: 90 }} onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white" aria-label="Close">
          <X size={18} />
        </motion.button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <FormError message={error} />

        {detail.late && detail.dueDate && (
          <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            <Hourglass size={14} className="shrink-0" />
            {done ? `Late: this wasn't done on ${formatDay(detail.dueDate)}.` : `Late: this was due ${formatDay(detail.dueDate)} and isn't done yet.`}
          </motion.p>
        )}

        {/* Properties */}
        <motion.div
          className="mb-6 grid grid-cols-[110px_1fr] items-center gap-x-4 gap-y-3 text-sm"
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.1 } } }}
        >
          <Prop label="Status">
            <div className="w-64 max-w-full">
              <SelectMenu
                label="Status"
                value={detail.statusId ?? -1}
                onChange={(statusId) => save({ statusId })}
                className="h-9"
                options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))}
              />
            </div>
          </Prop>
          <Prop label="Priority">
            <div className="w-64 max-w-full">
              <SelectMenu
                label="Priority"
                value={detail.priority}
                onChange={(priority) => save({ priority })}
                className="h-9"
                options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon p={p} /> }))}
              />
            </div>
          </Prop>
          <Prop label="Start date">
            <div className="flex items-center gap-2">
              <div className="w-64 max-w-full"><Input type="date" value={detail.startDate ?? ""} max={detail.dueDate ?? undefined} onChange={(e) => save({ startDate: e.target.value || null })} className="h-9 py-0" aria-label="Start date" /></div>
              {detail.startDate && <button onClick={() => save({ startDate: null })} className="cursor-pointer text-xs text-zinc-500 hover:text-white">Clear</button>}
            </div>
          </Prop>
          <Prop label="Due date">
            <div className="flex items-center gap-2">
              <div className="w-64 max-w-full"><Input type="date" value={detail.dueDate ?? ""} onChange={(e) => save({ dueDate: e.target.value || null })} className="h-9 py-0" aria-label="Due date" /></div>
              {detail.dueDate && <button onClick={() => save({ dueDate: null })} className="cursor-pointer text-xs text-zinc-500 hover:text-white">Clear</button>}
            </div>
          </Prop>
          {!personal && (
            <Prop label="Assignees">
              <div className="w-64 max-w-full">
                <AssigneeMenu members={members} value={detail.assigneeIds} onChange={(ids) => save({ assigneeIds: ids })} className="h-9" />
              </div>
            </Prop>
          )}
          <Prop label="Requested by">
            <div className="w-64 max-w-full">
              <RequesterPicker
                className="h-9"
                value={detail.requesterId}
                current={detail.requester && { id: detail.requester.id, name: detail.requester.name, email: detail.requester.email, unsubscribed: !!detail.requester.unsubscribedAt }}
                onChange={(requesterId) => save({ requesterId })}
              />
            </div>
          </Prop>
          {detail.repeat && (
            <Prop label="Repeats">
              <button type="button" onClick={() => setTemplating("repeats")} className="flex cursor-pointer items-center gap-1.5 rounded-lg text-left text-violet-200 hover:text-white">
                <Repeat size={13} />
                <span>
                  {detail.repeat.summary.charAt(0).toUpperCase() + detail.repeat.summary.slice(1)}
                  {detail.repeat.endDate && `, until ${formatDay(detail.repeat.endDate)}`}
                  {detail.repeat.paused && <span className="text-zinc-500"> (paused)</span>}
                  {detail.repeat.waitForDone && <span className="text-zinc-500">, waits until done</span>}
                </span>
              </button>
            </Prop>
          )}
          <Prop label="Created">
            <span className="text-zinc-400">
              {detail.createdBy ? `${detail.createdBy.name}, ` : ""}{ago(detail.createdAt)}
              {detail.completedAt && <span className="ml-2 text-emerald-400">· Completed {ago(detail.completedAt)}</span>}
            </span>
          </Prop>
        </motion.div>

        {/* Description */}
        <div className="mb-6">
          <Label>Description</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => description !== detail.description && save({ description })}
            placeholder="Add more detail…"
            className="field-sizing-content min-h-28"
            aria-label="Description"
          />
        </div>

        <Subtasks taskId={detail.id} items={detail.subtasks} />

        {/* Attachments */}
        <div className="mb-6">
          <Label>Attachments {taskFiles.length > 0 && `(${taskFiles.length})`}</Label>
          <AttachmentList items={taskFiles} onOpen={openImage} onDelete={(id) => run(() => deleteAttachmentAction(id))} />
          <div className="mt-2">
            <FileDrop
              files={[]}
              compact
              pasteHint
              onChange={(fs) => {
                if (!fs.length) return;
                const fd = new FormData();
                fs.forEach((f) => fd.append("files", f));
                run(() => uploadAttachmentsAction(detail.id, fd));
              }}
            />
          </div>
        </div>

        {/* Comments / history */}
        <div className="mb-4 flex gap-1 border-b border-white/[0.06]">
          {([["comments", `Comments (${detail.comments.length})`, MessageSquare], ["history", "History", History]] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)} className={cn("relative flex cursor-pointer items-center gap-1.5 px-3 py-2 text-sm", tab === id ? "text-white" : "text-zinc-500 hover:text-zinc-300")}>
              <Icon size={14} /> {label}
              {tab === id && <motion.span layoutId="drawer-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-gradient-to-r from-violet-500 to-fuchsia-500" />}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
            {tab === "comments" ? (
              <Comments detail={detail} meId={meId} meName={members.find((m) => m.id === meId)?.name ?? "Me"} run={run} pending={pending} onOpenImage={openImage} />
            ) : (
              <Timeline items={detail.activity} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-white/[0.06] px-6 py-3 text-xs text-zinc-500">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1"><Clock size={12} /> Updated {ago(detail.updatedAt)}</span>
          {!confirmDelete && (
            <button type="button" onClick={() => setTemplating("draft")} className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/5 hover:text-zinc-200">
              <LayoutTemplate size={13} /> Save as template
            </button>
          )}
        </span>
        {detail.canDelete && (
          <AnimatePresence mode="wait" initial={false}>
            {confirmDelete ? (
              <motion.div key="confirm" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2">
                <span className="text-zinc-300">Delete this task and its files?</span>
                <Button variant="ghost" className="py-1.5" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                <Button variant="danger" className="py-1.5" disabled={pending} onClick={() => start(async () => { const r = await deleteTaskAction(detail.id); if (r.error) setError(r.error); else onClose(); })}>
                  <Trash2 size={13} /> Delete
                </Button>
              </motion.div>
            ) : (
              <motion.button key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmDelete(true)} className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 hover:bg-red-500/10 hover:text-red-300">
                <Trash2 size={13} /> Delete task
              </motion.button>
            )}
          </AnimatePresence>
        )}
      </div>
      <RepeatsModal
        open={templating !== false}
        onClose={() => setTemplating(false)}
        projectId={detail.projectId}
        statuses={statuses}
        members={members}
        personal={personal}
        draft={
          templating === "draft"
            ? { name: detail.title, title: detail.title, description: detail.description, priority: detail.priority, statusId: detail.statusId, assigneeIds: detail.assigneeIds }
            : null
        }
      />
      <ImageViewer images={images} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
    </>
  );
}

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  const v = { hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0 } };
  return (
    <>
      <motion.span variants={v} className="text-xs uppercase tracking-wider text-zinc-500">{label}</motion.span>
      <motion.div variants={v}>{children}</motion.div>
    </>
  );
}

type Att = TaskDetail["attachments"][number];

function AttachmentList({ items, onOpen, onDelete }: { items: Att[]; onOpen: (id: string) => void; onDelete: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <AnimatePresence initial={false}>
        {items.map((a) => {
          const image = isViewableImage(a.mimeType);
          const view = image ? (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onOpen(a.id); } : undefined;
          return (
            <motion.div
              key={a.id}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-2"
            >
              <a href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer" onClick={view} className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/[0.06]">
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/attachments/${a.id}`} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-110" />
                ) : (
                  <FileText size={18} className="text-zinc-400" />
                )}
              </a>
              <div className="min-w-0 flex-1">
                <a href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer" onClick={view} className="block truncate text-sm hover:underline">{a.fileName}</a>
                <p className="truncate text-xs text-zinc-500">{formatBytes(a.size)}{a.userName ? ` · ${a.userName}` : ""}</p>
              </div>
              <a href={`/api/attachments/${a.id}?download`} className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-white" title="Download"><Download size={14} /></a>
              {a.canDelete && (
                <button onClick={() => onDelete(a.id)} className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-300" title="Delete file">
                  <Trash2 size={14} />
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function Comments({ detail, meId, meName, run, pending, onOpenImage }: { detail: TaskDetail; meId: number; meName: string; run: (fn: () => Promise<{ error?: string }>) => void; pending: boolean; onOpenImage: (id: string) => void }) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  const saveEdit = (id: number) =>
    run(async () => {
      const r = await editCommentAction(id, editText);
      if (!r.error) setEditing(null);
      return r;
    });

  const send = () => {
    if (pending || (!body.trim() && !files.length)) return;
    const fd = new FormData();
    fd.set("body", body);
    files.forEach((f) => fd.append("files", f));
    run(async () => {
      const r = await addCommentAction(detail.id, fd);
      if (!r.error) {
        setBody("");
        setFiles([]);
      }
      return r;
    });
  };

  return (
    <div>
      <ul className="space-y-4">
        <AnimatePresence initial={false}>
          {detail.comments.map((c) => (
            <motion.li key={c.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className="group flex gap-3">
              <Avatar name={c.userName ?? "Deleted user"} userId={c.userId} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-zinc-200">{c.userName ?? "Deleted user"}</span>
                  <span className="text-zinc-500">{ago(c.createdAt)}{c.updatedAt && " · edited"}</span>
                  <span className="ml-auto flex gap-1">
                    {c.canEdit && <button onClick={() => { setEditing(c.id); setEditText(c.body); }} className="cursor-pointer rounded p-1 text-zinc-500 hover:text-white" title="Edit"><Pencil size={12} /></button>}
                    {c.canDelete && <button onClick={() => run(() => deleteCommentAction(c.id))} className="cursor-pointer rounded p-1 text-zinc-500 hover:text-red-300" title="Delete"><Trash2 size={12} /></button>}
                  </span>
                </div>
                {editing === c.id ? (
                  <div className="mt-1.5 space-y-2">
                    <Textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => enterToSend(e, setEditText, () => saveEdit(c.id))}
                      className="field-sizing-content min-h-16"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <Button className="py-1.5" disabled={pending} onClick={() => saveEdit(c.id)}>Save</Button>
                      <Button variant="ghost" className="py-1.5" onClick={() => setEditing(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  c.body && <div className="mt-1 whitespace-pre-wrap break-words rounded-xl rounded-tl-sm bg-white/[0.04] px-3.5 py-2.5 text-sm text-zinc-200">{c.body}</div>
                )}
                {detail.attachments.some((a) => a.commentId === c.id) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detail.attachments.filter((a) => a.commentId === c.id).map((a) => (
                      <a
                        key={a.id}
                        href={`/api/attachments/${a.id}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          if (!isViewableImage(a.mimeType) || e.metaKey || e.ctrlKey || e.shiftKey) return;
                          e.preventDefault();
                          onOpenImage(a.id);
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2 py-1 text-xs text-zinc-300 hover:border-white/25">
                        <Paperclip size={11} /> {a.fileName} <span className="text-zinc-500">{formatBytes(a.size)}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
        {detail.comments.length === 0 && <li className="py-2 text-sm text-zinc-500">No comments yet. Start the conversation.</li>}
      </ul>

      <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 focus-within:border-violet-400/40">
        <div className="flex gap-3">
          <Avatar name={meName} userId={meId} size={28} />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => enterToSend(e, setBody, send)}
            onPaste={(e) => {
              const pasted = clipboardFiles(e.nativeEvent);
              if (!pasted.length) return;
              e.preventDefault();
              setFiles((cur) => [...cur, ...pasted]);
            }}
            placeholder="Write a comment…  (Enter to send, Ctrl/⌘ + Enter for a new line)"
            className="field-sizing-content min-h-10 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-zinc-500"
            aria-label="New comment"
          />
        </div>
        <div className="mt-2 flex items-end gap-2">
          <div className="flex-1"><FileDrop files={files} onChange={setFiles} compact pasteHint /></div>
          <Button onClick={send} disabled={pending || (!body.trim() && !files.length)} className="py-2">
            {pending ? <Spinner /> : <Send size={14} />} Send
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Enter sends; Ctrl/⌘ + Enter (or Shift + Enter) inserts a new line. */
function enterToSend(e: React.KeyboardEvent<HTMLTextAreaElement>, setValue: (v: string) => void, submit: () => void) {
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.shiftKey) return;
  e.preventDefault();
  if (e.metaKey || e.ctrlKey) {
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const next = value.slice(0, a) + "\n" + value.slice(b);
    flushSync(() => setValue(next));
    el.setSelectionRange(a + 1, a + 1);
    return;
  }
  submit();
}

function describe(a: TaskDetail["activity"][number]) {
  const d = a.data as Record<string, string | string[] | null>;
  switch (a.type) {
    case "task.created": return "created this task";
    case "task.requested": return "asked for this on their request page";
    case "task.renamed": return <>renamed it to <b>{d.to}</b></>;
    case "task.description": return "updated the description";
    case "task.status": return <>moved it {d.from ? <>from <b>{d.from}</b> </> : ""}to <b>{d.to}</b></>;
    case "task.priority": return <>set priority to <b>{PRIORITY_META[d.to as Priority]?.label ?? d.to}</b></>;
    case "task.start": return d.to ? <>set the start date to <b>{d.to}</b></> : "removed the start date";
    case "task.due": return d.to ? <>set the due date to <b>{d.to}</b></> : "removed the due date";
    case "task.assignees": {
      const parts = [];
      if ((d.added as string[])?.length) parts.push(<>assigned <b>{(d.added as string[]).join(", ")}</b></>);
      if ((d.removed as string[])?.length) parts.push(<>unassigned <b>{(d.removed as string[]).join(", ")}</b></>);
      return <>{parts.map((p, i) => <span key={i}>{i > 0 && " and "}{p}</span>)}</>;
    }
    case "task.requester": return d.to ? <>set requested by to <b>{d.to}</b></> : "cleared requested by";
    case "task.attached": return <>attached <b>{(d.files as string[])?.join(", ")}</b></>;
    case "task.detached": return <>removed <b>{d.file}</b></>;
    case "task.subtask.added": return <>added {(d.titles as string[]).length === 1 ? "the subtask" : "the subtasks"} <b>{(d.titles as string[]).join(", ")}</b></>;
    case "task.subtask.done": return <>ticked off <b>{d.subtask}</b></>;
    case "task.subtask.reopened": return <>unticked <b>{d.subtask}</b></>;
    case "task.subtask.renamed": return <>renamed the subtask <b>{d.from}</b> to <b>{d.to}</b></>;
    case "task.subtask.removed": return <>removed the subtask <b>{d.subtask}</b></>;
    default: return a.type;
  }
}

function Timeline({ items }: { items: TaskDetail["activity"] }) {
  if (!items.length) return <p className="text-sm text-zinc-500">No history yet.</p>;
  return (
    <ol className="relative ml-3 border-l border-white/10">
      {[...items].reverse().map((a, i) => (
        <motion.li key={a.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="relative mb-4 pl-5 text-sm">
          <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-gradient-to-br from-violet-400 to-fuchsia-400 ring-4 ring-zinc-950" />
          {a.type === "repeat.waited" ? (
            <span className="text-amber-200/90">Still open on {formatDay(String((a.data as { day?: string }).day ?? ""))}, so no new copy was made that day</span>
          ) : (
            <>
              <span className="text-zinc-200">{a.userName ?? (typeof a.data.by === "string" ? a.data.by : "Someone")}</span> <span className="text-zinc-400">{describe(a)}</span>
            </>
          )}
          <div className="text-xs text-zinc-600">{ago(a.createdAt)}</div>
        </motion.li>
      ))}
    </ol>
  );
}
