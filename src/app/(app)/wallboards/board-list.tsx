"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { CopyPlus, ExternalLink, MonitorPlay, Pencil, Plus, Trash2, Tv } from "lucide-react";
import { createWallboardAction, deleteWallboardAction, duplicateWallboardAction, setWallboardEnabledAction } from "@/app/actions/wallboards";
import { Modal } from "@/components/modal";
import { FormError, Spinner } from "@/components/motion";
import { PageHeader } from "@/components/page-header";
import { Toggle } from "@/components/toggle";
import { Button, Card, cn, Input, Label } from "@/components/ui";
import { WallScreen } from "@/components/wall/screen";
import { TEMPLATES, templateConfig, type WallPayload } from "@/lib/wallboards-shared";
import { CopyLink } from "./link-tools";

type Item = { id: string; name: string; enabled: boolean; url: string; screens: number; pages: number; payload: WallPayload };

export function BoardList({ boards }: { boards: Item[] }) {
  const [creating, setCreating] = useState(false);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Wallboards"
        subtitle="Live, full-screen dashboards for a TV. Each one has its own public link."
        actions={<Button onClick={() => setCreating(true)}><Plus size={16} /> New wallboard</Button>}
      />
      {boards.length === 0 ? (
        <Card className="flex flex-col items-center p-14 text-center">
          <motion.span className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent" animate={{ y: [0, -10, 0], rotate: [0, -5, 5, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
            <Tv size={38} />
          </motion.span>
          <p className="text-lg font-medium">Put your team&apos;s work on the big screen</p>
          <p className="mt-1 max-w-md text-sm text-zinc-400">Pick a starting layout, make it yours, then open its link on any TV or tablet.</p>
          <Button className="mt-6" onClick={() => setCreating(true)}><Plus size={16} /> New wallboard</Button>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <AnimatePresence>
            {boards.map((b, i) => (
              <motion.div key={b.id} layout initial={{ opacity: 0, y: 30, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: "spring", stiffness: 240, damping: 24, delay: i * 0.07 }}>
                <BoardCard board={b} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New wallboard" className="max-w-2xl">
        <NewBoard />
      </Modal>
    </div>
  );
}

function BoardCard({ board: b }: { board: Item }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [removing, setRemoving] = useState(false);
  return (
    <Card className="group overflow-hidden">
      <Link href={`/wallboards/${b.id}`} className="relative block aspect-video overflow-hidden" aria-label={`Edit ${b.name}`}>
        <motion.div className={cn("pointer-events-none h-full w-full transition-[filter] duration-500", !b.enabled && "grayscale brightness-50")} whileHover={{ scale: 1.03 }} transition={{ type: "spring", stiffness: 200, damping: 20 }} inert>
          <WallScreen payload={b.payload} pageId={b.payload.config.pages[0].id} still />
        </motion.div>
      </Link>
      <div className="p-5">
        <div className="mb-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{b.name}</p>
            <p className="flex items-center gap-2 text-xs text-zinc-500">
              {b.screens > 0 && <motion.span className="h-2 w-2 rounded-full bg-emerald-400" animate={{ scale: [1, 1.5, 1], opacity: [1, 0.5, 1] }} transition={{ duration: 1.8, repeat: Infinity }} />}
              {b.enabled ? (b.screens ? `Open on ${b.screens} screen${b.screens === 1 ? "" : "s"}` : "Link is on") : "Link is off"} · {b.pages} page{b.pages === 1 ? "" : "s"}
            </p>
          </div>
          <Toggle label="" checked={b.enabled} disabled={pending} onChange={(v) => start(() => setWallboardEnabledAction(b.id, v))} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyLink url={b.url} className="px-3 py-2" />
          <a href={b.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/10"><ExternalLink size={15} /> Open</a>
          <span className="ml-auto flex items-center gap-1">
            <Link href={`/wallboards/${b.id}`} className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white" title="Edit" aria-label={`Edit ${b.name}`}><Pencil size={16} /></Link>
            <button disabled={pending} onClick={() => start(async () => router.push(`/wallboards/${(await duplicateWallboardAction(b.id)).id}`))} className="cursor-pointer rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white" title="Duplicate" aria-label={`Duplicate ${b.name}`}><CopyPlus size={16} /></button>
            <button disabled={pending} onClick={() => setRemoving(true)} className="cursor-pointer rounded-lg p-2 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-300" title="Delete" aria-label={`Delete ${b.name}`}><Trash2 size={16} /></button>
          </span>
        </div>
      </div>
      <Modal open={removing} onClose={() => setRemoving(false)} title="Delete wallboard" className="max-w-md">
        <p className="text-sm text-zinc-300">“{b.name}” and its link will be gone for good, and any screen showing it will go blank. Your tasks aren&apos;t affected.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRemoving(false)}>Cancel</Button>
          <Button variant="danger" disabled={pending} onClick={() => start(async () => { await deleteWallboardAction(b.id); setRemoving(false); })}>{pending ? <Spinner /> : <Trash2 size={15} />} Delete</Button>
        </div>
      </Modal>
    </Card>
  );
}

function NewBoard() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<string>("overview");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createWallboardAction(name, template);
          if (r.id) router.push(`/wallboards/${r.id}?new=1`);
          else setError(r.error);
        });
      }}
    >
      <Label htmlFor="wall-name">Name</Label>
      <Input id="wall-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus placeholder="Office TV" />
      <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wider text-zinc-400">Start from</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Starting layout">
        {TEMPLATES.map((t, i) => (
          <motion.button
            key={t.id} type="button" role="radio" aria-checked={template === t.id} onClick={() => setTemplate(t.id)}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 22, delay: i * 0.05 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.96 }}
            className={cn("cursor-pointer rounded-xl border p-3 text-left transition-colors", template === t.id ? "border-violet-400/70 bg-violet-500/10" : "border-white/10 bg-white/[0.03] hover:border-white/20")}
          >
            <MiniLayout id={t.id} on={template === t.id} />
            <span className="mt-2.5 block text-sm font-medium">{t.name}</span>
            <span className="block text-xs text-zinc-400">{t.hint}</span>
          </motion.button>
        ))}
      </div>
      <FormError message={error} className="mt-4" />
      <div className="mt-6 flex justify-end">
        <Button type="submit" disabled={pending}>{pending ? <Spinner /> : <MonitorPlay size={16} />} Create</Button>
      </div>
    </form>
  );
}

/** A tiny sketch of a template's first page. */
function MiniLayout({ id, on }: { id: (typeof TEMPLATES)[number]["id"]; on: boolean }) {
  const [widgets] = useState(() => templateConfig(id).pages[0].widgets);
  return (
    <span className="relative block aspect-video overflow-hidden rounded-md bg-zinc-950">
      {widgets.map((w, i) => (
        <span key={w.id} className="absolute p-px" style={{ left: `${(w.x / 12) * 100}%`, top: `${(w.y / 8) * 100}%`, width: `${(w.w / 12) * 100}%`, height: `${(w.h / 8) * 100}%` }}>
          <motion.span className="block h-full w-full rounded-[3px] bg-violet-400" animate={on ? { opacity: [0.35, 0.95, 0.35] } : { opacity: 0.25 }} transition={on ? { duration: 1.8, delay: i * 0.12, repeat: Infinity } : undefined} />
        </span>
      ))}
    </span>
  );
}
