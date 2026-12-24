"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, ExternalLink, Link2, MonitorSmartphone, Plus, Redo2, RefreshCw, Save, Trash2, Undo2 } from "lucide-react";
import { newWallboardLinkAction, previewWallboardAction, saveWallboardAction, setWallboardEnabledAction } from "@/app/actions/wallboards";
import { LIVE_EVENT } from "@/components/live-updates";
import { Modal } from "@/components/modal";
import { Spinner } from "@/components/motion";
import { Toggle } from "@/components/toggle";
import { Button, Card, cn, Input } from "@/components/ui";
import { place, WallScreen } from "@/components/wall/screen";
import { COLS, findSpot, makeWidget, MAX_PAGES, MAX_WIDGETS, newId, placeWidget, ROWS, widgetDef, widgetTitle, type Rect, type WallConfig, type WallPage, type WallPayload, type Widget, type WidgetType } from "@/lib/wallboards-shared";
import { CopyLink } from "../link-tools";
import { AddPanel, LookPanel, WidgetPanel, type Choices } from "./panels";

type Doc = { name: string; config: WallConfig };
type Tab = "add" | "widget" | "look";
type Drag = { id: string; mode: "move" | "resize"; layout: Widget[]; rect: Rect; ok: boolean };

export function BoardEditor({ board, base, token: firstToken, initial, justMade, projects, statuses, themes }: {
  board: { id: string; name: string; enabled: boolean; config: WallConfig };
  base: string;
  token: string;
  initial: WallPayload;
  /** Straight after creating it: show the public link. */
  justMade: boolean;
} & Choices) {
  const [doc, setDoc] = useState<Doc>({ name: board.name, config: board.config });
  const [saved, setSaved] = useState<Doc>(doc);
  const [past, setPast] = useState<Doc[]>([]);
  const [future, setFuture] = useState<Doc[]>([]);
  const lastKind = useRef("");
  const [payload, setPayload] = useState(initial);
  const [pageId, setPageId] = useState(board.config.pages[0].id);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("add");
  const [shape, setShape] = useState<"tv" | "portrait">("tv");
  const [token, setToken] = useState(firstToken);
  const [enabled, setEnabled] = useState(board.enabled);
  const [sharing, setSharing] = useState(justMade);
  const [note, setNote] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const url = `${base}/wall/${token}`;

  const { config } = doc;
  const page = config.pages.find((p) => p.id === pageId) ?? config.pages[0];
  const widget = page.widgets.find((w) => w.id === selected) ?? null;
  const dirty = doc !== saved && JSON.stringify(doc) !== JSON.stringify(saved);

  /** `kind` groups quick changes to the same thing (typing, sliding) into one undo step. */
  const change = useCallback((next: Doc, kind = "") => {
    if (!kind || kind !== lastKind.current) setPast((p) => [...p.slice(-49), doc]);
    lastKind.current = kind;
    setFuture([]);
    setDoc(next);
  }, [doc]);
  const setConfig = (patch: Partial<WallConfig>, kind?: string) => change({ ...doc, config: { ...config, ...patch } }, kind);
  const setWidgets = (widgets: Widget[], kind?: string) => setConfig({ pages: config.pages.map((p) => (p.id === page.id ? { ...p, widgets } : p)) }, kind);
  const undo = useCallback(() => {
    const prev = past.at(-1);
    if (!prev) return;
    lastKind.current = "";
    setPast(past.slice(0, -1));
    setFuture([doc, ...future]);
    setDoc(prev);
  }, [past, future, doc]);
  const redo = useCallback(() => {
    const next = future[0];
    if (!next) return;
    lastKind.current = "";
    setFuture(future.slice(1));
    setPast([...past, doc]);
    setDoc(next);
  }, [past, future, doc]);

  const say = (text: string) => setNote(text);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [note]);

  /* Real data for what's on screen: again after each edit, and when someone changes a task. */
  const run = useRef(0);
  const fetchPreview = useCallback(async (c: WallConfig, name: string) => {
    const mine = ++run.current;
    try {
      const next = await previewWallboardAction(name, c);
      if (mine === run.current) setPayload(next);
    } catch {}
  }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => fetchPreview(config, "preview"), 300);
    return () => clearTimeout(t);
  }, [config, fetchPreview]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const live = () => {
      clearTimeout(t);
      t = setTimeout(() => fetchPreview(config, "preview"), 400);
    };
    window.addEventListener(LIVE_EVENT, live);
    return () => {
      clearTimeout(t);
      window.removeEventListener(LIVE_EVENT, live);
    };
  }, [config, fetchPreview]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = () =>
    startSave(async () => {
      const sent = doc;
      try {
        const r = await saveWallboardAction(board.id, sent.name, sent.config);
        if (r.error) return say(r.error);
        setSaved(sent);
        say("Saved. Open screens have updated.");
      } catch {
        say("Couldn't save. Check your connection and try again.");
      }
    });

  const add = (type: WidgetType) => {
    if (page.widgets.length >= MAX_WIDGETS) return say("This page is full.");
    const def = widgetDef(type);
    let [w, h] = def.size;
    let spot = findSpot(page.widgets, w, h);
    // Try smaller and smaller until it fits a gap.
    while (!spot && (w > def.min[0] || h > def.min[1])) {
      if (w > def.min[0]) w--;
      if (h > def.min[1]) h--;
      spot = findSpot(page.widgets, w, h);
    }
    if (!spot) return say("No room left here. Make something smaller, or add a page.");
    const made = makeWidget(type, spot);
    setWidgets([...page.widgets, made]);
    pick(made.id);
  };
  const pick = (id: string | null) => {
    setSelected(id);
    setTab(id ? "widget" : "add");
  };
  const remove = (id: string) => {
    setWidgets(page.widgets.filter((w) => w.id !== id));
    pick(null);
  };
  const duplicate = (w: Widget) => {
    const spot = findSpot(page.widgets, w.w, w.h);
    if (!spot) return say("No room for a copy. Make something smaller first.");
    const copy = { ...w, ...spot, id: newId() };
    setWidgets([...page.widgets, copy]);
    pick(copy.id);
  };

  /* Pages */
  const setPages = (pages: WallPage[], go?: string) => {
    setConfig({ pages });
    if (go) {
      setPageId(go);
      pick(null);
    }
  };
  const addPage = (from?: WallPage) => {
    const id = newId();
    const made: WallPage = from ? { ...from, id, name: `${from.name} copy`.slice(0, 40), widgets: from.widgets.map((w) => ({ ...w, id: newId() })) } : { id, name: `Page ${config.pages.length + 1}`, widgets: [] };
    setPages([...config.pages, made], id);
  };
  const index = config.pages.indexOf(page);
  const movePage = (by: number) => {
    const pages = [...config.pages];
    const [p] = pages.splice(index, 1);
    pages.splice(index + by, 0, p);
    setPages(pages);
  };

  /* Keyboard: arrows move, Shift+arrows resize, Delete removes, Cmd/Ctrl+Z undoes. */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [role=menu], [role=dialog]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        return e.shiftKey ? redo() : undo();
      }
      if (!widget) return;
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (by) {
        e.preventDefault();
        const next = placeWidget(page.widgets, widget.id, target(widget, e.shiftKey ? "resize" : "move", by[0], by[1]));
        if (next) setWidgets(next, `keys-${widget.id}`);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove(widget.id);
      } else if (e.key === "Escape") pick(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const [drag, setDrag] = useState<Drag | null>(null);
  const shownConfig = drag ? { ...config, pages: config.pages.map((p) => (p.id === page.id ? { ...p, widgets: drag.layout } : p)) } : config;

  return (
    <div className="mx-auto max-w-[1700px]">
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link href="/wallboards" onClick={(e) => { if (dirty && !window.confirm("Leave without saving your changes?")) e.preventDefault(); }} className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white" aria-label="Back to wallboards"><ArrowLeft size={18} /></Link>
        <Input aria-label="Wallboard name" value={doc.name} maxLength={80} onChange={(e) => change({ ...doc, name: e.target.value }, "name")} className="w-full max-w-72 border-transparent bg-transparent px-2 text-xl font-semibold hover:border-white/10" />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <IconButton label="Undo" onClick={undo} disabled={!past.length}><Undo2 size={17} /></IconButton>
          <IconButton label="Redo" onClick={redo} disabled={!future.length}><Redo2 size={17} /></IconButton>
          <IconButton label={shape === "tv" ? "Show as a portrait screen" : "Show as a TV"} onClick={() => setShape(shape === "tv" ? "portrait" : "tv")}><MonitorSmartphone size={17} /></IconButton>
          <Button variant="subtle" onClick={() => setSharing(true)}><Link2 size={16} /> Public link</Button>
          <Button onClick={save} disabled={saving || !dirty}>
            {dirty && !saving && <motion.span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-amber-400" animate={{ scale: [1, 1.35, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />}
            {saving ? <Spinner /> : <Save size={16} />} {dirty ? "Save" : "Saved"}
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <motion.div layout className={cn("relative mx-auto overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/40", shape === "tv" ? "aspect-video w-full" : "aspect-[9/16] h-[75vh]")} transition={{ type: "spring", stiffness: 200, damping: 26 }}>
            <WallScreen
              payload={payload} config={shownConfig} name={doc.name || "Untitled"} pageId={page.id}
              overlay={<Handles page={page} selected={selected} drag={drag} setDrag={setDrag} onPick={pick} onDrop={(layout) => setWidgets(layout)} statuses={statuses} onRemove={remove} />}
            />
            {page.widgets.length === 0 && (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-300">
                <motion.span animate={{ y: [0, -8, 0] }} transition={{ duration: 2, repeat: Infinity }}><Plus size={30} /></motion.span>
                Add your first widget from the list
              </motion.div>
            )}
          </motion.div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {config.pages.map((p) => (
              <motion.button key={p.id} layout onClick={() => { setPageId(p.id); pick(null); }} whileTap={{ scale: 0.95 }} className={cn("relative cursor-pointer rounded-xl px-4 py-2 text-sm transition-colors", p.id === page.id ? "text-white" : "text-zinc-400 hover:text-zinc-200")}>
                {p.id === page.id && <motion.span layoutId="wall-page" className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.08]" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                <span className="relative">{p.name}</span>
              </motion.button>
            ))}
            {config.pages.length < MAX_PAGES && <Button variant="ghost" className="px-3 py-2" onClick={() => addPage()}><Plus size={15} /> Page</Button>}
            <span className="ml-auto flex items-center gap-1">
              <Input aria-label="Page name" value={page.name} maxLength={40} onChange={(e) => setConfig({ pages: config.pages.map((p) => (p.id === page.id ? { ...p, name: e.target.value } : p)) }, `page-${page.id}`)} className="w-36 py-1.5" />
              <IconButton label="Move page earlier" disabled={index === 0} onClick={() => movePage(-1)}><ChevronLeft size={17} /></IconButton>
              <IconButton label="Move page later" disabled={index === config.pages.length - 1} onClick={() => movePage(1)}><ChevronRight size={17} /></IconButton>
              <IconButton label="Duplicate page" disabled={config.pages.length >= MAX_PAGES} onClick={() => addPage(page)}><Copy size={16} /></IconButton>
              <IconButton label="Delete page" disabled={config.pages.length === 1} onClick={() => setPages(config.pages.filter((p) => p.id !== page.id), config.pages[index ? index - 1 : 1].id)}><Trash2 size={16} /></IconButton>
            </span>
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Drag a widget to move it and its corner to resize it. Others make room. {config.pages.length > 1 && `Pages take turns every ${config.rotateSeconds} seconds.`}
          </p>
        </div>

        <Card className="overflow-hidden xl:sticky xl:top-6">
          <div className="flex border-b border-white/[0.08] p-1.5" role="tablist">
            {([["add", "Add"], ["widget", "Widget"], ["look", "Board"]] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("relative flex-1 cursor-pointer rounded-xl py-2 text-sm transition-colors", tab === id ? "text-white" : "text-zinc-400 hover:text-zinc-200")}>
                {tab === id && <motion.span layoutId="wall-tab" className="absolute inset-0 rounded-xl bg-white/[0.08]" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
          <div className="max-h-[calc(100vh-10rem)] overflow-y-auto p-4">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={tab === "widget" ? `w-${widget?.id}` : tab} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.16 }}>
                {tab === "add" && <AddPanel onAdd={add} />}
                {tab === "widget" && (widget ? (
                  <WidgetPanel
                    widget={widget} board={config} projects={projects} statuses={statuses}
                    onChange={(patch, kind) => setWidgets(page.widgets.map((w) => (w.id === widget.id ? { ...w, ...patch } : w)), kind && `${kind}-${widget.id}`)}
                    onDuplicate={() => duplicate(widget)} onRemove={() => remove(widget.id)}
                  />
                ) : <p className="py-10 text-center text-sm text-zinc-400">Pick a widget on the board to change it.</p>)}
                {tab === "look" && <LookPanel config={config} onChange={setConfig} projects={projects} themes={themes} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </Card>
      </div>

      <AnimatePresence>
        {note && (
          <motion.p role="status" initial={{ y: 60, opacity: 0, x: "-50%" }} animate={{ y: 0, opacity: 1, x: "-50%" }} exit={{ y: 60, opacity: 0, x: "-50%" }} transition={{ type: "spring", stiffness: 380, damping: 26 }} className="fixed bottom-6 left-1/2 z-50 rounded-full border border-white/10 bg-zinc-900 px-5 py-2.5 text-sm text-zinc-100 shadow-2xl">{note}</motion.p>
        )}
      </AnimatePresence>

      <Modal open={sharing} onClose={() => setSharing(false)} title={justMade ? "Your wallboard's public link" : "Public link"} className="max-w-xl">
        <ShareBox url={url} enabled={enabled} dirty={dirty} onEnabled={async (v) => { setEnabled(v); await setWallboardEnabledAction(board.id, v); }} onNewLink={async () => setToken((await newWallboardLinkAction(board.id)).token)} />
      </Modal>
    </div>
  );
}

function IconButton({ label, children, ...props }: { label: string; children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <motion.button type="button" whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.88 }} title={label} aria-label={label} {...props} className="cursor-pointer rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white disabled:pointer-events-none disabled:opacity-30">
      {children}
    </motion.button>
  );
}

function ShareBox({ url, enabled, dirty, onEnabled, onNewLink }: { url: string; enabled: boolean; dirty: boolean; onEnabled: (v: boolean) => Promise<void>; onNewLink: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-300">Anyone with this link can watch the board without signing in. They can&apos;t click into tasks or change anything.</p>
      <motion.div key={url} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: enabled ? 1 : 0.45, scale: 1 }} className="break-all rounded-xl border border-white/10 bg-white/[0.04] p-3.5 font-mono text-xs leading-relaxed text-zinc-300">{url}</motion.div>
      <div className="flex flex-wrap gap-2">
        <CopyLink url={url} />
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/10"><ExternalLink size={15} /> Open</a>
        <Button variant="subtle" onClick={() => setAsking(true)}><RefreshCw size={15} /> New link</Button>
      </div>
      <AnimatePresence>
        {asking && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-4 text-sm text-zinc-200">
              The current link stops working straight away, so you&apos;ll need to open the new one on every screen.
              <div className="mt-3 flex gap-2">
                <Button className="px-3 py-2" disabled={pending} onClick={() => start(async () => { await onNewLink(); setAsking(false); })}>{pending && <Spinner />} Replace the link</Button>
                <Button variant="ghost" className="px-3 py-2" onClick={() => setAsking(false)}>Keep it</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Toggle label={enabled ? "The link is on" : "The link is off"} checked={enabled} disabled={pending} onChange={(v) => start(() => onEnabled(v))} />
      {dirty && <p className="text-xs text-zinc-400">You have unsaved changes. Screens show the last saved version.</p>}
    </div>
  );
}

/** Where a move or resize would put a widget, kept inside the grid and above its smallest size. */
function target(w: Widget, mode: "move" | "resize", dx: number, dy: number): Rect {
  const lim = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  if (mode === "move") return { x: lim(w.x + dx, 0, COLS - w.w), y: lim(w.y + dy, 0, ROWS - w.h), w: w.w, h: w.h };
  const [mw, mh] = widgetDef(w.type).min;
  return { x: w.x, y: w.y, w: lim(w.w + dx, mw, COLS - w.x), h: lim(w.h + dy, mh, ROWS - w.y) };
}

/** Invisible boxes over the widgets that take the pointer, plus the grid and landing spot while dragging. */
function Handles({ page, selected, drag, setDrag, onPick, onDrop, onRemove, statuses }: {
  page: WallPage; selected: string | null; drag: Drag | null; setDrag: (d: Drag | null) => void; onPick: (id: string | null) => void; onDrop: (w: Widget[]) => void; onRemove: (id: string) => void; statuses: Choices["statuses"];
}) {
  const grid = useRef<HTMLDivElement>(null);
  const start = useRef<{ px: number; py: number; w: Widget; mode: "move" | "resize" } | null>(null);
  const widgets = drag?.layout ?? page.widgets;

  const down = (e: React.PointerEvent, w: Widget, mode: "move" | "resize") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, w, mode };
    onPick(w.id);
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || !grid.current) return;
    if (!drag && Math.hypot(e.clientX - s.px, e.clientY - s.py) < 5) return;
    // On-screen size, so this works however far the board is scaled down.
    const r = grid.current.getBoundingClientRect();
    const rect = target(s.w, s.mode, Math.round(((e.clientX - s.px) / r.width) * COLS), Math.round(((e.clientY - s.py) / r.height) * ROWS));
    if (drag && drag.rect.x === rect.x && drag.rect.y === rect.y && drag.rect.w === rect.w && drag.rect.h === rect.h) return;
    // Always from where things were before this drag, so widgets that made room go back when you move on.
    const layout = placeWidget(page.widgets, s.w.id, rect);
    setDrag({ id: s.w.id, mode: s.mode, rect, ok: !!layout, layout: layout ?? drag?.layout ?? page.widgets });
  };
  const up = () => {
    start.current = null;
    if (drag && drag.layout !== page.widgets) onDrop(drag.layout);
    setDrag(null);
  };
  const cancel = () => {
    start.current = null;
    setDrag(null);
  };

  return (
    <div ref={grid} className="absolute inset-0" onPointerDown={() => onPick(null)}>
      <AnimatePresence>
        {drag && (
          <motion.div
            key="grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{ backgroundImage: "linear-gradient(color-mix(in oklab, var(--color-white) 14%, transparent) 2px, transparent 2px), linear-gradient(90deg, color-mix(in oklab, var(--color-white) 14%, transparent) 2px, transparent 2px)", backgroundSize: `${100 / COLS}% ${100 / ROWS}%` }}
          />
        )}
      </AnimatePresence>
      {drag && (
        <motion.div className={cn("pointer-events-none absolute z-20 rounded-3xl border-4 border-dashed", drag.ok ? "border-violet-400 bg-violet-500/15" : "border-red-500 bg-red-500/20")} initial={false} animate={{ ...place(drag.rect), ...(drag.ok ? { rotate: 0 } : { rotate: [0, -1, 1, -1, 0] }) }} transition={{ type: "spring", stiffness: 500, damping: 34, rotate: { duration: 0.3 } }} />
      )}
      {widgets.map((w) => {
        const on = selected === w.id;
        return (
          <div
            key={w.id}
            role="button" tabIndex={0} aria-label={`${widgetTitle(w, statuses)}, ${w.w} by ${w.h}. Arrow keys move, Shift and arrows resize.`} aria-pressed={on}
            className={cn("group/handle absolute touch-none select-none outline-none", drag?.id === w.id ? "cursor-grabbing" : "cursor-grab")}
            style={{ ...place(w), zIndex: on ? 10 : 1 }}
            onPointerDown={(e) => down(e, w, "move")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
            onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) onPick(w.id); }}
          >
            <motion.span className={cn("absolute inset-2 rounded-3xl border-4 transition-colors", on ? "border-violet-400" : "border-transparent group-hover/handle:border-white/30")} animate={on ? { opacity: [1, 0.55, 1] } : { opacity: 1 }} transition={{ duration: 2.2, repeat: on ? Infinity : 0 }} />
            {on && (
              <>
                <motion.button
                  type="button" initial={{ scale: 0 }} animate={{ scale: 1 }} whileHover={{ scale: 1.15 }} transition={{ type: "spring", stiffness: 500, damping: 20 }} aria-label="Remove widget" title="Remove"
                  onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onRemove(w.id); }}
                  className="absolute right-0 top-0 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-zinc-800 text-zinc-100 shadow-xl hover:bg-red-500 hover:text-white"
                ><Trash2 size={26} /></motion.button>
                <motion.span
                  initial={{ scale: 0 }} animate={{ scale: 1 }} whileHover={{ scale: 1.2 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}
                  onPointerDown={(e) => down(e, w, "resize")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
                  className="absolute bottom-0 right-0 h-14 w-14 cursor-nwse-resize touch-none rounded-full border-[6px] border-zinc-950 bg-violet-400 shadow-xl" title="Drag to resize"
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
