"use client";

import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LayoutTemplate, Plus, Repeat } from "lucide-react";
import { createTaskAction } from "@/app/actions/tasks";
import { createRecurrenceAction, listRepeatsAction } from "@/app/actions/recurring";
import type { Priority } from "@/lib/task-meta";
import { addDays, describeDays, nextOccurrence, type TemplateInfo } from "@/lib/recurring-shared";
import { Modal } from "@/components/modal";
import { Button, Input, Label, Textarea } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { Toggle } from "@/components/toggle";
import { FormError, Spinner } from "@/components/motion";
import { StatusDot, type MemberLite, type StatusLite } from "./bits";
import { AssigneeMenu } from "./assignee-menu";
import { RequesterPicker } from "./requester-picker";
import { FileDrop, clipboardFiles } from "./file-drop";
import { MAX_UPLOAD_BYTES } from "@/lib/task-meta";
import { PriorityPicker, RepeatFields, formatDay, localToday, type RepeatValue } from "./repeat-fields";

type Props = {
  open: boolean;
  onClose: () => void;
  projectId: string;
  statuses: StatusLite[];
  members: MemberLite[];
  personal?: boolean;
  initialStatusId: number | null;
  onCreated: (id: string) => void;
  /** Prefill from a paste on the list: the quick-add text and the pasted files. */
  initialTitle?: string;
  initialFiles?: File[];
  /** Prefill the due date (YYYY-MM-DD), e.g. from a day in the calendar. */
  initialDueDate?: string;
  /** A schedule was saved but no task is due today. */
  onRepeatSaved?: (message: string) => void;
};

export function NewTaskModal(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title="New task">
      {/* Remount per opening so the form starts fresh. */}
      {props.open && <NewTaskForm {...props} />}
    </Modal>
  );
}

function NewTaskForm({ onClose, projectId, statuses, members, personal, initialStatusId, onCreated, onRepeatSaved, initialTitle, initialFiles, initialDueDate }: Props) {
  const [title, setTitle] = useState(initialTitle ?? "");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [statusId, setStatusId] = useState<number>(initialStatusId ?? statuses[0]?.id ?? -1);
  const [assignees, setAssignees] = useState<number[]>([]);
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState(initialDueDate ?? "");
  const [requesterId, setRequesterId] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [repeat, setRepeat] = useState(false);
  const [schedule, setSchedule] = useState<RepeatValue>({ days: [1, 2, 3, 4, 5], startDate: localToday(), endDate: null, waitForDone: false });
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // ⌘V / Ctrl+V anywhere in the form: files and images become attachments.
  // Plain text is left alone, so it pastes into whichever field has focus as usual.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const pasted = clipboardFiles(e);
      if (!pasted.length) return;
      e.preventDefault();
      if (repeat) return setError("Repeating tasks can't have attachments. Turn off Repeat to attach files.");
      const tooBig = pasted.filter((f) => f.size > MAX_UPLOAD_BYTES);
      setError(tooBig.length ? `${tooBig.map((f) => f.name).join(", ")} ${tooBig.length === 1 ? "is" : "are"} over 50 MB.` : null);
      setFiles((cur) => [...cur, ...pasted.filter((f) => f.size <= MAX_UPLOAD_BYTES)]);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [repeat]);

  useEffect(() => {
    let live = true;
    listRepeatsAction(projectId).then((r) => live && setTemplates(r.templates)).catch(() => {});
    return () => {
      live = false;
    };
  }, [projectId]);

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setTitle(t.title);
    setDescription(t.description);
    setPriority(t.priority as Priority);
    if (t.statusId != null && statuses.some((s) => s.id === t.statusId)) setStatusId(t.statusId);
    setAssignees(t.assigneeIds.filter((a) => members.some((m) => m.id === a)));
    setDueDate(t.dueInDays != null ? addDays(localToday(), t.dueInDays) : "");
  };

  const submit = () =>
    start(async () => {
      if (repeat) {
        const r = await createRecurrenceAction(projectId, {
          title,
          description,
          priority,
          statusId,
          assigneeIds: personal ? [] : assignees,
          ...schedule,
        });
        if (r.error) return setError(r.error);
        onClose();
        if (r.taskId) onCreated(r.taskId);
        else {
          const next = nextOccurrence(schedule.days, schedule.startDate, schedule.endDate, localToday());
          onRepeatSaved?.(`“${title.trim()}” will repeat ${describeDays(schedule.days)}.${next ? ` The first one appears on ${formatDay(next)}.` : ""}`);
        }
        return;
      }
      const fd = new FormData();
      fd.set("projectId", projectId);
      fd.set("title", title);
      fd.set("description", description);
      fd.set("statusId", String(statusId));
      fd.set("priority", priority);
      if (startDate) fd.set("startDate", startDate);
      if (dueDate) fd.set("dueDate", dueDate);
      if (requesterId) fd.set("requesterId", requesterId);
      assignees.forEach((a) => fd.append("assignees", String(a)));
      files.forEach((f) => fd.append("files", f));
      const r = await createTaskAction(fd);
      if (r.error) return setError(r.error);
      onClose();
      if (r.id) onCreated(r.id);
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-4"
    >
      {templates.length > 0 && (
        <div>
          <Label>Start from a template</Label>
          <SelectMenu
            label="Template"
            value={templateId}
            onChange={applyTemplate}
            options={[
              { value: "", label: "Blank task", icon: <Plus size={14} className="text-zinc-500" /> },
              ...templates.map((t) => ({ value: t.id, label: t.name, icon: <LayoutTemplate size={14} className="text-violet-300" /> })),
            ]}
          />
        </div>
      )}
      <div>
        <Label htmlFor="nt-title">Title</Label>
        <Input id="nt-title" name="title" required maxLength={200} autoFocus placeholder="What needs doing?" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="nt-desc">Description</Label>
        <Textarea id="nt-desc" name="description" placeholder="Add details, links or steps (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Status</Label>
          <SelectMenu
            label="Status"
            value={statusId}
            onChange={setStatusId}
            options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))}
          />
        </div>
        {!repeat && (
          <div>
            <Label htmlFor="nt-start">Start date</Label>
            <Input id="nt-start" name="startDate" type="date" value={startDate} max={dueDate || undefined} onChange={(e) => setStartDate(e.target.value)} className="[color-scheme:inherit]" />
          </div>
        )}
        {!repeat && (
          <div>
            <Label htmlFor="nt-due">Due date</Label>
            <Input id="nt-due" name="dueDate" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="[color-scheme:inherit]" />
          </div>
        )}
      </div>
      <div>
        <Label>Priority</Label>
        <PriorityPicker value={priority} onChange={setPriority} layoutId="nt-priority" />
      </div>
      {!personal && (
        <div>
          <Label>Assignees</Label>
          <AssigneeMenu members={members} value={assignees} onChange={setAssignees} />
        </div>
      )}
      {!repeat && (
        <div>
          <Label>Requested by</Label>
          <RequesterPicker value={requesterId} onChange={setRequesterId} />
        </div>
      )}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Toggle checked={repeat} onChange={setRepeat} label="Repeat this task" />
          <Repeat size={14} className="text-zinc-500" />
        </div>
        <AnimatePresence initial={false}>
          {repeat && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <RepeatFields value={schedule} onChange={setSchedule} idPrefix="nt" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!repeat && (
        <div>
          <Label>Attachments</Label>
          <FileDrop files={files} onChange={setFiles} compact pasteHint />
        </div>
      )}
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner /> : repeat ? <Repeat size={16} /> : <Plus size={16} />} {repeat ? "Create repeating task" : "Create task"}
        </Button>
      </div>
    </form>
  );
}
