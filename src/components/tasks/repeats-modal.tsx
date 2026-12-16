"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, CalendarClock, Hourglass, LayoutTemplate, Pause, Pencil, Play, Plus, Repeat, Trash2 } from "lucide-react";
import {
  createTemplateAction,
  deleteRecurrenceAction,
  deleteTemplateAction,
  listRepeatsAction,
  setRecurrencePausedAction,
  updateRecurrenceAction,
  updateTemplateAction,
} from "@/app/actions/recurring";
import type { Priority } from "@/lib/task-meta";
import type { RepeatInfo, TemplateInfo } from "@/lib/recurring-shared";
import { Modal } from "@/components/modal";
import { Button, Input, Label, Textarea, cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { FormError, Spinner } from "@/components/motion";
import { AvatarStack, PriorityIcon, StatusDot, type MemberLite, type StatusLite } from "./bits";
import { AssigneeMenu } from "./assignee-menu";
import { PriorityPicker, RepeatFields, formatDay, localToday, type RepeatValue } from "./repeat-fields";

type Props = {
  open: boolean;
  onClose: () => void;
  projectId: string;
  statuses: StatusLite[];
  members: MemberLite[];
  personal?: boolean;
  /** Which tab to open on. */
  tab?: "repeats" | "templates";
  /** Open straight into a new template with these fields (from "Save as template"). */
  draft?: Partial<TemplateInfo> | null;
};

type View = { kind: "list" } | { kind: "repeat"; item: RepeatInfo } | { kind: "template"; item: Partial<TemplateInfo> };

export function RepeatsModal(props: Props) {
  const title = props.draft ? "Save as template" : props.tab === "templates" ? "Templates" : "Repeating tasks";
  return (
    <Modal open={props.open} onClose={props.onClose} title={title}>
      {props.open && <Manager {...props} />}
    </Modal>
  );
}

function Manager({ onClose, projectId, statuses, members, personal, tab: initialTab, draft }: Props) {
  // Opened from one toolbar icon: show just that list.
  const single = initialTab != null;
  const [tab, setTab] = useState<"repeats" | "templates">(draft ? "templates" : (initialTab ?? "repeats"));
  const [view, setView] = useState<View>(draft ? { kind: "template", item: draft } : { kind: "list" });
  const [data, setData] = useState<{ repeats: RepeatInfo[]; templates: TemplateInfo[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const load = useCallback(() => listRepeatsAction(projectId).then(setData), [projectId]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.error ?? null);
      await load();
    });

  const back = () => {
    if (draft) return onClose();
    setView({ kind: "list" });
    void load();
  };

  if (view.kind === "repeat")
    return <RepeatEditor item={view.item} statuses={statuses} members={members} personal={personal} onDone={back} />;
  if (view.kind === "template")
    return <TemplateEditor projectId={projectId} item={view.item} statuses={statuses} members={members} personal={personal} onDone={back} fromTask={!!draft} />;

  const status = (id: number | null) => statuses.find((s) => s.id === id);

  return (
    <div className="space-y-4">
      <div className={cn("grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1", single && "hidden")} role="tablist">
        {(["repeats", "templates"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("relative flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm", tab === t ? "text-white" : "text-zinc-400 hover:text-zinc-200")}
          >
            {tab === t && <motion.span layoutId="rp-tab" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
            <span className="relative flex items-center gap-1.5">
              {t === "repeats" ? <Repeat size={14} /> : <LayoutTemplate size={14} />}
              {t === "repeats" ? "Repeating" : "Templates"}
              {data && <span className="rounded-full bg-white/10 px-1.5 text-[11px] tabular-nums text-zinc-300">{t === "repeats" ? data.repeats.length : data.templates.length}</span>}
            </span>
          </button>
        ))}
      </div>

      {!data ? (
        <div className="flex justify-center py-8 text-zinc-500"><Spinner /></div>
      ) : tab === "repeats" ? (
        data.repeats.length === 0 ? (
          <Empty icon={<Repeat size={22} />} text="Nothing repeats yet. Turn on “Repeat this task” when you create a task." />
        ) : (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {data.repeats.map((r) => (
                <motion.li key={r.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className={cn("rounded-xl border border-white/[0.07] bg-white/[0.03] p-3", r.paused && "opacity-60")}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate font-medium">
                        <PriorityIcon p={r.priority as Priority} />
                        <span className="truncate">{r.title}</span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                        <span className="flex items-center gap-1"><Repeat size={12} /> {cap(r.summary)}</span>
                        <span className="flex items-center gap-1">
                          <CalendarClock size={12} />
                          {r.paused ? "Paused" : r.next ? `Next ${r.next === localToday() ? "today" : formatDay(r.next)}` : "Finished"}
                          {r.endDate && !r.paused && r.next ? `, ends ${formatDay(r.endDate)}` : ""}
                        </span>
                        {r.waitForDone && <span className="flex items-center gap-1"><Hourglass size={12} /> Waits until done</span>}
                        {status(r.statusId) && <span className="flex items-center gap-1"><StatusDot c={status(r.statusId)!.color} size={8} /> {status(r.statusId)!.name}</span>}
                      </p>
                    </div>
                    {!personal && r.assigneeIds.length > 0 && <AvatarStack ids={r.assigneeIds} members={members} size={22} />}
                    {r.canEdit && (
                      <div className="flex shrink-0 gap-0.5">
                        <IconBtn label={r.paused ? "Resume" : "Pause"} onClick={() => act(() => setRecurrencePausedAction(r.id, !r.paused))}>
                          {r.paused ? <Play size={14} /> : <Pause size={14} />}
                        </IconBtn>
                        <IconBtn label="Edit" onClick={() => setView({ kind: "repeat", item: r })}><Pencil size={14} /></IconBtn>
                        <ConfirmDelete label={`Stop repeating “${r.title}”`} onConfirm={() => act(() => deleteRecurrenceAction(r.id))} />
                      </div>
                    )}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )
      ) : (
        <>
          {data.templates.length === 0 ? (
            <Empty icon={<LayoutTemplate size={22} />} text="No templates yet. Make one here, or use “Save as template” on any task." />
          ) : (
            <ul className="space-y-2">
              <AnimatePresence initial={false}>
                {data.templates.map((t) => (
                  <motion.li key={t.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                    <LayoutTemplate size={16} className="shrink-0 text-violet-300" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{t.name}</p>
                      <p className="truncate text-xs text-zinc-400">
                        {t.title || "No title"}
                        {t.dueInDays != null && ` · due ${t.dueInDays === 0 ? "the same day" : `after ${t.dueInDays} day${t.dueInDays === 1 ? "" : "s"}`}`}
                      </p>
                    </div>
                    {t.canEdit && (
                      <div className="flex gap-1">
                        <IconBtn label="Edit" onClick={() => setView({ kind: "template", item: t })}><Pencil size={14} /></IconBtn>
                        <ConfirmDelete label={`Delete template “${t.name}”`} onConfirm={() => act(() => deleteTemplateAction(t.id))} />
                      </div>
                    )}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
          <Button type="button" variant="ghost" className="w-full justify-center" onClick={() => setView({ kind: "template", item: {} })}>
            <Plus size={15} /> New template
          </Button>
        </>
      )}
      <FormError message={error} />
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 px-6 py-8 text-center text-sm text-zinc-400">
      <motion.span className="text-violet-300" animate={{ y: [0, -3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>{icon}</motion.span>
      {text}
    </div>
  );
}

function IconBtn({ label, onClick, children, className }: { label: string; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("cursor-pointer rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-100", className)}>
      {children}
    </button>
  );
}

function ConfirmDelete({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(t);
  }, [sure]);
  return sure ? (
    <button type="button" onClick={onConfirm} className="cursor-pointer rounded-lg bg-red-500/15 px-2 py-1 text-xs text-red-300 hover:bg-red-500/25">
      Delete?
    </button>
  ) : (
    <IconBtn label={label} onClick={() => setSure(true)} className="hover:text-red-300"><Trash2 size={14} /></IconBtn>
  );
}

/** Shared title / description / status / priority / assignee fields. */
function TaskFields({
  prefix, title, setTitle, description, setDescription, statusId, setStatusId, priority, setPriority, assignees, setAssignees, statuses, members, personal, titleRequired = true,
}: {
  prefix: string;
  title: string; setTitle: (v: string) => void;
  description: string; setDescription: (v: string) => void;
  statusId: number; setStatusId: (v: number) => void;
  priority: Priority; setPriority: (v: Priority) => void;
  assignees: number[]; setAssignees: (v: number[]) => void;
  statuses: StatusLite[]; members: MemberLite[]; personal?: boolean; titleRequired?: boolean;
}) {
  return (
    <>
      <div>
        <Label htmlFor={`${prefix}-title`}>Task title</Label>
        <Input id={`${prefix}-title`} required={titleRequired} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={titleRequired ? "What needs doing?" : "Optional, fills the title"} />
      </div>
      <div>
        <Label htmlFor={`${prefix}-desc`}>Description</Label>
        <Textarea id={`${prefix}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details, links or a checklist (optional)" />
      </div>
      <div>
        <Label>Status</Label>
        <SelectMenu label="Status" value={statusId} onChange={setStatusId} options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))} />
      </div>
      <div>
        <Label>Priority</Label>
        <PriorityPicker value={priority} onChange={setPriority} layoutId={`${prefix}-priority`} />
      </div>
      {!personal && (
        <div>
          <Label>Assignees</Label>
          <AssigneeMenu members={members} value={assignees} onChange={setAssignees} />
        </div>
      )}
    </>
  );
}

function defaultStatus(statuses: StatusLite[], id: number | null | undefined) {
  return statuses.find((s) => s.id === id)?.id ?? statuses.find((s) => s.isDefault)?.id ?? statuses[0]?.id ?? -1;
}

function RepeatEditor({ item, statuses, members, personal, onDone }: { item: RepeatInfo; statuses: StatusLite[]; members: MemberLite[]; personal?: boolean; onDone: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const [statusId, setStatusId] = useState(defaultStatus(statuses, item.statusId));
  const [priority, setPriority] = useState(item.priority as Priority);
  const [assignees, setAssignees] = useState(item.assigneeIds);
  const [schedule, setSchedule] = useState<RepeatValue>({ days: item.days, startDate: item.startDate, endDate: item.endDate, waitForDone: item.waitForDone });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateRecurrenceAction(item.id, { title, description, statusId, priority, assigneeIds: assignees, ...schedule });
          if (r.error) return setError(r.error);
          onDone();
        });
      }}
    >
      <BackLink onClick={onDone} />
      <RepeatFields value={schedule} onChange={setSchedule} idPrefix="re" />
      <TaskFields prefix="re" {...{ title, setTitle, description, setDescription, statusId, setStatusId, priority, setPriority, assignees, setAssignees, statuses, members, personal }} />
      <p className="text-xs text-zinc-500">Changes apply to tasks made from now on. Tasks it already made stay as they are.</p>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? <Spinner /> : <Repeat size={16} />} Save</Button>
      </div>
    </form>
  );
}

function TemplateEditor({
  projectId, item, statuses, members, personal, onDone, fromTask,
}: { projectId: string; item: Partial<TemplateInfo>; statuses: StatusLite[]; members: MemberLite[]; personal?: boolean; onDone: () => void; fromTask: boolean }) {
  const [name, setName] = useState(item.name ?? "");
  const [title, setTitle] = useState(item.title ?? "");
  const [description, setDescription] = useState(item.description ?? "");
  const [statusId, setStatusId] = useState(defaultStatus(statuses, item.statusId));
  const [priority, setPriority] = useState((item.priority ?? "medium") as Priority);
  const [assignees, setAssignees] = useState(item.assigneeIds ?? []);
  const [due, setDue] = useState(item.dueInDays == null ? "" : String(item.dueInDays));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const input = { name, title, description, statusId, priority, assigneeIds: assignees, dueInDays: due === "" ? null : Number(due) };
        start(async () => {
          const r = item.id ? await updateTemplateAction(item.id, input) : await createTemplateAction(projectId, input);
          if (r.error) return setError(r.error);
          if (fromTask) {
            setSaved(true);
            setTimeout(onDone, 900);
          } else onDone();
        });
      }}
    >
      {!fromTask && <BackLink onClick={onDone} />}
      <div>
        <Label htmlFor="tp-name">Template name</Label>
        <Input id="tp-name" required maxLength={80} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Blog post, Bug report" />
      </div>
      <TaskFields prefix="tp" titleRequired={false} {...{ title, setTitle, description, setDescription, statusId, setStatusId, priority, setPriority, assignees, setAssignees, statuses, members, personal }} />
      <div>
        <Label htmlFor="tp-due">Due after (days)</Label>
        <Input id="tp-due" type="number" min={0} max={365} inputMode="numeric" value={due} onChange={(e) => setDue(e.target.value)} placeholder="No due date" />
        <p className="mt-1 text-xs text-zinc-500">Counted from the day you use the template. 0 means due that same day.</p>
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={pending || saved}>
          {pending ? <Spinner /> : <LayoutTemplate size={16} />} {saved ? "Saved" : item.id ? "Save" : "Create template"}
        </Button>
      </div>
    </form>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="-mt-2 flex cursor-pointer items-center gap-1 text-sm text-zinc-400 hover:text-zinc-100">
      <ArrowLeft size={14} /> Back
    </button>
  );
}
