"use client";

import { Toggle } from "@/components/toggle";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, useTransition, type MouseEvent } from "react";
import { Check, Download, Moon, Sun, Trash2, Upload, Crown, Sparkles } from "lucide-react";
import type { Theme, ThemeWithSource } from "@/lib/themes/types";
import { applyThemeInstantly } from "@/lib/themes/apply";
import { Badge, Button, Textarea, cn } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import {
  installThemeAction, removeThemeAction, setAllowUserThemesAction,
  setDefaultThemeAction, setMyThemeAction,
} from "@/app/actions/settings";
import { Section } from "./section";
import { SelectMenu } from "@/components/popover";

type Props = {
  isAdmin: boolean;
  themes: ThemeWithSource[];
  myThemeId: string | null;
  defaultThemeId: string;
  allowUserThemes: boolean;
};

const point = (e: MouseEvent) => ({ x: e.clientX, y: e.clientY });

function download(theme: Theme) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { builtIn, ...data } = theme as ThemeWithSource;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${theme.id}.theme.json` });
  a.click();
  URL.revokeObjectURL(a.href);
}

export function AppearancePanel({ isAdmin, themes, myThemeId, defaultThemeId, allowUserThemes }: Props) {
  const [pending, start] = useTransition();
  const [mine, setMine] = useState<string | null>(myThemeId);
  const [def, setDef] = useState(defaultThemeId);
  const byId = (id: string) => themes.find((t) => t.id === id)!;
  const activeId = (allowUserThemes && mine) || def;

  const chooseForMe = (t: Theme | null, e: MouseEvent) => {
    setMine(t?.id ?? null);
    applyThemeInstantly(t ?? byId(def), point(e));
    start(() => setMyThemeAction(t?.id ?? null));
  };
  const makeDefault = (t: Theme, e: MouseEvent) => {
    setDef(t.id);
    // If this person follows the default, they see the change too.
    if (!allowUserThemes || !mine) applyThemeInstantly(t, point(e));
    start(() => setDefaultThemeAction(t.id));
  };

  return (
    <>
      <Section
        title="Theme"
        text={
          allowUserThemes
            ? "Pick a theme for yourself. Admins also set the default theme, used by anyone who hasn\u2019t picked one."
            : "Everyone uses the same theme."
        }
        aside={
          allowUserThemes && (
            <Button variant="subtle" disabled={!mine || pending} onClick={(e) => chooseForMe(null, e)}>
              Follow default
            </Button>
          )
        }
      >
        <motion.div
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
        >
          {themes.map((t) => (
            <ThemeCard
              key={t.id}
              theme={t}
              active={t.id === activeId}
              isDefault={t.id === def}
              actions={
                <>
                  {allowUserThemes && (
                    <Button variant={t.id === activeId ? "subtle" : "primary"} className="flex-1 py-2" disabled={pending} onClick={(e) => chooseForMe(t, e)}>
                      {t.id === activeId ? <><Check size={14} /> In use</> : "Use theme"}
                    </Button>
                  )}
                  {isAdmin && (
                    <Button variant="subtle" className={cn("py-2", !allowUserThemes && "flex-1")} disabled={pending || t.id === def} onClick={(e) => makeDefault(t, e)} title="Make this the default theme">
                      <Crown size={14} /> {!allowUserThemes && (t.id === def ? "In use for everyone" : "Use for everyone")}
                    </Button>
                  )}
                  <Button variant="ghost" className="px-2.5 py-2" onClick={() => download(t)} title="Download theme JSON">
                    <Download size={14} />
                  </Button>
                  {isAdmin && !t.builtIn && (
                    <Button variant="ghost" className="px-2.5 py-2 hover:text-red-300" disabled={pending} onClick={() => start(() => removeThemeAction(t.id))} title="Remove theme">
                      <Trash2 size={14} />
                    </Button>
                  )}
                </>
              }
            />
          ))}
        </motion.div>
      </Section>

      {isAdmin && (
        <>
          <Section title="Personal themes" text="Let each person choose their own theme. When off, everyone sees the default theme.">
            <Toggle
              checked={allowUserThemes}
              disabled={pending}
              onChange={(v) => start(() => setAllowUserThemesAction(v))}
              label={allowUserThemes ? "People can choose their own theme" : "Everyone uses the default theme"}
            />
            <AnimatePresence initial={false}>
              {allowUserThemes && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mt-5 max-w-sm border-t border-white/[0.06] pt-5">
                    <p className="mb-2 text-sm font-medium text-zinc-200">Default theme</p>
                    <SelectMenu
                      label="Default theme"
                      value={def}
                      width={280}
                      onChange={(id) => {
                        setDef(id);
                        if (!mine) applyThemeInstantly(byId(id));
                        start(() => setDefaultThemeAction(id));
                      }}
                      options={themes.map((t) => ({ value: t.id, label: t.name, icon: <Swatch theme={t} /> }))}
                    />
                    <p className="mt-2 text-xs text-zinc-500">Used for new people, anyone who picks &ldquo;Follow default&rdquo;, and the sign-in page on browsers that haven&rsquo;t signed in yet.</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </Section>
          <InstallTheme />
        </>
      )}
    </>
  );
}

function Swatch({ theme }: { theme: Theme }) {
  return (
    <span
      className="inline-block h-3.5 w-3.5 rounded-full ring-1 ring-white/20"
      style={{ background: `linear-gradient(135deg, ${theme.colors.accent["500"]}, ${theme.colors.accent2["500"]})` }}
    />
  );
}

function ThemeCard({ theme, active, isDefault, actions }: { theme: ThemeWithSource; active: boolean; isDefault: boolean; actions: React.ReactNode }) {
  const c = theme.colors;
  const n = c.neutral;
  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 20, scale: 0.96 }, show: { opacity: 1, y: 0, scale: 1 } }}
      whileHover={{ y: -6 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      className={cn(
        "group relative overflow-hidden rounded-2xl border p-3 transition-colors",
        active ? "border-violet-400/60 bg-white/[0.05] shadow-xl shadow-violet-500/10" : "border-white/[0.08] bg-white/[0.02] hover:border-white/20",
      )}
    >
      {/* Mini preview painted with the theme's own colours */}
      <div className="relative h-36 overflow-hidden rounded-xl" style={{ background: n["950"] }}>
        <motion.div
          className="absolute -left-6 -top-10 h-28 w-28 rounded-full blur-2xl"
          style={{ background: c.aurora[0], opacity: 0.55 }}
          animate={{ x: [0, 30, 0], y: [0, 12, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute -bottom-10 right-0 h-28 w-28 rounded-full blur-2xl"
          style={{ background: c.aurora[1], opacity: 0.45 }}
          animate={{ x: [0, -24, 0] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="absolute inset-y-0 left-0 w-14 border-r p-2" style={{ background: n["900"], borderColor: `${c.ink}14` }}>
          <div className="mb-3 h-4 w-4 rounded-md" style={{ background: `linear-gradient(135deg, ${c.accent["500"]}, ${c.accent2["500"]})` }} />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="mb-1.5 h-1.5 rounded-full" style={{ background: i === 0 ? c.accent["400"] : n["600"], width: i === 0 ? "80%" : "60%" }} />
          ))}
        </div>
        <div className="absolute inset-y-0 left-14 right-0 p-3">
          <div className="mb-1 h-2.5 w-24 rounded-full" style={{ background: c.ink }} />
          <div className="mb-3 h-1.5 w-32 rounded-full" style={{ background: n["400"] }} />
          <div className="grid grid-cols-3 gap-1.5">
            {[c.accent["500"], c.accent2["500"], c.aurora[2]].map((col, i) => (
              <div key={i} className="rounded-lg border p-1.5" style={{ background: `${c.ink}0a`, borderColor: `${c.ink}14` }}>
                <div className="mb-1 h-2 w-2 rounded" style={{ background: col }} />
                <div className="h-1.5 w-6 rounded-full" style={{ background: n["300"] }} />
              </div>
            ))}
          </div>
          <div className="mt-2.5 inline-flex h-5 items-center rounded-md px-2 text-[8px] font-semibold" style={{ background: `linear-gradient(90deg, ${c.accent["500"]}, ${c.accent2["500"]})`, color: c.onAccent }}>
            Button
          </div>
        </div>
        <AnimatePresence>
          {active && (
            <motion.div
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full"
              style={{ background: c.accent["500"], color: c.onAccent }}
            >
              <Check size={13} strokeWidth={3} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="px-1 pb-1 pt-3">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">{theme.name}</h3>
          {theme.mode === "light" ? <Sun size={13} className="text-amber-400" /> : <Moon size={13} className="text-zinc-500" />}
          <div className="ml-auto flex gap-1">
            {isDefault && <Badge className="bg-violet-500/15 text-violet-300"><Crown size={10} /> Default</Badge>}
            {!theme.builtIn && <Badge className="bg-white/10 text-zinc-300"><Sparkles size={10} /> Installed</Badge>}
          </div>
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">{theme.description || " "}</p>
        <div className="mt-3 flex items-center gap-1.5">{actions}</div>
      </div>
    </motion.div>
  );
}

function InstallTheme() {
  const [json, setJson] = useState("");
  const [result, setResult] = useState<{ error?: string; message?: string } | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const install = (text: string) =>
    start(async () => {
      const r = await installThemeAction(text);
      setResult(r ?? null);
      if (r?.ok) setJson("");
    });

  return (
    <Section
      title="Install a theme"
      text="Themes are JSON files. Download any theme above to use as a starting point, change the colours, then install it here."
    >
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) install(await f.text());
          e.target.value = "";
        }}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <Textarea
          value={json}
          onChange={(e) => setJson(e.target.value)}
          placeholder='Paste theme JSON here, e.g. { "id": "my-theme", "name": "My theme", "mode": "dark", "colors": { … } }'
          className="min-h-32 font-mono text-xs"
        />
        <div className="flex flex-row gap-2 lg:flex-col">
          <Button disabled={!json.trim() || pending} onClick={() => install(json)}>
            {pending ? <Spinner /> : <Sparkles size={15} />} Install
          </Button>
          <Button variant="subtle" disabled={pending} onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Upload file
          </Button>
        </div>
      </div>
      <div className="mt-3">
        <FormError message={result?.error} />
        {result?.message && !result.error && <p className="text-sm text-emerald-400">{result.message}</p>}
      </div>
    </Section>
  );
}
