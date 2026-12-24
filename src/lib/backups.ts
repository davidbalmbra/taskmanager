import "server-only";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import Database from "better-sqlite3";
import { getDb, replaceDb, schema } from "./db";
import { RESTORE_PREFIX, finishSwap, swapIn, undoSwap } from "./db/restore-files";
import { localNow, timeZone } from "./email/notify";
import { AVATARS_DIR, BACKUPS_DIR, DATA_DIR, UPLOADS_DIR } from "./paths";
import { publish } from "./realtime";
import { addDays } from "./recurring-shared";
import { getSetting, setSetting } from "./settings";
import { formatBytes } from "./task-meta";
import type { BackupContents, BackupInfo, BackupJob, BackupKind } from "./backup-shared";

/**
 * Backups are plain .tar.gz files in DATA_DIR/backups, so they can be opened and copied without
 * the app. Each holds backup.json (what's inside), taskmanager.db, uploads and avatars.
 */
type Manifest = { format: 1; createdAt: string; kind: BackupKind; contents: BackupContents };

const MANIFEST = "backup.json";
const WORK_PREFIX = ".making-";
/** Safety copies made before a restore: only the newest few are kept. */
const KEEP_BEFORE_RESTORE = 3;
/** Automatic clean-up only touches names the app made itself, so a renamed backup is kept for good. */
const OWN_NAME = /^taskmanager-\d{4}-\d{2}-\d{2}-\d{6}-(auto|before-restore)\.tar\.gz$/;

/* ---------------------------------- jobs ---------------------------------- */

const g = globalThis as unknown as { __tmBackupJob?: BackupJob; __tmBackupTimer?: ReturnType<typeof setInterval>; __tmBackupFailedAt?: number };

/** The backup or restore that is running, or the last one that ran since the server started. */
export const currentJob = (): BackupJob | null => g.__tmBackupJob ?? null;

type Step = (phase: number, progress: number) => void;

/** Runs one backup or restore at a time. Returns null if another one is running. */
function startJob(type: BackupJob["type"], work: (step: Step) => Promise<string>): { job: BackupJob; finished: Promise<BackupJob> } | null {
  if (g.__tmBackupJob?.state === "running") return null;
  const job: BackupJob = { id: crypto.randomUUID(), type, phase: 0, progress: 0, state: "running" };
  g.__tmBackupJob = job;
  const finished = work((phase, progress) => {
    job.phase = phase;
    job.progress = Math.max(job.progress, Math.min(1, progress));
  }).then(
    (name) => Object.assign(job, { state: "done", progress: 1, name }),
    (e) => {
      console.error(`[backup] ${type} failed`, e);
      return Object.assign(job, { state: "failed", error: readable(e) });
    },
  );
  return { job, finished };
}

function readable(e: unknown) {
  const err = e as NodeJS.ErrnoException;
  if (err?.code === "ENOSPC") return "The disk is full.";
  if (err?.code === "EACCES" || err?.code === "EPERM") return "The app isn't allowed to write to the backups folder.";
  return err instanceof Error ? err.message : "Something went wrong.";
}

/* --------------------------------- listing -------------------------------- */

export function backupPath(name: string): string | null {
  if (!/^[^./\\][^/\\]*\.tar\.gz$/.test(name)) return null;
  const file = path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, name);
  return fs.statSync(/*turbopackIgnore: true*/ file, { throwIfNoEntry: false })?.isFile() ? file : null;
}

const manifests = new Map<string, Manifest | null>();

/** Reads backup.json from the start of the archive, without unpacking the rest. */
function readManifest(file: string, stat: fs.Stats): Manifest | null {
  const key = `${file}|${stat.size}|${stat.mtimeMs}`;
  const known = manifests.get(key);
  if (known !== undefined) return known;
  let found: Manifest | null = null;
  try {
    const fd = fs.openSync(file, "r");
    const head = Buffer.alloc(64 * 1024);
    let read: number;
    try {
      read = fs.readSync(fd, head, 0, head.length, 0);
    } finally {
      fs.closeSync(fd);
    }
    const tar = zlib.gunzipSync(head.subarray(0, read), { finishFlush: zlib.constants.Z_SYNC_FLUSH });
    // Tar is a run of 512-byte headers, each followed by the file's bytes padded to 512.
    for (let at = 0; at + 512 <= tar.length; ) {
      const name = tar.toString("utf8", at, at + 100).split("\0")[0];
      const size = parseInt(tar.toString("latin1", at + 124, at + 136), 8);
      if (!name || Number.isNaN(size)) break;
      if (name === MANIFEST) {
        const m = JSON.parse(tar.toString("utf8", at + 512, at + 512 + size)) as Manifest;
        if (m.format === 1 && !Number.isNaN(Date.parse(m.createdAt))) found = m;
        break;
      }
      at += 512 + Math.ceil(size / 512) * 512;
    }
  } catch {
    // Not one of ours, or damaged. It's still listed, without details.
  }
  manifests.set(key, found);
  return found;
}

export function listBackups(): BackupInfo[] {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  return fs
    .readdirSync(BACKUPS_DIR)
    .flatMap((name) => {
      const file = backupPath(name);
      if (!file) return [];
      const stat = fs.statSync(/*turbopackIgnore: true*/ file);
      const m = readManifest(file, stat);
      return [{ name, size: stat.size, createdAt: m?.createdAt ?? stat.mtime.toISOString(), kind: m?.kind ?? null, contents: m?.contents ?? null }];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function freeBytes() {
  const s = fs.statfsSync(DATA_DIR);
  return s.bavail * s.bsize;
}

/** Everything Settings > Backups shows. */
export function backupOverview() {
  const schedule = getSetting("backup.schedule");
  const backups = listBackups();
  const saved = new Set(backups.map((b) => localNow(timeZone(), new Date(b.createdAt)).date));
  const { date: today } = localNow();
  return {
    schedule,
    /** The last two weeks, oldest first, and whether each day has a backup. */
    days: Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((date) => ({ date, saved: saved.has(date) })),
    last: getSetting("backup.last"),
    next: nextRun()?.toISOString() ?? null,
    backups,
    freeBytes: freeBytes(),
    /** Where the folder is on the host when running in Docker (set by docker-compose.yml). */
    folder: path.join(process.env.HOST_DATA_DIR || DATA_DIR, "backups"),
    job: currentJob(),
  };
}

/* ---------------------------------- making -------------------------------- */

function run(args: string[], onTick?: () => void): Promise<string> {
  return new Promise((resolve, reject) => {
    // COPYFILE_DISABLE stops macOS adding its own "._" files when the app runs outside Docker.
    const p = spawn("tar", args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, COPYFILE_DISABLE: "1" } });
    const out: Buffer[] = [];
    let err = "";
    const timer = onTick && setInterval(onTick, 250);
    p.stdout.on("data", (d: Buffer) => out.push(d));
    p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    p.on("error", (e) => {
      clearInterval(timer);
      reject(e);
    });
    p.on("close", (code) => {
      clearInterval(timer);
      // An upload still being written isn't in the database copy yet, so it's no reason to fail.
      const harmless = code === 1 && err.trim().split("\n").every((l) => l.endsWith("file changed as we read it"));
      if (code === 0 || harmless) resolve(Buffer.concat(out).toString("utf8"));
      else reject(new Error(/no space left/i.test(err) ? "The disk is full." : `The archive couldn't be read or written. ${err.trim().split("\n")[0] ?? ""}`.trim()));
    });
  });
}

/** Adds a folder's files to the working folder as hard links (no extra space), or copies where links aren't supported. */
async function gather(from: string, to: string, onFile: (bytes: number) => void) {
  await fsp.mkdir(to, { recursive: true });
  const names = await fsp.readdir(from).catch(() => [] as string[]);
  let bytes = 0;
  for (const name of names) {
    const src = path.join(from, name);
    try {
      const stat = await fsp.lstat(src);
      if (!stat.isFile()) continue;
      await fsp.link(src, path.join(to, name)).catch((e) => {
        if (e.code === "ENOENT") throw e;
        return fsp.copyFile(src, path.join(to, name));
      });
      bytes += stat.size;
    } catch (e) {
      // Deleted since the folder was read, which is fine.
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    onFile(bytes);
  }
  return bytes;
}

function folderBytes(dir: string) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).reduce((n, f) => n + (fs.statSync(path.join(dir, f), { throwIfNoEntry: false })?.size ?? 0), 0);
}

function countRows(db: Database.Database): BackupContents {
  const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  return {
    users: n("select count(*) n from users"),
    projects: n("select count(*) n from projects where personal_owner_id is null"),
    tasks: n("select count(*) n from tasks"),
    files: n("select count(*) n from attachments"),
  };
}

async function writeBackup(kind: BackupKind, step: Step): Promise<string> {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const uploadBytes = folderBytes(UPLOADS_DIR) + folderBytes(AVATARS_DIR);
  const need = uploadBytes + folderBytes(DATA_DIR) * 2;
  if (freeBytes() < need) throw new Error(`Not enough free disk space: this backup may need up to ${formatBytes(need)}, and ${formatBytes(freeBytes())} is free.`);

  const now = new Date();
  const work = path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, WORK_PREFIX + crypto.randomUUID());
  await fsp.mkdir(work);
  try {
    // 1. A consistent copy of the database, while people keep working.
    const copy = path.join(work, "taskmanager.db");
    await getDb().$client.backup(copy, {
      progress: ({ totalPages, remainingPages }) => {
        if (totalPages) step(0, 0.15 * (1 - remainingPages / totalPages));
        return 500;
      },
    });
    const db = new Database(copy);
    let contents: BackupContents;
    try {
      db.pragma("journal_mode = DELETE"); // one self-contained file
      if (db.pragma("quick_check", { simple: true }) !== "ok") throw new Error("The database copy didn't pass its check.");
      contents = countRows(db);
    } finally {
      db.close();
    }

    // 2. Files come after the database, so every attachment in the copy has its file.
    step(1, 0.15);
    await gather(UPLOADS_DIR, path.join(work, "uploads"), (b) => step(1, 0.15 + (uploadBytes ? (0.15 * b) / uploadBytes : 0)));
    await gather(AVATARS_DIR, path.join(work, "avatars"), () => {});
    const manifest: Manifest = { format: 1, createdAt: now.toISOString(), kind, contents };
    await fsp.writeFile(path.join(work, MANIFEST), JSON.stringify(manifest, null, 2));

    // 3. Pack. backup.json goes first so the list can read it quickly.
    step(2, 0.3);
    const total = uploadBytes + fs.statSync(copy).size;
    const partial = path.join(work, "backup.partial");
    await run(["-czf", partial, "-C", work, MANIFEST, "taskmanager.db", "uploads", "avatars"], () => {
      const done = fs.statSync(partial, { throwIfNoEntry: false })?.size ?? 0;
      step(2, 0.3 + 0.55 * Math.min(1, done / Math.max(1, total)));
    });

    // 4. Read the whole archive back before calling it a backup.
    step(3, 0.88);
    await run(["-tzf", partial]);
    const stamp = `${localNow(timeZone(), now).date}-${localTime(now)}`;
    let name = `taskmanager-${stamp}-${kind}.tar.gz`;
    for (let i = 2; fs.existsSync(path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, name)); i++) name = `taskmanager-${stamp}-${kind}-${i}.tar.gz`;
    await fsp.rename(partial, path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, name));
    return name;
  } finally {
    await fsp.rm(work, { recursive: true, force: true });
  }
}

/** HHMMSS in the workspace time zone. */
function localTime(at: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: timeZone(), hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(at).replace(/\D/g, "");
}

/** Deletes automatic backups and safety copies beyond the number to keep. */
export function pruneBackups(except?: string) {
  const own = listBackups().filter((b) => OWN_NAME.test(b.name));
  const old = [
    ...own.filter((b) => b.name.endsWith("-auto.tar.gz")).slice(getSetting("backup.schedule").keep),
    ...own.filter((b) => b.name.endsWith("-before-restore.tar.gz")).slice(KEEP_BEFORE_RESTORE),
  ];
  for (const b of old) if (b.name !== except) fs.rmSync(path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, b.name), { force: true });
}

/** Tells open pages to refresh; Settings > Backups then shows the new list. */
const announce = () => publish({ scope: "workspace", actorId: 0, actorName: "Backups" });

export function startBackup(kind: "auto" | "manual") {
  const started = startJob("backup", (step) => writeBackup(kind, step));
  if (!started) return null;
  const finished = started.finished.then((job) => {
    setSetting("backup.last", { at: new Date().toISOString(), ok: job.state === "done", kind, name: job.name, error: job.error });
    if (job.state === "done") {
      if (kind === "auto") setSetting("backup.lastAuto", localNow().date);
      pruneBackups();
    }
    announce();
    return job;
  });
  finished.catch((e) => console.error("[backup] couldn't record the result", e));
  return { job: started.job, finished };
}

export function deleteBackup(name: string) {
  const file = backupPath(name);
  if (file) fs.rmSync(file, { force: true });
  announce();
}

/* --------------------------------- restoring ------------------------------ */

/** Refuses archives with anything but plain files in the places a backup has them. */
async function checkArchive(file: string) {
  const names = (await run(["-tzf", file])).split("\n").filter(Boolean);
  const types = (await run(["-tvzf", file])).split("\n").filter(Boolean);
  const ok =
    names.includes("taskmanager.db") &&
    names.includes(MANIFEST) &&
    names.every((n) => /^(backup\.json|taskmanager\.db|(uploads|avatars)\/([^/\\]+)?)$/.test(n) && !/(^|\/)\.\.?(\/|$)/.test(n)) &&
    types.every((t) => t[0] === "-" || t[0] === "d");
  if (!ok) throw new Error("This file isn't a Taskmanager backup.");
}

function checkRestoredDb(file: string) {
  const db = new Database(file, { fileMustExist: true });
  try {
    if (db.pragma("quick_check", { simple: true }) !== "ok") throw new Error("The database in this backup is damaged.");
    const journal = JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle", "meta", "_journal.json"), "utf8")) as { entries: { when: number }[] };
    const known = new Set(journal.entries.map((e) => e.when));
    const applied = (db.prepare("select created_at n from __drizzle_migrations").all() as { n: number }[]).map((r) => Number(r.n));
    if (!applied.every((n) => known.has(n))) throw new Error("This backup comes from a different version of the app. Update the app first, then restore it.");
    if (!db.prepare("select 1 from users where role = 'admin' and active = 1 limit 1").get()) throw new Error("This backup has no active admin, so nobody could manage the app after restoring it.");
  } finally {
    db.close();
  }
}

export function startRestore(name: string) {
  const file = backupPath(name);
  if (!file) return null;
  return startJob("restore", async (step) => {
    const dir = path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, RESTORE_PREFIX + crypto.randomUUID());
    const next = path.join(dir, "new");
    await fsp.mkdir(next, { recursive: true });
    try {
      step(0, 0.02);
      await checkArchive(file);

      // A safety copy of today's data, so a restore can itself be undone.
      step(1, 0.15);
      await writeBackup("before-restore", (_, p) => step(1, 0.15 + p * 0.4));

      step(2, 0.55);
      if (freeBytes() < fs.statSync(/*turbopackIgnore: true*/ file).size * 2) throw new Error("Not enough free disk space to unpack this backup.");
      await run(["-xzf", file, "-C", next, "--no-same-owner"]);
      checkRestoredDb(path.join(next, "taskmanager.db"));
      fs.mkdirSync(path.join(next, "uploads"), { recursive: true });
      fs.mkdirSync(path.join(next, "avatars"), { recursive: true });

      step(3, 0.92);
      // Give the progress ring a moment to show this step; the swap itself blocks for an instant.
      await new Promise((r) => setTimeout(r, 400));
      const keep = carryOver();
      replaceDb({
        swap: () => swapIn(dir),
        settle: () => {
          keep();
          finishSwap(dir);
        },
        undo: () => undoSwap(dir),
      });
      pruneBackups(name);
      return name;
    } finally {
      // Never delete a working folder that still holds the live data.
      if (!fs.existsSync(path.join(dir, "old"))) await fsp.rm(dir, { recursive: true, force: true });
      announce();
    }
  });
}

/**
 * Some things belong to now, not to the day of the backup: who is signed in (so nobody signed out
 * since then is let back in), the backup schedule, and which daily digest already went out.
 */
function carryOver() {
  const users = new Map(getDb().select({ id: schema.users.id, email: schema.users.email }).from(schema.users).all().map((u) => [u.id, u.email]));
  const sessions = getDb().select().from(schema.sessions).all();
  const schedule = getSetting("backup.schedule");
  const lastAuto = getSetting("backup.lastAuto");
  const last = getSetting("backup.last");
  const lastDigest = getSetting("email.lastDigest");
  return () => {
    const db = getDb();
    const ids = new Map(db.select({ id: schema.users.id, email: schema.users.email }).from(schema.users).all().map((u) => [u.email, u.id]));
    db.transaction((tx) => {
      tx.delete(schema.sessions).run();
      for (const s of sessions) {
        const userId = ids.get(users.get(s.userId) ?? "");
        if (userId) tx.insert(schema.sessions).values({ ...s, userId }).run();
      }
    });
    setSetting("backup.schedule", schedule);
    setSetting("backup.lastAuto", lastAuto);
    setSetting("backup.last", last);
    setSetting("email.lastDigest", lastDigest);
  };
}

/* --------------------------------- schedule ------------------------------- */

const runsOn = (date: string) => getSetting("backup.schedule").days.includes(new Date(`${date}T00:00:00Z`).getUTCDay());

/** The latest day a backup was due, today included once its hour has come. */
function lastDue(): string | null {
  const { enabled, days, hour } = getSetting("backup.schedule");
  if (!enabled || days.length === 0) return null;
  const now = localNow();
  let d = now.hour >= hour ? now.date : addDays(now.date, -1);
  while (!runsOn(d)) d = addDays(d, -1);
  return d;
}

/** A missed backup (the machine was off or asleep) runs as soon as the app is back. */
function isDue() {
  const due = lastDue();
  const last = getSetting("backup.lastAuto");
  return due !== null && (last === null || last < due);
}

export function nextRun(): Date | null {
  const { enabled, days, hour } = getSetting("backup.schedule");
  if (!enabled || days.length === 0) return null;
  if (isDue()) return new Date(Math.max(Date.now(), (g.__tmBackupFailedAt ?? 0) + RETRY_MS));
  const now = localNow();
  let d = now.hour >= hour ? addDays(now.date, 1) : now.date;
  while (!runsOn(d)) d = addDays(d, 1);
  return zonedTime(d, hour);
}

/** The moment a local date and hour happens in the workspace time zone. */
function zonedTime(date: string, hour: number) {
  const want = Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00Z`);
  const offset = (at: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: timeZone(), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
        .formatToParts(at)
        .map((x) => [x.type, x.value]),
    );
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - Math.floor(at / 1000) * 1000;
  };
  // Twice, because the offset can differ on either side of a clock change.
  const guess = want - offset(want);
  return new Date(want - offset(guess));
}

const RETRY_MS = 60 * 60 * 1000;

export function startBackupScheduler() {
  if (g.__tmBackupTimer) return;
  clearLeftovers();
  const tick = async () => {
    try {
      if (!getSetting("app.setupCompletedAt") || !isDue()) return;
      if (g.__tmBackupFailedAt && Date.now() - g.__tmBackupFailedAt < RETRY_MS) return;
      const job = await startBackup("auto")?.finished;
      if (!job) return;
      g.__tmBackupFailedAt = job.state === "failed" ? Date.now() : undefined;
      if (job.state === "done") console.log(`[backup] saved ${job.name}`);
    } catch (e) {
      console.error("[backup] scheduler failed", e);
    }
  };
  g.__tmBackupTimer = setInterval(tick, 60 * 1000);
  setTimeout(tick, 20 * 1000);
}

/** Working folders from a backup or restore that was cut off. */
function clearLeftovers() {
  try {
    getDb(); // undoes an interrupted restore first
    if (!fs.existsSync(BACKUPS_DIR)) return;
    for (const name of fs.readdirSync(BACKUPS_DIR)) {
      if (!name.startsWith(WORK_PREFIX) && !name.startsWith(RESTORE_PREFIX)) continue;
      const dir = path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, name);
      if (!fs.existsSync(path.join(dir, "old"))) fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch (e) {
    console.error("[backup] couldn't clear old working folders", e);
  }
}
