"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, BellRing, CheckCheck, Settings2, Sparkles, X } from "lucide-react";
import { markNotificationsReadAction, removeNotificationsAction, setNotificationPrefsAction } from "@/app/actions/notifications";
import { NOTIFICATION_KINDS, type NotificationItem, type NotificationKind, type NotificationPage, type NotificationPrefs } from "@/lib/notifications-shared";
import { Button, cn } from "../ui";
import { FormError, Spinner } from "../motion";
import { Toggle } from "../toggle";
import { RollingCount } from "./bell";
import { NOTIFY_EVENT } from "./provider";
import { NotificationRow } from "./row";

type Tab = "all" | "unread";
type Page = NotificationPage & { prefs: NotificationPrefs };

async function fetchPage(tab: Tab, before?: number): Promise<Page> {
  const q = new URLSearchParams({ ...(tab === "unread" ? { unread: "1" } : {}), ...(before ? { before: String(before) } : {}) });
  const r = await fetch(`/api/notifications?${q}`);
  if (!r.ok) throw new Error(`Notifications: ${r.status}`);
  return r.json();
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (d >= start) return "Today";
  start.setDate(start.getDate() - 1);
  if (d >= start) return "Yesterday";
  start.setDate(start.getDate() - 5);
  return d >= start ? "This week" : "Earlier";
}

/** The notification centre. It opens as a circle growing out of the bell. */
export function NotificationPanel({ origin, unread, onClose }: { origin: { x: number; y: number }; unread: number; onClose: () => void }) {
  const router = useRouter();
  const still = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [view, setView] = useState<"list" | "settings">("list");
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [party, setParty] = useState(0);
  // Where the panel sits, measured so the circle starts exactly at the bell.
  const [at, setAt] = useState<string | null>(null);

  // Local changes show at once. While any are on their way to the server, reloads wait, so a row can't flicker back.
  const pending = useRef(0);
  const stamp = useRef(0);

  const reload = useCallback(async () => {
    if (pending.current) return;
    const mine = ++stamp.current;
    try {
      const page = await fetchPage(tab);
      if (mine !== stamp.current) return;
      setItems((old) => {
        const last = page.items.at(-1)?.id;
        // Keep older pages that were already loaded.
        const older = page.more && last ? (old ?? []).filter((i) => i.id < last) : [];
        if (!older.length) setMore(page.more);
        return [...page.items, ...older];
      });
      setPrefs((p) => p ?? page.prefs);
      setError(null);
    } catch {
      if (mine === stamp.current) setError("Couldn't load your notifications. Check your connection and try again.");
    }
  }, [tab]);

  useEffect(() => {
    // Deferred so opening and switching tabs paint first.
    const t = setTimeout(reload, 0);
    window.addEventListener(NOTIFY_EVENT, reload);
    return () => {
      clearTimeout(t);
      window.removeEventListener(NOTIFY_EVENT, reload);
    };
  }, [reload]);

  const send = async (work: () => Promise<unknown>) => {
    pending.current++;
    stamp.current++;
    try {
      await work();
      setError(null);
    } catch {
      setError("That didn't save. Try again.");
    } finally {
      pending.current--;
      void reload();
    }
  };

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (panel.current?.contains(t) || t.closest?.("[data-notification-bell]")) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key, true);
      // Give the keyboard back to the bell, unless something else took it.
      if (document.activeElement === document.body) [...document.querySelectorAll<HTMLElement>("[data-notification-bell]")].find((b) => b.offsetWidth)?.focus({ preventScroll: true });
    };
  }, [onClose]);

  const place = useCallback(
    (el: HTMLDivElement | null) => {
      panel.current = el;
      if (!el) return;
      setAt(`${origin.x - el.offsetLeft}px ${origin.y - el.offsetTop}px`);
      el.focus({ preventScroll: true });
    },
    [origin],
  );

  const shown = (items ?? []).filter((i) => tab === "all" || !i.read);
  const readCount = (items ?? []).filter((i) => i.read).length;

  const setRead = (id: number, read: boolean) => {
    setItems((list) => list?.map((i) => (i.id === id ? { ...i, read } : i)) ?? null);
    void send(() => markNotificationsReadAction([id], read));
  };
  const remove = (id: number) => {
    setItems((list) => list?.filter((i) => i.id !== id) ?? null);
    void send(() => removeNotificationsAction([id]));
  };
  const open = (n: NotificationItem) => {
    if (!n.read) setRead(n.id, true);
    if (n.href) router.push(n.href);
    onClose();
  };
  /** Rows switch to read one after another, like a wave going down the list. */
  const readAll = () => {
    const ids = (items ?? []).filter((i) => !i.read).map((i) => i.id);
    ids.forEach((id, k) => setTimeout(() => setItems((list) => list?.map((i) => (i.id === id ? { ...i, read: true } : i)) ?? null), still ? 0 : Math.min(k, 14) * 55));
    setParty((p) => p + 1);
    void send(() => Promise.all([markNotificationsReadAction("all"), new Promise((r) => setTimeout(r, still ? 0 : 900))]));
  };
  const clearRead = () => {
    setItems((list) => list?.filter((i) => !i.read) ?? null);
    void send(() => removeNotificationsAction("read"));
  };
  const loadMore = async () => {
    const last = items?.at(-1)?.id;
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(tab, last);
      setItems((list) => [...(list ?? []), ...page.items.filter((i) => !list?.some((x) => x.id === i.id))]);
      setMore(page.more);
      setError(null);
    } catch {
      setError("Couldn't load older notifications. Try again.");
    } finally {
      setLoadingMore(false);
    }
  };
  const setPref = (k: NotificationKind, on: boolean) => {
    if (!prefs) return;
    const next = { ...prefs, [k]: on };
    setPrefs(next);
    setNotificationPrefsAction(next).then(
      () => setError(null),
      () => {
        setPrefs(prefs);
        setError("That didn't save. Try again.");
      },
    );
  };

  const settings = view === "settings";
  const shut = `circle(0px at ${at ?? "0px 0px"})`;
  return (
    <motion.div
      ref={place}
      role="dialog"
      aria-label="Notifications"
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={at ? { opacity: 1, clipPath: still ? "none" : [shut, `circle(1800px at ${at})`] } : { opacity: 0 }}
      exit={still ? { opacity: 0 } : { opacity: [1, 1, 0], clipPath: shut, transition: { duration: 0.32, ease: [0.5, 0, 0.75, 0] } }}
      transition={{ clipPath: { duration: 0.75, ease: [0.3, 0, 0.2, 1] }, opacity: { duration: 0.1 } }}
      className="fixed inset-x-2 bottom-2 top-16 z-[60] flex flex-col overflow-clip rounded-3xl border border-white/10 bg-zinc-950/95 shadow-2xl shadow-black/60 outline-none backdrop-blur-2xl md:inset-x-auto md:bottom-auto md:left-[16.75rem] md:top-3 md:h-[min(46rem,calc(100vh-1.5rem))] md:w-[27rem]"
    >
      {/* Slow glow drifting behind the header. */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute -top-24 left-0 h-48 w-72 rounded-full bg-gradient-to-r from-violet-500/30 to-fuchsia-500/30 blur-3xl"
        animate={still ? undefined : { x: [-40, 180, -40], scale: [1, 1.2, 1] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <header className="relative flex items-center gap-2 px-5 pb-3 pt-5">
        <AnimatePresence mode="popLayout" initial={false}>
          {settings && (
            <motion.button
              key="back"
              type="button"
              aria-label="Back to notifications"
              onClick={() => setView("list")}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              whileHover={{ x: -3 }}
              className="-ml-1.5 cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              <ArrowLeft size={17} />
            </motion.button>
          )}
        </AnimatePresence>
        <motion.h2 layout="position" className="text-lg font-semibold tracking-tight">
          {settings ? "What to notify me about" : "Notifications"}
        </motion.h2>
        <AnimatePresence>
          {!settings && unread > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 18 }}
              className="flex h-5 min-w-5 items-center justify-center overflow-hidden rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-1.5 text-[11px] font-semibold tabular-nums text-on-accent"
            >
              <RollingCount n={unread} />
            </motion.span>
          )}
        </AnimatePresence>
        <span className="ml-auto flex items-center gap-1">
          <IconButton label="Choose what to be notified about" active={settings} onClick={() => setView(settings ? "list" : "settings")} spin={90}>
            <Settings2 size={17} />
          </IconButton>
          <IconButton label="Close notifications" onClick={onClose} spin={90}>
            <X size={17} />
          </IconButton>
        </span>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col [perspective:1200px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, rotateY: settings ? 35 : -35, x: settings ? 60 : -60 }}
            animate={{ opacity: 1, rotateY: 0, x: 0 }}
            exit={{ opacity: 0, rotateY: settings ? -35 : 35, x: settings ? -60 : 60, transition: { duration: 0.16 } }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <FormError message={error} className="mx-5 mb-2" />
            {settings ? (
              <PrefList prefs={prefs} onChange={setPref} />
            ) : (
              <>
                <div className="flex items-center gap-2 px-5 pb-3">
                  <div className="flex rounded-xl border border-white/[0.07] bg-white/[0.03] p-1 text-sm" role="tablist" aria-label="Show">
                    {(["all", "unread"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        role="tab"
                        aria-selected={tab === t}
                        onClick={() => {
                          if (t === tab) return;
                          stamp.current++;
                          setItems(null);
                          setMore(false);
                          setTab(t);
                        }}
                        className={cn("relative cursor-pointer rounded-lg px-3 py-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400/60", tab === t ? "text-white" : "text-zinc-400 hover:text-zinc-200")}
                      >
                        {tab === t && <motion.span layoutId="notification-tab" className="absolute inset-0 rounded-lg bg-white/[0.1]" transition={{ type: "spring", stiffness: 420, damping: 30 }} />}
                        <span className="relative">{t === "all" ? "All" : "Unread"}</span>
                      </button>
                    ))}
                  </div>
                  <span className="relative ml-auto">
                    <Button variant="ghost" className="px-2.5 py-1.5 text-xs" disabled={unread === 0} onClick={readAll}>
                      <CheckCheck size={14} /> Mark all read
                    </Button>
                    {party > 0 && !still && <Confetti key={party} />}
                  </span>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3">
                  {items === null && !error ? (
                    <Skeleton />
                  ) : (
                    <ul className="relative -mx-3 space-y-2 overflow-x-clip px-3" aria-live="polite">
                      <AnimatePresence mode="popLayout">
                        {shown.flatMap((n, i) => {
                          const label = dayLabel(n.at);
                          const row = (
                            <NotificationRow key={n.id} n={n} index={i} onOpen={() => open(n)} onRead={(r) => setRead(n.id, r)} onRemove={() => remove(n.id)} />
                          );
                          if (i > 0 && dayLabel(shown[i - 1].at) === label) return [row];
                          return [
                            <motion.li
                              key={label}
                              layout
                              initial={{ opacity: 0, x: -16 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0 }}
                              className="px-2 pt-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                            >
                              {label}
                            </motion.li>,
                            row,
                          ];
                        })}
                      </AnimatePresence>
                    </ul>
                  )}
                  <AnimatePresence>{items !== null && shown.length === 0 && !more && <Empty unreadTab={tab === "unread"} />}</AnimatePresence>
                  {more && (
                    <Button variant="subtle" className="mt-3 w-full py-2 text-xs" disabled={loadingMore} onClick={loadMore}>
                      {loadingMore && <Spinner />} Show older
                    </Button>
                  )}
                </div>
                <AnimatePresence>
                  {tab === "all" && readCount > 0 && (
                    <motion.footer
                      initial={{ y: 40, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 40, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="border-t border-white/[0.06] p-2"
                    >
                      <Button variant="ghost" className="w-full py-2 text-xs text-zinc-400" onClick={clearRead}>
                        <Sparkles size={14} /> Clear all read notifications
                      </Button>
                    </motion.footer>
                  )}
                </AnimatePresence>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function IconButton({ label, onClick, active, spin, children }: { label: string; onClick: () => void; active?: boolean; spin: number; children: React.ReactNode }) {
  return (
    <motion.button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      whileHover={{ rotate: spin, scale: 1.1 }}
      whileTap={{ scale: 0.8 }}
      transition={{ type: "spring", stiffness: 300, damping: 16 }}
      className={cn("cursor-pointer rounded-lg p-1.5 outline-none hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400/60", active ? "text-violet-300" : "text-zinc-400")}
    >
      {children}
    </motion.button>
  );
}

function PrefList({ prefs, onChange }: { prefs: NotificationPrefs | null; onChange: (k: NotificationKind, on: boolean) => void }) {
  if (!prefs) return <Skeleton />;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
      <p className="mb-4 text-sm text-zinc-500">These choices are only for the bell. Emails have their own, in Settings › Account. You never hear about your own changes.</p>
      <ul className="space-y-2">
        {(Object.keys(NOTIFICATION_KINDS) as NotificationKind[]).map((k, i) => (
          <motion.li
            key={k}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 26, delay: 0.05 + i * 0.05 }}
            className={cn("flex items-center gap-4 rounded-2xl border p-3 transition-colors duration-300", prefs[k] ? "border-violet-400/20 bg-violet-500/[0.07]" : "border-white/[0.06] bg-white/[0.02]")}
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{NOTIFICATION_KINDS[k].label}</p>
              <p className="text-xs text-zinc-500">{NOTIFICATION_KINDS[k].text}</p>
            </div>
            <Toggle checked={prefs[k]} onChange={(v) => onChange(k, v)} label={<span className="sr-only">{NOTIFICATION_KINDS[k].label}</span>} />
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

function Skeleton() {
  return (
    <ul className="space-y-2" aria-label="Loading">
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.li
          key={i}
          className="flex h-[74px] items-center gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0.4, 1] }}
          transition={{ duration: 1.6, delay: 0.15 + i * 0.1, repeat: Infinity, repeatType: "reverse" }}
        >
          <span className="h-9 w-9 rounded-full bg-white/[0.07]" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-4/5 rounded-full bg-white/[0.07]" />
            <span className="block h-2.5 w-2/5 rounded-full bg-white/[0.05]" />
          </span>
        </motion.li>
      ))}
    </ul>
  );
}

/** A dozing bell for when there's nothing to see. */
function Empty({ unreadTab }: { unreadTab: boolean }) {
  const still = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}
      transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.2 }}
      className="flex flex-col items-center px-8 py-20 text-center"
    >
      <span className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 text-violet-300">
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border border-violet-400/40"
          animate={still ? undefined : { scale: [1, 1.5], opacity: [0.7, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeOut" }}
        />
        <motion.span className="flex origin-top" animate={still ? undefined : { rotate: [-7, 7, -7] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
          <BellRing size={34} />
        </motion.span>
        {!still &&
          [0, 1, 2].map((i) => (
            <motion.span
              key={i}
              aria-hidden
              className="absolute right-2 top-1 text-sm font-semibold text-fuchsia-300"
              initial={{ opacity: 0 }}
              animate={{ x: [0, 14, 8, 24], y: [0, -18, -34, -50], opacity: [0, 1, 1, 0], scale: [0.6, 0.9, 1.1, 1.3] }}
              transition={{ duration: 3, delay: i, repeat: Infinity, ease: "easeOut" }}
            >
              z
            </motion.span>
          ))}
      </span>
      <p className="font-medium text-zinc-200">{unreadTab ? "You're all caught up" : "Nothing here yet"}</p>
      <p className="mt-1 text-sm text-zinc-500">{unreadTab ? "Anything new will ring the bell." : "Assignments, comments, status changes and due dates that involve you will show up here."}</p>
    </motion.div>
  );
}

const SHADES = ["var(--color-violet-400)", "var(--color-fuchsia-400)", "var(--tm-aurora-3)", "#fbbf24", "#34d399"];
const PIECES = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * Math.PI * 2;
  const reach = 50 + ((i * 37) % 60);
  return { x: Math.cos(angle) * reach * 1.4, y: Math.sin(angle) * reach, turn: (i * 97) % 540, shade: SHADES[i % SHADES.length], long: i % 3 === 0 };
});

function Confetti() {
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-20">
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-[2px]"
          style={{ background: p.shade, width: p.long ? 4 : 6, height: p.long ? 11 : 6 }}
          initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 70], scale: [0, 1.2, 0.6], rotate: p.turn, opacity: [1, 1, 0] }}
          transition={{ duration: 1.3, ease: "easeOut" }}
        />
      ))}
    </span>
  );
}
