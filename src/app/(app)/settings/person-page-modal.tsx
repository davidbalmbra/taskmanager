"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { resetPageLinkAction, updatePersonPageAction } from "@/app/actions/request-pages";
import type { PersonPage } from "@/lib/request-pages-shared";
import { Modal } from "@/components/modal";
import { SelectMenu } from "@/components/popover";
import { Toggle } from "@/components/toggle";
import { FormError, Spinner } from "@/components/motion";
import { Button, Input, Label, Textarea } from "@/components/ui";

export type PageChoices = { projects: { id: string; name: string }[]; themes: { id: string; name: string; colors: [string, string] }[]; defaultProjectName: string };

/** Copies a link, with a tick that pops in. Falls back to selecting text where the clipboard is blocked (plain http). */
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.position = "fixed";
      t.style.opacity = "0";
      (document.querySelector('[role="dialog"]') ?? document.body).appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return { copied, copy };
}

export function CopyIcon({ copied, size = 14 }: { copied: boolean; size?: number }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span key={String(copied)} className="flex" initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, rotate: 60 }} transition={{ duration: 0.14 }}>
        {copied ? <Check size={size} className="text-emerald-400" /> : <Copy size={size} />}
      </motion.span>
    </AnimatePresence>
  );
}

/** An admin's controls for one person's request page. */
export function PersonPageModal({ person, page, baseUrl, choices, onClose }: { person: { id: string; name: string } | null; page: PersonPage | undefined; baseUrl: string; choices: PageChoices; onClose: () => void }) {
  return (
    <Modal open={!!person && !!page} onClose={onClose} title={person ? `${person.name}'s page` : "Request page"}>
      {person && page && <PageForm key={person.id} id={person.id} name={person.name} page={page} baseUrl={baseUrl} choices={choices} onClose={onClose} />}
    </Modal>
  );
}

function PageForm({ id, name, page, baseUrl, choices, onClose }: { id: string; name: string; page: PersonPage; baseUrl: string; choices: PageChoices; onClose: () => void }) {
  const [enabled, setEnabled] = useState(page.enabled);
  const [message, setMessage] = useState(page.message);
  const [theme, setTheme] = useState(page.theme ?? "");
  const [projectId, setProjectId] = useState(page.projectId ?? "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { copied, copy } = useCopy();
  const url = `${baseUrl}/r/${page.token}`;
  const first = name.split(" ")[0];

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updatePersonPageAction(id, { enabled, message, theme: theme || null, projectId: projectId || null });
          if (r.error) return setError(r.error);
          onClose();
        });
      }}
    >
      <div>
        <Label htmlFor="page-link">Private link</Label>
        <div className="flex gap-2">
          <Input id="page-link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 font-mono text-xs" />
          <Button type="button" variant="subtle" onClick={() => copy(url)}><CopyIcon copied={copied} /> {copied ? "Copied" : "Copy"}</Button>
          <a href={url} target="_blank" rel="noreferrer" title="Open the page" aria-label="Open the page" className="flex w-[42px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"><ExternalLink size={15} /></a>
        </div>
        <p suppressHydrationWarning className="mt-1.5 text-xs text-zinc-500">
          Anyone with this link can see {first}&apos;s requests and send new ones. {page.viewedAt ? `Last opened ${new Date(page.viewedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : "Not opened yet."}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {confirming ? (
            <>
              <span className="text-amber-200">The old link will stop working straight away.</span>
              <Button type="button" variant="danger" className="px-2.5 py-1 text-xs" disabled={pending} onClick={() => start(async () => { await resetPageLinkAction(id); setConfirming(false); })}>{pending && <Spinner />} Make a new link</Button>
              <Button type="button" variant="ghost" className="px-2.5 py-1 text-xs" onClick={() => setConfirming(false)}>Keep it</Button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="flex cursor-pointer items-center gap-1.5 text-zinc-400 hover:text-white"><RefreshCw size={12} /> Replace the link</button>
          )}
        </div>
      </div>
      <Toggle checked={enabled} onChange={setEnabled} label={enabled ? "Page is on" : "Page is off"} />
      <div>
        <Label htmlFor="page-message">Message at the top</Label>
        <Textarea id="page-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} placeholder={`A note just for ${first}. Leave empty for none.`} className="min-h-20" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Theme</Label>
          <SelectMenu
            label="Theme"
            value={theme}
            onChange={setTheme}
            options={[{ value: "", label: "Same as the app" }, ...choices.themes.map((t) => ({ value: t.id, label: t.name, icon: <span className="h-3.5 w-3.5 rounded-full" style={{ background: `linear-gradient(135deg, ${t.colors[0]}, ${t.colors[1]})` }} /> }))]}
          />
        </div>
        <div>
          <Label>New requests go to</Label>
          <SelectMenu label="New requests go to" value={projectId} onChange={setProjectId} options={[{ value: "", label: `Default (${choices.defaultProjectName})` }, ...choices.projects.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending && <Spinner />} Save</Button>
      </div>
    </form>
  );
}
