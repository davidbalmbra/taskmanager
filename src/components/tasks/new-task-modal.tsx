"use client";

import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { Plus } from "lucide-react";
import { createTaskAction } from "@/app/actions/tasks";
import { PRIORITIES, PRIORITY_META, type Priority } from "@/lib/task-meta";
import { Modal } from "@/components/modal";
import { Button, Input, Label, Textarea, cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { FormError, Spinner } from "@/components/motion";
import { PriorityIcon, StatusDot, type MemberLite, type StatusLite } from "./bits";
import { AssigneeMenu } from "./assignee-menu";
import { FileDrop } from "./file-drop";

type Props = {
  open: boolean;
  onClose: () => void;
  projectId: string;
  statuses: StatusLite[];
  members: MemberLite[];
  personal?: boolean;
  initialStatusId: number | null;
  onCreated: (id: string) => void;
};

export function NewTaskModal(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title="New task">
      {/* Remount per opening so the form starts fresh. */}
      {props.open && <NewTaskForm {...props} />}
    </Modal>
  );
}

function NewTaskForm({ onClose, projectId, statuses, members, personal, initialStatusId, onCreated }: Props) {
  const [priority, setPriority] = useState<Priority>("medium");
  const [statusId, setStatusId] = useState<number>(initialStatusId ?? statuses[0]?.id ?? -1);
  const [assignees, setAssignees] = useState<number[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("projectId", String(projectId));
        fd.set("priority", priority);
        assignees.forEach((a) => fd.append("assignees", String(a)));
        files.forEach((f) => fd.append("files", f));
        start(async () => {
          const r = await createTaskAction(fd);
          if (r.error) return setError(r.error);
          onClose();
          if (r.id) onCreated(r.id);
        });
      }}
      className="space-y-4"
    >
      <div>
        <Label htmlFor="nt-title">Title</Label>
        <Input id="nt-title" name="title" required maxLength={200} autoFocus placeholder="What needs doing?" />
      </div>
      <div>
        <Label htmlFor="nt-desc">Description</Label>
        <Textarea id="nt-desc" name="description" placeholder="Add details, links or steps (optional)" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Status</Label>
          <input type="hidden" name="statusId" value={statusId} />
          <SelectMenu
            label="Status"
            value={statusId}
            onChange={setStatusId}
            options={statuses.map((s) => ({ value: s.id, label: s.name, icon: <StatusDot c={s.color} /> }))}
          />
        </div>
        <div>
          <Label htmlFor="nt-due">Due date</Label>
          <Input id="nt-due" name="dueDate" type="date" className="[color-scheme:inherit]" />
        </div>
      </div>
      <div>
        <Label>Priority</Label>
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriority(p)}
              className={cn("relative flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs", priority === p ? "text-white" : "text-zinc-400 hover:text-zinc-200")}
            >
              {priority === p && <motion.span layoutId="nt-priority" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
              <span className="relative flex items-center gap-1"><PriorityIcon p={p} /> {PRIORITY_META[p].label}</span>
            </button>
          ))}
        </div>
      </div>
      {!personal && (
        <div>
          <Label>Assignees</Label>
          <AssigneeMenu members={members} value={assignees} onChange={setAssignees} />
        </div>
      )}
      <div>
        <Label>Attachments</Label>
        <FileDrop files={files} onChange={setFiles} compact />
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? <Spinner /> : <Plus size={16} />} Create task</Button>
      </div>
    </form>
  );
}
