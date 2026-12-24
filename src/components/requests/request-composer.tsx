"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, useTransition } from "react";
import { CalendarDays, Check, Send, Sparkles } from "lucide-react";
import { submitRequestAction } from "@/app/actions/request-pages";
import { MAX_REQUEST_FILES, MAX_REQUEST_FILE_BYTES } from "@/lib/request-pages-shared";
import { PRIORITY_META, type Priority } from "@/lib/task-meta";
import { FileDrop, clipboardFiles } from "@/components/tasks/file-drop";
import { FormError, Spinner, spring } from "@/components/motion";
import { Button, Card, Input, Label, Textarea, cn } from "@/components/ui";

const URGENCY: { value: Priority; label: string }[] = [
  { value: "low", label: "No rush" },
  { value: "medium", label: "Normal" },
  { value: "high", label: "Soon" },
  { value: "urgent", label: "Urgent" },
];

/** The new request form: one line until it's touched, then it unfolds. */
export function RequestComposer({ token, onSent }: { token: string; onSent: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const changeFiles = (next: File[]) => {
    const big = next.find((f) => f.size > MAX_REQUEST_FILE_BYTES);
    setError(big ? `“${big.name}” is over 10 MB.` : next.length > MAX_REQUEST_FILES ? `You can add up to ${MAX_REQUEST_FILES} files.` : null);
    setFiles(next.filter((f) => f.size <= MAX_REQUEST_FILE_BYTES).slice(0, MAX_REQUEST_FILES));
  };

  const submit = () =>
    start(async () => {
      const form = new FormData();
      form.set("title", title);
      form.set("details", details);
      form.set("priority", priority);
      form.set("dueDate", dueDate);
      files.forEach((f) => form.append("files", f));
      const r = await submitRequestAction(token, form).catch(() => ({ error: "Couldn't reach the server. Check your connection and try again.", id: undefined }));
      if (r.error || !r.id) return setError(r.error ?? "Your request wasn't sent. Please try again.");
      setError(null);
      setTitle("");
      setDetails("");
      setPriority("medium");
      setDueDate("");
      setFiles([]);
      setOpen(false);
      setSent(true);
      input.current?.blur();
      setTimeout(() => setSent(false), 3200);
      onSent(r.id);
    });

  return (
    <motion.div className="group relative" initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...spring, delay: 0.25 }}>
      {/* A slow glow that brightens while writing. */}
      <motion.div
        aria-hidden
        className="absolute -inset-px rounded-[17px] bg-gradient-to-r from-violet-500 via-fuchsia-500 to-violet-500 bg-[length:200%_100%] blur-md"
        animate={{ backgroundPosition: ["0% 0%", "200% 0%"], opacity: open ? 0.5 : 0.22 }}
        transition={{ backgroundPosition: { duration: 7, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.4 } }}
      />
      <Card className="relative overflow-hidden bg-zinc-900/90 p-4 sm:p-5">
        <form
          aria-label="New request"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          onPaste={(e) => {
            const pasted = clipboardFiles(e.nativeEvent);
            if (!pasted.length) return;
            e.preventDefault();
            setOpen(true);
            changeFiles([...files, ...pasted]);
          }}
        >
          <div className="flex items-center gap-3">
            <motion.span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent"
              animate={open ? { rotate: [0, -12, 12, 0], scale: [1, 1.12, 1] } : { rotate: 0, scale: 1 }}
              transition={{ duration: 0.5 }}
            >
              <Sparkles size={18} />
            </motion.span>
            <input
              ref={input}
              value={title}
              maxLength={200}
              onFocus={() => setOpen(true)}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What do you need?"
              aria-label="What do you need?"
              className="min-w-0 flex-1 bg-transparent py-2 text-lg font-medium text-white outline-none placeholder:text-zinc-500"
            />
            {!open && <Button type="button" onClick={() => input.current?.focus()} className="max-sm:hidden">New request</Button>}
          </div>
          <AnimatePresence initial={false}>
            {open && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="-mx-1 overflow-hidden px-1">
                <motion.div className="space-y-4 pb-1 pt-4" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06, delayChildren: 0.08 } } }}>
                  <Row>
                    <Label htmlFor="req-details">Details</Label>
                    <Textarea id="req-details" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Anything that helps: links, what it's for, what good looks like…" />
                  </Row>
                  <Row className="grid gap-4 sm:grid-cols-[1fr_auto]">
                    <div role="radiogroup" aria-label="How urgent is it?">
                      <Label>How urgent is it?</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {URGENCY.map((u) => {
                          const on = u.value === priority;
                          return (
                            <motion.button
                              key={u.value}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              whileTap={{ scale: 0.92 }}
                              onClick={() => setPriority(u.value)}
                              className={cn("relative flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm transition-colors", on ? "border-transparent text-white" : "border-white/10 text-zinc-400 hover:text-zinc-200")}
                            >
                              {on && <motion.span layoutId="urgency" transition={spring} className="absolute inset-0 rounded-xl border border-violet-400/60 bg-violet-500/20" />}
                              <span className="relative h-2 w-2 rounded-full" style={{ background: PRIORITY_META[u.value].color }} />
                              <span className="relative">{u.label}</span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="req-due"><span className="inline-flex items-center gap-1.5"><CalendarDays size={12} /> Needed by</span></Label>
                      <Input id="req-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="[color-scheme:inherit] sm:w-44" />
                    </div>
                  </Row>
                  <Row><FileDrop files={files} onChange={changeFiles} pasteHint /></Row>
                  <FormError message={error} />
                  <Row className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={() => { setOpen(false); setError(null); }}>Not now</Button>
                    <Button type="submit" disabled={pending || !title.trim()}>{pending ? <Spinner /> : <Send size={15} />} Send request</Button>
                  </Row>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
        <AnimatePresence>
          {sent && (
            <motion.div role="status" className="absolute inset-0 flex items-center justify-center gap-3 bg-zinc-900" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10 }}>
              <motion.span className="absolute text-violet-300" initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: 320, y: -70, opacity: 0, rotate: 18 }} transition={{ duration: 0.9, ease: "easeIn" }}>
                <Send size={22} />
              </motion.span>
              <motion.span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.35 }}>
                <Check size={17} strokeWidth={3} />
              </motion.span>
              <motion.p className="font-medium" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.45 }}>Sent! We&apos;re on it.</motion.p>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </motion.div>
  );
}

function Row({ className, children }: { className?: string; children: React.ReactNode }) {
  return <motion.div className={className} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: spring } }}>{children}</motion.div>;
}
