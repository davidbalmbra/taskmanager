"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BellOff, BellRing, CheckCircle2, CheckSquare, Clock, Hourglass, MessageCircleHeart, PartyPopper, Search, Wrench } from "lucide-react";
import { setPageEmailsAction } from "@/app/actions/request-pages";
import type { RequestItem, RequestPageData } from "@/lib/request-pages-shared";
import { color } from "@/lib/colors";
import { AnimatedNumber, FadeIn, Stagger, StaggerItem, TiltCard, spring } from "@/components/motion";
import { Card, cn } from "@/components/ui";
import { Confetti } from "./confetti";
import { RequestCard } from "./request-card";
import { RequestComposer } from "./request-composer";

type Filter = "open" | "done" | "all";

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function RequestPage({ token, appName, data }: { token: string; appName: string; data: RequestPageData }) {
  const { requests } = data;
  const [filter, setFilter] = useState<Filter>(requests.length && requests.every((r) => r.done) ? "all" : "open");
  const [query, setQuery] = useState("");
  const [burst, setBurst] = useState(0);
  const [flash, setFlash] = useState<string[]>([]);
  const live = useLive(token);

  const highlight = useCallback((ids: string[]) => {
    setFlash((f) => [...f, ...ids]);
    setTimeout(() => setFlash((f) => f.filter((x) => !ids.includes(x))), 3500);
  }, []);

  // When something moves while the page is open, light it up, and celebrate if it's done.
  const before = useRef(requests);
  useEffect(() => {
    const old = new Map(before.current.map((r) => [r.id, r]));
    before.current = requests;
    const moved = requests.filter((r) => old.has(r.id) && old.get(r.id)!.status.name !== r.status.name);
    if (!moved.length) return;
    highlight(moved.map((r) => r.id));
    if (moved.some((r) => r.done && !old.get(r.id)!.done)) {
      setBurst((b) => b + 1);
      setFilter((f) => (f === "open" ? "all" : f)); // keep it in view instead of vanishing from Open
    }
  }, [requests, highlight]);

  const open = requests.filter((r) => !r.done);
  const waiting = open.filter((r) => r.waiting).length;
  const counts = { open: open.length, done: requests.length - open.length, all: requests.length };
  const q = query.trim().toLowerCase();
  const shown = requests.filter((r) => (filter === "all" || r.done === (filter === "done")) && (!q || r.title.toLowerCase().includes(q) || r.details.toLowerCase().includes(q)));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6">
      <Confetti burst={burst} />
      <header className="flex items-center gap-3">
        <motion.span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent shadow-lg shadow-violet-500/30" initial={{ rotate: -180, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={spring}>
          <CheckSquare size={18} />
        </motion.span>
        <span className="min-w-0 flex-1 truncate font-semibold tracking-tight">{appName}</span>
        <LivePill on={live} />
        {data.emailReady && <EmailSwitch token={token} email={data.email} on={data.emailsOn} />}
      </header>

      <Greeting name={data.name} open={counts.open} done={counts.done} />

      {data.message && (
        <motion.div initial={{ opacity: 0, scale: 0.85, x: -20 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.35 }} style={{ originX: 0, originY: 0 }} className="mb-6 flex max-w-2xl items-start gap-3 rounded-2xl rounded-tl-sm border border-violet-400/25 bg-violet-500/10 px-4 py-3">
          <MessageCircleHeart size={18} className="mt-0.5 shrink-0 text-violet-300" />
          <p className="min-w-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-200">{data.message}</p>
        </motion.div>
      )}

      <RequestComposer
        token={token}
        onSent={(id) => {
          setBurst((b) => b + 1);
          setQuery("");
          setFilter((f) => (f === "done" ? "open" : f));
          highlight([id]);
        }}
      />

      <Stagger className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={<Hourglass size={16} />} label="In the queue" value={waiting} />
        <Tile icon={<Wrench size={16} />} label="Being worked on" value={counts.open - waiting} active={counts.open > waiting} />
        <Tile icon={<CheckCircle2 size={16} />} label="Done" value={counts.done} />
        <Tile icon={<Clock size={16} />} label="Usually takes" text={duration(data.typicalDays)} />
      </Stagger>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Your requests" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="mr-auto text-lg font-semibold">Your requests</h2>
            <div className="flex rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Show">
              {(["open", "done", "all"] as const).map((f) => (
                <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={cn("relative cursor-pointer rounded-lg px-3 py-1.5 text-sm capitalize transition-colors", filter === f ? "text-white" : "text-zinc-400 hover:text-zinc-200")}>
                  {filter === f && <motion.span layoutId="req-filter" transition={spring} className="absolute inset-0 rounded-lg bg-white/10" />}
                  <span className="relative">{f} <span className="text-xs text-zinc-500">{counts[f]}</span></span>
                </button>
              ))}
            </div>
            {requests.length > 6 && (
              <div className="relative w-full sm:w-52">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" aria-label="Search your requests" className="h-[38px] w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-3 text-sm outline-none focus:border-violet-400/60" />
              </div>
            )}
          </div>
          <ul className="space-y-3">
            <AnimatePresence mode="popLayout">
              {shown.map((r, i) => <RequestCard key={r.id} r={r} flash={flash.includes(r.id)} delay={Math.min(i, 8) * 0.05} />)}
            </AnimatePresence>
          </ul>
          {shown.length === 0 && <Empty filter={filter} searching={!!q} any={requests.length > 0} />}
        </section>

        <aside className="space-y-6">
          <Updates requests={requests} />
          {requests.length > 0 && <Months months={data.months} />}
        </aside>
      </div>
    </main>
  );
}

/** Reloads the page's data whenever the team changes something on it. */
function useLive(token: string) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stale = false;
    const refresh = () => {
      if (document.hidden) {
        stale = true;
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 250);
    };
    const visible = () => {
      if (document.hidden || !stale) return;
      stale = false;
      router.refresh();
    };
    const es = new EventSource(`/r/${token}/events`);
    es.onopen = () => setOn(true);
    es.onerror = () => setOn(false);
    es.onmessage = refresh;
    document.addEventListener("visibilitychange", visible);
    return () => {
      es.close();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [router, token]);
  return on;
}

function LivePill({ on }: { on: boolean }) {
  return (
    <span data-live={on ? "on" : "off"} title={on ? "This page updates by itself" : "Connecting…"} className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-400">
      <span className="relative flex h-2 w-2">
        {on && <motion.span className="absolute inset-0 rounded-full bg-emerald-400" animate={{ scale: [1, 2.6], opacity: [0.7, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />}
        <span className={cn("relative h-2 w-2 rounded-full transition-colors", on ? "bg-emerald-400" : "bg-zinc-600")} />
      </span>
      Live
    </span>
  );
}

function EmailSwitch({ token, email, on: initial }: { token: string; email: string; on: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const Icon = on ? BellRing : BellOff;
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={pending}
      title={on ? `Updates are emailed to ${email}. Click to turn them off.` : "Email updates are off. Click to turn them on."}
      onClick={() =>
        start(async () => {
          const r = await setPageEmailsAction(token, !on).catch(() => ({ error: "offline" }));
          if (!r.error) setOn(!on);
        })
      }
      className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors", on ? "border-violet-400/30 bg-violet-500/10 text-violet-300" : "border-white/10 bg-white/[0.04] text-zinc-400")}
    >
      <motion.span key={String(on)} initial={{ rotate: on ? -30 : 0, scale: 0.6 }} animate={{ rotate: on ? [0, 18, -14, 8, 0] : 0, scale: 1 }} transition={{ duration: 0.6 }}><Icon size={13} /></motion.span>
      <span className="max-sm:sr-only">{on ? "Email updates on" : "Email updates off"}</span>
    </button>
  );
}

function Greeting({ name, open, done }: { name: string; open: number; done: number }) {
  const words = ["Hi", `${name.split(" ")[0]}`];
  const line = open ? `${open} request${open === 1 ? "" : "s"} on the go${done ? `, ${done} done so far` : ""}.` : done ? "All caught up. Everything you asked for is done." : "This page is yours. Ask for something and follow it here.";
  return (
    <div className="mb-6 mt-12 sm:mt-16">
      <h1 className="flex flex-wrap items-center gap-x-3 text-4xl font-semibold tracking-tight sm:text-5xl">
        {words.map((w, i) => (
          <motion.span key={i} className={cn("inline-block max-w-full break-words pb-1", i === 1 && "text-shimmer")} initial={{ opacity: 0, y: 40, rotate: 6, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, rotate: 0, filter: "blur(0px)" }} transition={{ ...spring, delay: 0.08 + i * 0.1 }}>{w}</motion.span>
        ))}
        <motion.span aria-hidden className="inline-block" style={{ originX: 0.7, originY: 0.8 }} initial={{ scale: 0 }} animate={{ scale: 1, rotate: [0, 18, -10, 18, -6, 10, 0] }} transition={{ scale: { ...spring, delay: 0.3 }, rotate: { duration: 1.5, delay: 0.5, repeat: Infinity, repeatDelay: 7 } }}>👋</motion.span>
      </h1>
      <FadeIn delay={0.3} className="mt-3 text-zinc-400"><p>{line}</p></FadeIn>
    </div>
  );
}

function duration(days: number | null) {
  if (days === null) return "–";
  const hours = days * 24;
  if (hours < 1) return "Under 1h";
  if (hours < 24) return `${Math.round(hours)}h`;
  const d = Math.round(days);
  return `${d} day${d === 1 ? "" : "s"}`;
}

function Tile({ icon, label, value, text, active }: { icon: ReactNode; label: string; value?: number; text?: string; active?: boolean }) {
  return (
    <StaggerItem>
      <TiltCard className="h-full">
        <Card className="h-full p-4">
          <p className="flex items-center gap-2 text-xs text-zinc-400">
            <motion.span className="text-violet-300" animate={active ? { rotate: [0, -18, 14, 0] } : {}} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 2.4 }}>{icon}</motion.span>
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{value !== undefined ? <AnimatedNumber value={value} /> : text}</p>
        </Card>
      </TiltCard>
    </StaggerItem>
  );
}

function Updates({ requests }: { requests: RequestItem[] }) {
  const items = requests
    .flatMap((r) => r.history.map((h) => ({ ...h, title: r.title })))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)
    .slice(0, 7);
  return (
    <FadeIn delay={0.35}>
      <Card className="p-5">
        <h2 className="mb-3 font-semibold">Latest updates</h2>
        {items.length === 0 ? (
          <p className="text-sm text-zinc-500">When a request moves on, you&apos;ll see it here.</p>
        ) : (
          <ol className="space-y-3">
            <AnimatePresence initial={false} mode="popLayout">
              {items.map((u) => (
                <motion.li key={u.id} layout initial={{ opacity: 0, x: 24, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring} className="flex gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: color(u.color).hex, boxShadow: `0 0 10px ${color(u.color).hex}88` }} />
                  <span className="min-w-0 leading-snug">
                    <span className="block truncate text-zinc-100">{u.title}</span>
                    <span suppressHydrationWarning className="text-xs text-zinc-500">{u.done ? "Finished" : `Moved to ${u.to}`} · {ago(u.at)}</span>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
      </Card>
    </FadeIn>
  );
}

/** Asked and done per month, as paired bars that grow in. */
function Months({ months }: { months: RequestPageData["months"] }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.asked, m.done]));
  const name = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  const series = [{ key: "asked", label: "Asked", c: "var(--color-violet-400)" }, { key: "done", label: "Done", c: "#34d399" }] as const;
  return (
    <FadeIn delay={0.45}>
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-semibold">Last 6 months</h2>
          <span className="flex gap-3 text-xs text-zinc-400">
            {series.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: s.c }} />{s.label}</span>)}
          </span>
        </div>
        <ul className="flex gap-2">
          {months.map((m, i) => (
            <li key={m.month} className="min-w-0 flex-1 text-center" title={`${name(m.month)}: ${m.asked} asked, ${m.done} done`}>
              <span className="sr-only">{name(m.month)}: {m.asked} asked, {m.done} done</span>
              <span aria-hidden className="flex h-24 items-end justify-center gap-[2px]">
                {series.map((s, j) => (
                  <span key={s.key} className="flex h-full w-3 flex-col justify-end">
                    {m[s.key] > 0 && <span className="text-[10px] leading-4 tabular-nums text-zinc-400">{m[s.key]}</span>}
                    <motion.span className="block w-full origin-bottom rounded-t" style={{ height: m[s.key] ? `${Math.max(6, (m[s.key] / max) * 80)}%` : 2, background: m[s.key] ? s.c : "color-mix(in oklab, var(--color-white) 12%, transparent)" }} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ ...spring, delay: 0.1 + i * 0.07 + j * 0.05 }} />
                  </span>
                ))}
              </span>
              <span aria-hidden className="mt-1.5 block text-[11px] text-zinc-500">{name(m.month)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </FadeIn>
  );
}

function Empty({ filter, searching, any }: { filter: Filter; searching: boolean; any: boolean }) {
  const text = searching ? "Nothing matches your search." : filter === "open" && any ? "Nothing open. You're all caught up!" : filter === "done" ? "Nothing finished yet." : "No requests yet. Tell us what you need above.";
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={spring} className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center text-sm text-zinc-500">
      <motion.span className="mb-3 text-violet-300" animate={{ y: [0, -7, 0], rotate: [0, -6, 6, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
        {filter === "open" && any && !searching ? <PartyPopper size={26} /> : <Search size={24} />}
      </motion.span>
      {text}
    </motion.div>
  );
}
