import "server-only";
import fs from "node:fs";
import path from "node:path";
import { BACKUPS_DIR, DATA_DIR } from "../paths";

/**
 * Swapping the live files for restored ones. The live files are first moved into an "old" folder
 * inside the restore's working folder. While that folder exists the restore isn't finished, and
 * undoing it means moving everything back.
 */
export const RESTORE_PREFIX = ".restore-";
/**
 * The database's journal files move before the database itself. So once the database is in "old",
 * any journal files among the live data belong to the restored one.
 */
const LIVE = ["taskmanager.db-wal", "taskmanager.db-shm", "taskmanager.db", "uploads", "avatars"];
const UNDO = ["taskmanager.db", "taskmanager.db-wal", "taskmanager.db-shm", "uploads", "avatars"];
const moved = (dir: string, name: string) => path.join(/*turbopackIgnore: true*/ dir, "old", name);

export function swapIn(dir: string) {
  fs.mkdirSync(path.join(/*turbopackIgnore: true*/ dir, "old"));
  for (const name of LIVE) {
    const live = path.join(/*turbopackIgnore: true*/ DATA_DIR, name);
    if (fs.existsSync(live)) fs.renameSync(live, moved(dir, name));
  }
  for (const name of LIVE) {
    const next = path.join(/*turbopackIgnore: true*/ dir, "new", name);
    if (fs.existsSync(next)) fs.renameSync(next, path.join(/*turbopackIgnore: true*/ DATA_DIR, name));
  }
}

export function undoSwap(dir: string) {
  const old = path.join(/*turbopackIgnore: true*/ dir, "old");
  if (!fs.existsSync(old)) return;
  if (fs.existsSync(moved(dir, "taskmanager.db"))) {
    for (const name of ["taskmanager.db-wal", "taskmanager.db-shm"]) fs.rmSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, name), { force: true });
  }
  // Database first, for the same reason. If this is interrupted too, it can simply run again.
  for (const name of UNDO) {
    if (!fs.existsSync(moved(dir, name))) continue;
    fs.rmSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, name), { recursive: true, force: true });
    fs.renameSync(moved(dir, name), path.join(/*turbopackIgnore: true*/ DATA_DIR, name));
  }
  fs.rmSync(old, { recursive: true, force: true });
}

/** The restored files work: keep them. Renaming "old" is the single step that makes it final. */
export function finishSwap(dir: string) {
  fs.renameSync(path.join(/*turbopackIgnore: true*/ dir, "old"), path.join(/*turbopackIgnore: true*/ dir, "replaced"));
}

export function undoUnfinishedRestores() {
  if (!fs.existsSync(BACKUPS_DIR)) return;
  for (const name of fs.readdirSync(BACKUPS_DIR)) {
    if (!name.startsWith(RESTORE_PREFIX)) continue;
    const dir = path.join(/*turbopackIgnore: true*/ BACKUPS_DIR, name);
    if (fs.existsSync(path.join(/*turbopackIgnore: true*/ dir, "old"))) {
      undoSwap(dir);
      console.warn("[backup] A restore was interrupted, so the data from before it was put back.");
    }
  }
}
