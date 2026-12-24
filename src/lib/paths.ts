import path from "node:path";
import fs from "node:fs";

/**
 * Everything the app writes lives under one folder: the SQLite database and
 * uploaded files. In Docker this is the /data volume; locally it is ./data.
 */
export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const DB_PATH = path.join(DATA_DIR, "taskmanager.db");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export function ensureDataDirs() {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
export const AVATARS_DIR = path.join(DATA_DIR, "avatars");
/** Backups sit next to the live data, so they can be opened and copied on the host machine. */
export const BACKUPS_DIR = path.join(DATA_DIR, "backups");
