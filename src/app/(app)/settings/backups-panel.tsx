"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { Archive, Check, Clock, Copy, DatabaseBackup, Download, FolderOpen, HardDrive, History, LifeBuoy, Minus, MousePointerClick, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Badge, Button, cn } from "@/components/ui";
import { AnimatedNumber, FormError, Spinner } from "@/components/motion";
import { Modal } from "@/components/modal";
import { SelectMenu } from "@/components/popover";
import { Toggle } from "@/components/toggle";
import { TypeToConfirm } from "@/components/type-to-confirm";
import { backupNowAction, deleteBackupAction, restoreBackupAction, setBackupScheduleAction } from "@/app/actions/backups";
import { KEEP_MAX, KEEP_MIN, type BackupInfo, type BackupJob, type BackupLast, type BackupSchedule } from "@/lib/backup-shared";
import { DAY_PRESETS, WEEK, describeDays } from "@/lib/recurring-shared";
import { formatBytes } from "@/lib/task-meta";
import { PhaseList, Percent, Roll, Vault, useJobPlayback } from "./backup-vault";
import { Section } from "./section";

export type BackupsPanelProps = {
  schedule: BackupSchedule;
  days: { date: string; saved: boolean }[];
  last: BackupLast | null;
  next: string | null;
  backups: BackupInfo[];
  freeBytes: number;
  folder: string;
  job: BackupJob | null;
};

const noop = () => () => {};
/** False while rendering on the server, so times in the visitor's own zone only appear in the browser. */
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

export function BackupsPanel(props: BackupsPanelProps) {
  const router = useRouter();
  // Only a job that is still running matters on arrival; old results are in props.last.
  const [job, setJob] = useState<BackupJob | null>(props.job?.state === "running" ? props.job : null);
  const [error, setError] = useState<string>();
  const [starting, start] = useTransition();
  const polling = job?.state === "running";

  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    const t = setInterval(async () => {
      try {
        const res = await fetch("/api/backups/status", { cache: "no-store" });
        // After a restore the person may no longer be an admin, or exist at all.
        if (res.redirected || res.status === 404) return window.location.assign("/dashboard");
        const next = (await res.json()) as BackupJob | null;
        if (stopped) return;
        setJob(next ?? { id: "lost", type: "backup", phase: 0, progress: 0, state: "failed", error: "The app restarted before this finished. Nothing was changed." });
        if (next?.state !== "running") router.refresh();
      } catch {
        // A dropped request; the next one will tell.
      }
    }, 350);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [polling, router]);

  const begin = (action: () => Promise<{ job?: BackupJob; error?: string }>) =>
    start(async () => {
      setError(undefined);
      const r = await action();
      if (r.job) setJob(r.job);
      else setError(r.error);
    });

  const busy = starting || polling;
  return (
    <>
      <Hero {...props} job={job?.type === "backup" ? job : null} busy={busy} error={error} onBackup={() => begin(backupNowAction)} onSettled={() => setJob(null)} />
      <ScheduleSection schedule={props.schedule} />
      <ListSection backups={props.backups} folder={props.folder} freeBytes={props.freeBytes} busy={busy} onRestore={(name) => begin(() => restoreBackupAction(name))} />
      <RestoreOverlay job={job?.type === "restore" ? job : null} onClose={() => setJob(null)} />
    </>
  );
}

/* ----------------------------------- hero --------------------------------- */

function Hero({ schedule, days, last, next, backups, job, busy, error, onBackup, onSettled }: BackupsPanelProps & { busy: boolean; error?: string; onBackup: () => void; onSettled: () => void }) {
  const play = useJobPlayback(job);
  const mounted = useMounted();
  const total = backups.reduce((n, b) => n + b.size, 0);
  const newest = backups[0];

  // Leave the celebration up for a moment, then go back to the countdown.
  useEffect(() => {
    if (play.mode !== "done") return;
    const t = setTimeout(onSettled, 4200);
    return () => clearTimeout(t);
  }, [play.mode, onSettled]);

  const failedBefore = play.mode === "idle" && last && !last.ok;
  const mode = play.mode !== "idle" ? play.mode : failedBefore ? "failed" : schedule.enabled && schedule.days.length ? "idle" : "off";
  const title =
    play.mode === "running" ? "Backing up…"
    : play.mode === "done" ? "Backed up!"
    : play.mode === "failed" ? "That backup didn't work"
    : failedBefore ? "The last backup didn't work"
    : mode === "off" ? "Automatic backups are off"
    : backups.length ? "Your data is backed up" : "First backup coming up";

  return (
    <Section title="Backups" text="Copies of the whole app: projects, tasks, people, settings, attachments and photos. People can keep working while one is made.">
      <div className="flex flex-col items-center gap-8 md:flex-row">
        <Vault mode={mode} progress={play.progress} />
        <div className="w-full min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={play.mode === "running" ? "running" : title}
              initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, filter: "blur(6px)", transition: { duration: 0.15 } }}
              transition={{ type: "spring", stiffness: 300, damping: 28 }}
            >
              <h3 className="flex items-baseline gap-3 text-2xl font-semibold tracking-tight">
                <span className={cn((play.mode === "running" || play.mode === "done") && "text-shimmer")}>{title}</span>
                {play.mode === "running" && <span className="text-lg text-zinc-400"><Percent value={play.progress} /></span>}
              </h3>
              {play.mode === "running" ? (
                <div className="mt-4"><PhaseList type="backup" shown={play.shown} /></div>
              ) : play.mode === "failed" || failedBefore ? (
                <div className="mt-3 space-y-2">
                  <FormError message={job?.error ?? last?.error ?? "Something went wrong."} />
                  {schedule.enabled && !job && last?.kind === "auto" && <p className="text-sm text-zinc-400">The app tries again every hour.</p>}
                </div>
              ) : (
                <div className="mt-1.5 text-sm text-zinc-400">
                  {newest ? <>Latest: {mounted ? ago(newest.createdAt) : "…"}, {formatBytes(newest.size)}</> : "No backups yet."}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {play.mode !== "running" && next && schedule.enabled && <Countdown to={next} />}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}>
              <Button type="button" onClick={onBackup} disabled={busy || play.mode === "running"}>
                {busy || play.mode === "running" ? <Spinner /> : <motion.span animate={{ y: [0, -2, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}><DatabaseBackup size={16} /></motion.span>}
                Back up now
              </Button>
            </motion.div>
            <span className="text-sm text-zinc-500"><AnimatedNumber value={backups.length} /> saved, {formatBytes(total)} in total</span>
          </div>
          <FormError message={error} className="mt-4" />
        </div>
      </div>

      <DayStrip days={days} />
    </Section>
  );
}

/** One tile per day for two weeks; days with a backup light up in a wave. */
function DayStrip({ days }: { days: { date: string; saved: boolean }[] }) {
  return (
    <div className="mt-8 border-t border-white/[0.06] pt-5">
      <p className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-400">Last two weeks</p>
      <ul className="grid grid-cols-7 gap-2 sm:grid-cols-[repeat(14,minmax(0,1fr))]">
        {days.map((d, i) => {
          const label = new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
          return (
            <motion.li
              key={d.date}
              title={`${label}: ${d.saved ? "backed up" : "no backup"}`}
              aria-label={`${label}: ${d.saved ? "backed up" : "no backup"}`}
              initial={{ opacity: 0, y: 20, scale: 0.6 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: -4, scale: 1.08 }}
              transition={{ type: "spring", stiffness: 420, damping: 20, delay: i * 0.035 }}
              className={cn("relative flex h-12 flex-col items-center justify-center overflow-hidden rounded-xl border text-xs", d.saved ? "border-transparent text-on-accent" : "border-white/10 bg-white/[0.03] text-zinc-500")}
            >
              <AnimatePresence>
                {d.saved && (
                  <motion.span key="fill" className="absolute inset-0 bg-gradient-to-br from-violet-500 to-fuchsia-500" initial={{ y: "100%" }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 22, delay: 0.25 + i * 0.045 }} />
                )}
              </AnimatePresence>
              {d.saved && (
                <motion.span
                  className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  initial={{ left: "-60%" }}
                  animate={{ left: "130%" }}
                  transition={{ duration: 0.9, delay: 0.8 + i * 0.07, repeat: Infinity, repeatDelay: 6 }}
                />
              )}
              <span className="relative font-semibold tabular-nums">{Number(d.date.slice(8))}</span>
              <span className="relative flex h-3 items-center">
                {d.saved ? (
                  <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 14, delay: 0.45 + i * 0.045 }}><Check size={11} strokeWidth={3} /></motion.span>
                ) : (
                  <span className="h-1 w-1 rounded-full bg-zinc-600" />
                )}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const s = now === null ? 0 : Math.max(0, Math.round((Date.parse(to) - now) / 1000));
  const parts = [
    { n: Math.floor(s / 86400), l: "days" },
    { n: Math.floor(s / 3600) % 24, l: "hrs" },
    { n: Math.floor(s / 60) % 60, l: "min" },
    { n: s % 60, l: "sec" },
  ].slice(s >= 86400 ? 0 : 1);
  if (now !== null && s === 0) {
    return (
      <p className="mt-4 flex items-center gap-2 text-sm text-violet-300">
        <motion.span animate={{ rotate: 360 }} transition={{ duration: 3, repeat: Infinity, ease: "linear" }}><Clock size={14} /></motion.span>
        The next automatic backup starts within a minute.
      </p>
    );
  }
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs text-zinc-500">Next automatic backup in</p>
      <div className="flex gap-2" role="timer" aria-live="off">
        {parts.map((p, i) => (
          <motion.div key={p.l} initial={{ opacity: 0, rotateX: -80, y: 10 }} animate={{ opacity: 1, rotateX: 0, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.1 + i * 0.07 }} className="flex w-14 flex-col items-center rounded-xl border border-white/10 bg-white/[0.04] py-1.5">
            <Roll value={now === null ? "––" : String(p.n).padStart(2, "0")} className="text-lg font-semibold" />
            <span className="text-[10px] uppercase tracking-wider text-zinc-500">{p.l}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ago(iso: string) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const f = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (s > -60) return "just now";
  if (s > -3600) return f.format(Math.round(s / 60), "minute");
  if (s > -86400) return f.format(Math.round(s / 3600), "hour");
  return f.format(Math.round(s / 86400), "day");
}

/* --------------------------------- schedule ------------------------------- */

function ScheduleSection({ schedule }: { schedule: BackupSchedule }) {
  const [s, setS] = useState(schedule);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();
  const save = (change: Partial<BackupSchedule>) => {
    const next = { ...s, ...change };
    setS(next);
    start(async () => setError((await setBackupScheduleAction(next)).error));
  };
  const time = `${String(s.hour).padStart(2, "0")}:00`;

  return (
    <Section title="Schedule" text="If the app is off when a backup is due, it runs as soon as the app is back." aside={<Toggle checked={s.enabled} onChange={(enabled) => save({ enabled })} label="Automatic backups" />}>
      <AnimatePresence initial={false}>
        {s.enabled && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-1">
              <div role="group" aria-label="Backup days" className="flex flex-wrap gap-1.5">
                {WEEK.map((w, i) => {
                  const on = s.days.includes(w.d);
                  return (
                    <motion.button
                      key={w.d}
                      type="button"
                      aria-pressed={on}
                      aria-label={w.long}
                      title={w.long}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0, scale: on ? [1, 1.14, 1] : 1 }}
                      transition={{ delay: i * 0.03, duration: 0.3 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.88 }}
                      onClick={() => save({ days: on ? s.days.filter((d) => d !== w.d) : [...s.days, w.d] })}
                      className={cn("h-9 w-12 cursor-pointer rounded-lg text-xs font-medium transition-colors", on ? "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-on-accent shadow-md shadow-violet-500/20" : "bg-white/[0.06] text-zinc-400 hover:bg-white/10 hover:text-zinc-200")}
                    >
                      {w.short}
                    </motion.button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                at
                <SelectMenu label="Backup time" value={s.hour} onChange={(hour) => save({ hour })} options={Array.from({ length: 24 }, (_, h) => ({ value: h, label: `${String(h).padStart(2, "0")}:00` }))} width={120} />
              </div>
              <div className="flex gap-1">
                {DAY_PRESETS.map((p) => (
                  <Button key={p.label} type="button" variant="ghost" className="px-2.5 py-1 text-xs" onClick={() => save({ days: p.days })}>{p.label}</Button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-white/[0.06] p-1 pt-5">
              <span className="text-sm text-zinc-300">Keep the newest</span>
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                <StepButton label="Keep one fewer" disabled={s.keep <= KEEP_MIN} onClick={() => save({ keep: s.keep - 1 })}><Minus size={14} /></StepButton>
                <Roll value={s.keep} className="w-9 justify-center text-base font-semibold" />
                <StepButton label="Keep one more" disabled={s.keep >= KEEP_MAX} onClick={() => save({ keep: s.keep + 1 })}><Plus size={14} /></StepButton>
              </div>
              <span className="text-sm text-zinc-300">automatic backups</span>
              <div className="flex gap-1">
                {[7, 14, 30].map((n) => (
                  <Button key={n} type="button" variant="ghost" className={cn("px-2.5 py-1 text-xs", s.keep === n && "bg-white/5 text-white")} onClick={() => save({ keep: n })}>{n}</Button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.p key={`${s.enabled}${s.days}${s.hour}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn("mt-4 text-xs", error ? "text-red-300" : !s.enabled || s.days.length === 0 ? "text-amber-300/90" : "text-zinc-500")}>
        {error ??
          (!s.enabled
            ? "Nothing is backed up unless you press Back up now."
            : s.days.length === 0
              ? "No days are picked, so automatic backups won't run."
              : `Backs up ${describeDays(s.days)} at ${time}, in the app's time zone. Older automatic backups are deleted after the next one. Backups you make yourself are never deleted for you.`)}
      </motion.p>
    </Section>
  );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <motion.button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.8 }} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30">
      {children}
    </motion.button>
  );
}

/* ----------------------------------- list --------------------------------- */

const KINDS = {
  auto: { label: "Automatic", icon: Clock, cls: "bg-violet-500/15 text-violet-300" },
  manual: { label: "Made by hand", icon: MousePointerClick, cls: "bg-emerald-500/15 text-emerald-300" },
  "before-restore": { label: "Before a restore", icon: LifeBuoy, cls: "bg-amber-500/15 text-amber-300" },
  unknown: { label: "Can't be read", icon: Archive, cls: "bg-red-500/15 text-red-300" },
} as const;

function ListSection({ backups, folder, freeBytes, busy, onRestore }: { backups: BackupInfo[]; folder: string; freeBytes: number; busy: boolean; onRestore: (name: string) => void }) {
  const mounted = useMounted();
  const [restoring, setRestoring] = useState<BackupInfo | null>(null);
  const [deleting, setDeleting] = useState<BackupInfo | null>(null);
  const [removing, startRemove] = useTransition();
  const biggest = Math.max(1, ...backups.map((b) => b.size));
  const when = (b: BackupInfo) => (mounted ? new Date(b.createdAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "…");

  return (
    <Section title="Saved backups" text="Ordinary .tar.gz files you can open, copy or move. Put one from another server in this folder and it shows up here, ready to restore." aside={<Badge className="bg-white/[0.06] text-zinc-400"><HardDrive size={12} /> {formatBytes(freeBytes)} free</Badge>}>
      <FolderPath folder={folder} />
      {backups.length === 0 && (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 py-12 text-center">
          <motion.span className="text-violet-300" animate={{ y: [0, -10, 0], rotate: [0, -6, 6, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}><Archive size={34} /></motion.span>
          <p className="text-sm text-zinc-400">Your backups will land here.</p>
        </motion.div>
      )}
      <ul className="space-y-2">
        <AnimatePresence mode="popLayout">
          {backups.map((b, i) => {
            const k = KINDS[b.kind ?? "unknown"];
            return (
              <motion.li
                key={b.name}
                layout
                initial={{ opacity: 0, x: -40, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 90, scale: 0.8, rotate: 4, filter: "blur(6px)" }}
                transition={{ type: "spring", stiffness: 340, damping: 28, delay: Math.min(i, 10) * 0.04 }}
                whileHover={{ x: 4 }}
                className="relative overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 transition-colors hover:border-violet-400/40"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <motion.span initial={{ rotate: -120, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 16, delay: 0.12 + Math.min(i, 10) * 0.04 }} className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", k.cls)}>
                    <k.icon size={18} />
                  </motion.span>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{when(b)} <Badge className={k.cls}>{k.label}</Badge></p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500" title={b.name}>
                      {formatBytes(b.size)}
                      {b.contents ? ` · ${plural(b.contents.tasks, "task")} · ${plural(b.contents.projects, "project")} · ${plural(b.contents.files, "file")} · ${plural(b.contents.users, "user")}` : ` · ${b.name}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="subtle" className="group px-3 py-1.5 text-xs" disabled={busy || !b.contents} onClick={() => setRestoring(b)}>
                      <RotateCcw size={13} className="transition-transform duration-500 group-hover:-rotate-[360deg]" /> Restore
                    </Button>
                    <motion.a href={`/api/backups/${encodeURIComponent(b.name)}`} download whileHover={{ y: 2 }} whileTap={{ scale: 0.85 }} aria-label="Download this backup" title="Download" className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"><Download size={16} /></motion.a>
                    <motion.button type="button" whileHover={{ rotate: [0, -12, 12, 0] }} whileTap={{ scale: 0.85 }} disabled={busy} onClick={() => setDeleting(b)} aria-label="Delete this backup" title="Delete" className="cursor-pointer rounded-lg p-2 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-40"><Trash2 size={16} /></motion.button>
                  </div>
                </div>
                {/* Size, relative to the biggest backup */}
                <motion.span className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-violet-500 to-fuchsia-500" initial={{ width: 0 }} animate={{ width: `${(b.size / biggest) * 100}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.2 + Math.min(i, 10) * 0.05 }} />
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      <Modal open={!!restoring} onClose={() => setRestoring(null)} title="Restore this backup?">
        {restoring && (
          <TypeToConfirm
            phrase="restore"
            backLabel="Cancel"
            description={
              <>
                Everything goes back to how it was on <strong className="text-zinc-100">{when(restoring)}</strong>: tasks, files, people, passwords, access tokens and settings. Anything added since then disappears. A safety copy of today&apos;s data is saved first, so you can undo this.
              </>
            }
            actionLabel="Restore"
            icon={<History size={15} />}
            danger
            pending={busy}
            onBack={() => setRestoring(null)}
            onConfirm={() => {
              onRestore(restoring.name);
              setRestoring(null);
            }}
          />
        )}
      </Modal>
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this backup?">
        {deleting && (
          <div>
            <p className="text-sm text-zinc-300">The backup from {when(deleting)} will be deleted from the folder too. This can&apos;t be undone.</p>
            <div className="mt-6 flex justify-between">
              <Button type="button" variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
              <Button
                type="button"
                variant="danger"
                disabled={removing}
                onClick={() =>
                  startRemove(async () => {
                    await deleteBackupAction(deleting.name);
                    setDeleting(null);
                  })
                }
              >
                {removing ? <Spinner /> : <Trash2 size={15} />} Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Section>
  );
}

const plural = (n: number, word: string) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

function FolderPath({ folder }: { folder: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(folder);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] py-2 pl-4 pr-2">
      <motion.span className="text-violet-300" animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 3 }}><FolderOpen size={17} /></motion.span>
      <code className="min-w-0 flex-1 break-all font-mono text-xs text-zinc-300">{folder}</code>
      <Button type="button" variant="ghost" className="px-3 py-1.5 text-xs" onClick={copy}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={String(copied)} initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ duration: 0.15 }} className={copied ? "text-emerald-400" : ""}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </motion.span>
        </AnimatePresence>
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

/* ---------------------------------- restore ------------------------------- */

/** Covers the whole app during a restore, since everything underneath is about to change. */
function RestoreOverlay({ job, onClose }: { job: BackupJob | null; onClose: () => void }) {
  const mounted = useMounted();
  const play = useJobPlayback(job);
  useEffect(() => {
    if (play.mode !== "done") return;
    // A full reload: names, themes and everything else may be different now.
    const t = setTimeout(() => window.location.assign("/settings/backups"), 2600);
    return () => clearTimeout(t);
  }, [play.mode]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {job && (
        <motion.div role="dialog" aria-modal="true" aria-label="Restoring" className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-zinc-950/90 p-6 backdrop-blur-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {/* Rings rushing inwards: travelling back in time */}
          {play.mode === "running" &&
            [0, 1, 2, 3, 4].map((i) => (
              <motion.span key={i} className="absolute h-[120vmax] w-[120vmax] rounded-full border-2 border-violet-400/40" initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 0.08], opacity: [0, 0.8, 0], rotate: -90 }} transition={{ duration: 2.5, repeat: Infinity, delay: i * 0.5, ease: "easeIn" }} />
            ))}
          <motion.div className="relative flex flex-col items-center gap-7" initial={{ scale: 0.7, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 240, damping: 22 }}>
            <Vault mode={play.mode === "idle" ? "running" : play.mode} progress={play.progress} restoring />
            <AnimatePresence mode="wait">
              <motion.h2 key={play.mode} initial={{ opacity: 0, y: 16, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -12 }} className="text-2xl font-semibold tracking-tight">
                {play.mode === "done" ? <span className="text-shimmer">Welcome back</span> : play.mode === "failed" ? "The restore didn't work" : <>Turning back the clock <span className="text-zinc-400"><Percent value={play.progress} /></span></>}
              </motion.h2>
            </AnimatePresence>
            {play.mode === "failed" ? (
              <div className="flex max-w-md flex-col items-center gap-4 text-center">
                <FormError message={job.error} />
                <p className="text-sm text-zinc-400">Your data is as it was before.</p>
                <Button type="button" variant="subtle" onClick={onClose}><X size={15} /> Close</Button>
              </div>
            ) : (
              <PhaseList type="restore" shown={play.shown} />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
