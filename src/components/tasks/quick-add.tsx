"use client";

import { useRef, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { createTaskAction } from "@/app/actions/tasks";
import { Spinner } from "@/components/motion";
import type { StatusLite } from "./bits";
import { clipboardFiles } from "./file-drop";

/** Type a title, press Enter: the task is created in this status and the field clears, ready for the next one. */
export function QuickAdd({ projectId, status, onPasteFiles }: { projectId: string; status: StatusLite; onPasteFiles: (files: File[], title: string) => void }) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLInputElement>(null);

  const add = () => {
    const t = title.trim();
    if (!t) return;
    setTitle("");
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("projectId", String(projectId));
      fd.set("title", t);
      fd.set("statusId", String(status.id));
      const r = await createTaskAction(fd);
      if (r.error) {
        setError(r.error);
        setTitle((cur) => cur || t);
      }
    });
  };

  return (
    <div className="border-t border-white/[0.05]">
      <label className="flex cursor-text items-center gap-3 px-4 py-2 text-zinc-500 focus-within:text-zinc-300">
        {pending ? <Spinner /> : <Plus size={15} className="shrink-0" />}
        <input
          ref={ref}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onPaste={(e) => {
            const files = clipboardFiles(e.nativeEvent);
            if (!files.length) return;
            e.preventDefault();
            onPasteFiles(files, title.trim());
            setTitle("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            } else if (e.key === "Escape") {
              setTitle("");
              ref.current?.blur();
            }
          }}
          maxLength={200}
          placeholder={`Add a task to ${status.name}…`}
          aria-label={`Quick add to ${status.name}`}
          className="min-w-0 flex-1 bg-transparent py-1 text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
        />
        {title.trim() && <span className="hidden text-[11px] text-zinc-500 sm:block">Enter to add</span>}
      </label>
      {error && <p className="px-4 pb-2 text-xs text-red-300">{error}</p>}
    </div>
  );
}
