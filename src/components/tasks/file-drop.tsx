"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { formatBytes, MAX_UPLOAD_BYTES } from "@/lib/task-meta";
import { cn } from "@/components/ui";

/**
 * Files (or images) on the clipboard in a paste event, or [] when it holds only text.
 * Screenshots arrive as "image.png", so they get a dated name instead.
 */
export function clipboardFiles(e: ClipboardEvent): File[] {
  const data = e.clipboardData;
  if (!data) return [];
  // Some apps (Excel, Word) put a picture of copied text next to the text itself; that counts as text.
  const fromItems = () =>
    data.types.includes("text/plain") ? [] : Array.from(data.items ?? []).filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter((f): f is File => !!f);
  const list = data.files?.length && !(data.types.includes("text/plain") && data.types.includes("text/rtf")) ? Array.from(data.files) : fromItems();
  const stamp = new Date().toLocaleString("sv-SE").slice(0, 16).replace(" ", " at ").replace(":", ".");
  return list.map((f, i) => {
    if (f.name && !/^image\.(png|jpe?g|gif|webp|tiff?)$/i.test(f.name)) return f;
    const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
    return new File([f], `Pasted image ${stamp}${list.length > 1 ? ` (${i + 1})` : ""}.${ext}`, { type: f.type, lastModified: f.lastModified });
  });
}

/** Drag-and-drop file chooser. Keeps chosen files in state for the parent to send. */
export function FileDrop({ files, onChange, compact, pasteHint }: { files: File[]; onChange: (f: File[]) => void; compact?: boolean; pasteHint?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    const tooBig = incoming.filter((f) => f.size > MAX_UPLOAD_BYTES);
    setError(tooBig.length ? `${tooBig.map((f) => f.name).join(", ")} ${tooBig.length === 1 ? "is" : "are"} over 50 MB.` : null);
    onChange([...files, ...incoming.filter((f) => f.size <= MAX_UPLOAD_BYTES)]);
  };

  return (
    <div>
      <input ref={input} type="file" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <motion.div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
        animate={{ scale: over ? 1.02 : 1 }}
        className={cn(
          "flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed text-sm transition-colors",
          compact ? "px-3 py-2" : "px-4 py-5",
          over ? "border-violet-400 bg-violet-500/10 text-violet-200" : "border-white/15 text-zinc-500 hover:border-white/30 hover:text-zinc-300",
        )}
      >
        <FileUp size={16} /> {over ? "Drop to attach" : pasteHint ? "Drop, paste (⌘V) or click to attach" : "Drop files or click to attach"}
      </motion.div>
      {error && <p className="mt-1.5 text-xs text-red-300">{error}</p>}
      <AnimatePresence initial={false}>
        {files.map((f, i) => (
          <motion.div
            key={`${f.name}-${i}`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-1.5 flex items-center gap-2 rounded-lg bg-white/[0.04] px-3 py-1.5 text-xs"
          >
            <span className="min-w-0 flex-1 truncate text-zinc-300">{f.name}</span>
            <span className="text-zinc-500">{formatBytes(f.size)}</span>
            <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="cursor-pointer text-zinc-500 hover:text-white" aria-label={`Remove ${f.name}`}>
              <X size={13} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
