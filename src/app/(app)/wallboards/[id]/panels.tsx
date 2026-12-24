"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import { Activity, AlarmClock, Check, Copy, Flame, Gauge, Hash, LayoutGrid, ListTodo, Megaphone, Newspaper, PieChart, Target, Timer, Trash2, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import { DynamicProjectIcon } from "@/components/dynamic-project-icon";
import { SelectMenu } from "@/components/popover";
import { Toggle } from "@/components/toggle";
import { cn, Input, Textarea } from "@/components/ui";
import { color, COLOR_NAMES, gradient } from "@/lib/colors";
import { BACKGROUNDS, CARD_STYLES, NAME_MODES, TRANSITIONS, validZone, WIDGET_TYPES, widgetDef, widgetTitle, type Field, type WallConfig, type Widget, type WidgetType } from "@/lib/wallboards-shared";

export type Choices = {
  projects: { id: string; name: string; color: string; icon: string }[];
  statuses: { id: number; name: string }[];
  themes: { id: string; name: string; swatch: string[] }[];
};

const ICONS: Record<WidgetType, LucideIcon> = {
  stat: Hash, goal: Target, trend: TrendingUp, breakdown: PieChart, projects: LayoutGrid, leaders: Trophy, workload: Gauge, tasks: ListTodo, activity: Activity, heatmap: Flame, ticker: Newspaper, clock: AlarmClock, countdown: Timer, text: Megaphone,
};

export function AddPanel({ onAdd }: { onAdd: (t: WidgetType) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {WIDGET_TYPES.map((t, i) => {
        const Icon = ICONS[t];
        const c = COLOR_NAMES[(i + 1) % COLOR_NAMES.length];
        return (
          <motion.button
            key={t} type="button" onClick={() => onAdd(t)} initial={{ opacity: 0, y: 18, scale: 0.9 }} animate="rest" whileHover="hover" whileTap={{ scale: 0.94 }}
            variants={{ rest: { opacity: 1, y: 0, scale: 1 }, hover: { y: -3 } }} transition={{ type: "spring", stiffness: 380, damping: 22, delay: i * 0.02 }}
            className="flex cursor-pointer flex-col items-start rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-white/25"
          >
            <motion.span className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg text-on-accent" style={{ background: gradient(c) }} variants={{ rest: { rotate: 0, scale: 1 }, hover: { rotate: [0, -14, 12, 0], scale: 1.12 } }}>
              <Icon size={18} />
            </motion.span>
            <span className="block text-sm font-medium">{widgetDef(t).name}</span>
            <span className="block text-xs leading-snug text-zinc-400">{widgetDef(t).hint}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-zinc-400">{label}</p>
      {children}
    </div>
  );
}

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <Row label={label}>
      <div className="flex items-center gap-3">
        <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-1.5 min-w-0 flex-1 cursor-pointer accent-violet-500" />
        <motion.span key={value} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="w-14 text-right text-sm tabular-nums text-zinc-200">{value}{unit}</motion.span>
      </div>
    </Row>
  );
}

/** Pill buttons for short lists where seeing every choice helps. */
function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <Row label={label}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)} className={cn("relative cursor-pointer rounded-lg border border-white/10 px-3 py-1.5 text-sm transition-colors", o.value === value ? "text-on-accent" : "text-zinc-300 hover:bg-white/5")}>
            {o.value === value && <motion.span layoutId={id} className="absolute inset-0 rounded-lg bg-gradient-to-r from-violet-500 to-fuchsia-500" transition={{ type: "spring", stiffness: 420, damping: 30 }} />}
            <span className="relative">{o.label}</span>
          </button>
        ))}
      </div>
    </Row>
  );
}

function ProjectPicker({ label, all, value, projects, onChange }: { label: string; all: string; value: string[]; projects: Choices["projects"]; onChange: (ids: string[]) => void }) {
  const [choosing, setChoosing] = useState(value.length > 0);
  return (
    <Row label={label}>
      <Toggle label={all} checked={!choosing} onChange={(v) => { setChoosing(!v); if (v) onChange([]); }} />
      <AnimatePresence initial={false}>
        {choosing && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
              {projects.map((p) => {
                const on = value.includes(p.id);
                return (
                  <button key={p.id} type="button" role="checkbox" aria-checked={on} onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])} className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-zinc-200 hover:bg-white/5">
                    <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors", on ? "border-transparent bg-violet-500 text-on-accent" : "border-white/20")}>
                      <AnimatePresence>{on && <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}><Check size={13} /></motion.span>}</AnimatePresence>
                    </span>
                    <span style={{ color: color(p.color).hex }}><DynamicProjectIcon name={p.icon} size={15} /></span>
                    <span className="truncate">{p.name}</span>
                  </button>
                );
              })}
            </div>
            {value.length === 0 && <p className="mt-2 text-xs text-zinc-400">Tick at least one, or everything is shown.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </Row>
  );
}

function FieldInput({ field: f, value, statuses, onChange }: { field: Field; value: string | number | boolean; statuses: Choices["statuses"]; onChange: (v: string | number | boolean) => void }) {
  const list = useId();
  const [draft, setDraft] = useState(String(value));
  if (f.type === "toggle") return <Toggle label={f.label} checked={value === true} onChange={onChange} />;
  return (
    <Row label={f.label}>
      {f.type === "select" ? <SelectMenu label={f.label} width={300} value={String(value)} options={f.choices} onChange={onChange} /> :
       f.type === "status" ? <SelectMenu label={f.label} width={300} value={Number(value)} options={statuses.map((s) => ({ value: s.id, label: s.name }))} onChange={onChange} /> :
       f.type === "textarea" ? <Textarea aria-label={f.label} value={String(value)} maxLength={f.max} onChange={(e) => onChange(e.target.value)} /> :
       f.type === "number" ? (
        // The box can be empty while typing; only numbers in range are kept.
        <Input aria-label={f.label} type="number" min={f.min} max={f.max} value={draft} onChange={(e) => { setDraft(e.target.value); const n = e.target.valueAsNumber; if (n >= f.min && n <= f.max) onChange(Math.round(n)); }} onBlur={() => setDraft(String(value))} />
       ) :
       f.type === "timezone" ? (
        <>
          <Input aria-label={f.label} list={list} value={draft} placeholder="Europe/London" onChange={(e) => { setDraft(e.target.value); if (validZone(e.target.value)) onChange(e.target.value); }} className={validZone(draft) ? "" : "border-amber-400/50"} />
          <datalist id={list}>{Intl.supportedValuesOf("timeZone").map((z) => <option key={z} value={z} />)}</datalist>
        </>
       ) : <Input aria-label={f.label} type={f.type} value={String(value)} maxLength={f.type === "text" ? f.max : undefined} onChange={(e) => onChange(e.target.value)} />}
    </Row>
  );
}

export function WidgetPanel({ widget: w, board, projects, statuses, onChange, onDuplicate, onRemove }: { widget: Widget; board: WallConfig; onChange: (patch: Partial<Widget>, kind?: string) => void; onDuplicate: () => void; onRemove: () => void } & Pick<Choices, "projects" | "statuses">) {
  const def = widgetDef(w.type);
  const Icon = ICONS[w.type];
  const inBoard = board.projectIds.length ? projects.filter((p) => board.projectIds.includes(p.id)) : projects;
  const setOption = (key: string, v: string | number | boolean) => {
    const options = { ...w.options, [key]: v };
    // Choosing "in a status" needs a status to start from.
    for (const f of def.fields) if (f.type === "status" && f.showIf?.(options) && !options[f.key]) options[f.key] = statuses[0]?.id ?? 0;
    onChange({ options }, `opt-${key}`);
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 16 }} className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.07] text-violet-300"><Icon size={19} /></motion.span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{def.name}</p>
          <p className="text-xs text-zinc-500">{w.w} × {w.h}</p>
        </div>
        <button type="button" onClick={onDuplicate} className="cursor-pointer rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white" title="Duplicate" aria-label="Duplicate widget"><Copy size={16} /></button>
        <button type="button" onClick={onRemove} className="cursor-pointer rounded-lg p-2 text-zinc-400 hover:bg-red-500/10 hover:text-red-300" title="Remove" aria-label="Remove widget"><Trash2 size={16} /></button>
      </div>
      <AnimatePresence initial={false}>
        {def.fields.filter((f) => !f.showIf || f.showIf(w.options)).map((f) => (
          <motion.div key={f.key} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <FieldInput field={f} value={w.options[f.key]} statuses={statuses} onChange={(v) => setOption(f.key, v)} />
          </motion.div>
        ))}
      </AnimatePresence>
      <Toggle label="Show a title" checked={w.showTitle} onChange={(v) => onChange({ showTitle: v })} />
      {w.showTitle && <Row label="Title"><Input aria-label="Title" value={w.title} maxLength={80} placeholder={widgetTitle({ ...w, title: "" }, statuses)} onChange={(e) => onChange({ title: e.target.value }, "title")} /></Row>}
      <Row label="Colour">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
          {["theme", ...COLOR_NAMES].map((c) => (
            <motion.button key={c} type="button" role="radio" aria-checked={w.accent === c} aria-label={c === "theme" ? "Theme colour" : c} title={c === "theme" ? "Follow the theme" : c} whileHover={{ scale: 1.2 }} whileTap={{ scale: 0.85 }} onClick={() => onChange({ accent: c })} className={cn("flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-on-accent ring-offset-2 ring-offset-zinc-900", w.accent === c && "ring-2 ring-white/70", c === "theme" && "bg-gradient-to-br from-violet-500 to-fuchsia-500")} style={c === "theme" ? undefined : { background: gradient(c) }}>
              {w.accent === c && <Check size={14} />}
            </motion.button>
          ))}
        </div>
      </Row>
      {def.data && !(w.type === "ticker" && w.options.source === "text") && <ProjectPicker label="Projects" all="Everything on this board" value={w.projectIds} projects={inBoard} onChange={(projectIds) => onChange({ projectIds })} />}
    </div>
  );
}

export function LookPanel({ config: c, onChange, projects, themes }: { config: WallConfig; onChange: (patch: Partial<WallConfig>, kind?: string) => void } & Pick<Choices, "projects" | "themes">) {
  const group = (title: string, children: React.ReactNode) => (
    <section className="space-y-4 border-b border-white/[0.07] pb-6 last:border-0 last:pb-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
  const swatch = (s: string[]) => <span className="flex h-4 w-4 overflow-hidden rounded-full border border-white/20">{s.map((x, i) => <span key={i} className="flex-1" style={{ background: x }} />)}</span>;
  return (
    <div className="space-y-6">
      {group("Style", (
        <>
          <Row label="Theme">
            <SelectMenu label="Theme" width={300} value={c.theme} options={[{ value: "", label: "Same as the app's default" }, ...themes.map((t) => ({ value: t.id, label: t.name, icon: swatch(t.swatch) }))]} onChange={(theme) => onChange({ theme })} />
          </Row>
          <Chips label="Moving background" value={c.background} options={BACKGROUNDS} onChange={(background) => onChange({ background })} />
          <Chips label="Widget style" value={c.cards} options={CARD_STYLES} onChange={(cards) => onChange({ cards })} />
          <Slider label="Text size" value={c.textScale} min={70} max={150} step={5} unit="%" onChange={(textScale) => onChange({ textScale }, "text")} />
          <Slider label="Space between widgets" value={c.gap} min={0} max={48} step={2} unit="px" onChange={(gap) => onChange({ gap }, "gap")} />
          <Slider label="Rounded corners" value={c.corners} min={0} max={48} step={2} unit="px" onChange={(corners) => onChange({ corners }, "corners")} />
        </>
      ))}
      {group("Movement", (
        <>
          <Chips label="Page change animation" value={c.transition} options={TRANSITIONS} onChange={(transition) => onChange({ transition })} />
          <Slider label="Time on each page" value={c.rotateSeconds} min={5} max={120} step={5} unit="s" onChange={(rotateSeconds) => onChange({ rotateSeconds }, "rotate")} />
          <Toggle label="Confetti when a task is completed" checked={c.celebrate} onChange={(celebrate) => onChange({ celebrate })} />
        </>
      ))}
      {group("Top bar", (
        <>
          <Toggle label="Show the top bar" checked={c.header.show} onChange={(show) => onChange({ header: { ...c.header, show } })} />
          {c.header.show && <Toggle label="Clock" checked={c.header.clock} onChange={(clock) => onChange({ header: { ...c.header, clock } })} />}
          {c.header.show && <Toggle label="App name" checked={c.header.appName} onChange={(appName) => onChange({ header: { ...c.header, appName } })} />}
        </>
      ))}
      {group("What the public can see", (
        <>
          <Chips label="People's names" value={c.privacy.names} options={NAME_MODES} onChange={(names) => onChange({ privacy: { ...c.privacy, names } })} />
          <Toggle label="Profile photos" checked={c.privacy.photos} onChange={(photos) => onChange({ privacy: { ...c.privacy, photos } })} />
          <Toggle label="Task titles" checked={c.privacy.titles} onChange={(titles) => onChange({ privacy: { ...c.privacy, titles } })} />
          <ProjectPicker label="Projects" all="All projects, including new ones" value={c.projectIds} projects={projects} onChange={(projectIds) => onChange({ projectIds })} />
          <p className="text-xs text-zinc-500">Personal task lists and archived projects never appear. Descriptions and comments aren&apos;t shown either.</p>
        </>
      ))}
    </div>
  );
}
