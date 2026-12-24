import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";
import { DB_PATH, ensureDataDirs } from "../paths";
import { undoUnfinishedRestores } from "./restore-files";

type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const globalForDb = globalThis as unknown as { __tmDb?: DB; __tmRestoring?: boolean };

const DEFAULT_STATUSES = [
  { name: "To do", color: "slate", position: 0, isDone: false, isDefault: true },
  { name: "In progress", color: "blue", position: 1, isDone: false, isDefault: false },
  { name: "In review", color: "amber", position: 2, isDone: false, isDefault: false },
  { name: "Done", color: "emerald", position: 3, isDone: true, isDefault: false },
];

/**
 * Databases from before projects and tasks were keyed on UUIDs can't be migrated
 * in place. Move such a file aside (kept as a backup) so the app starts fresh.
 */
function setAsidePreUuidDb() {
  if (!fs.existsSync(DB_PATH)) return;
  const probe = new Database(DB_PATH, { readonly: true });
  const idType = (probe.prepare("select type from pragma_table_info('projects') where name = 'id'").get() as { type?: string } | undefined)?.type;
  probe.close();
  if (!idType || idType.toLowerCase() !== "integer") return;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  for (const suffix of ["", "-wal", "-shm"]) {
    if (fs.existsSync(DB_PATH + suffix)) fs.renameSync(DB_PATH + suffix, `${DB_PATH}.pre-uuid-${stamp}.bak${suffix}`);
  }
  console.warn(`[db] Older database moved to ${DB_PATH}.pre-uuid-${stamp}.bak. Starting fresh: run the setup wizard again.`);
}

function open(): DB {
  // A restore that was cut off half way (power loss, killed container) is undone before anything opens.
  if (!globalForDb.__tmRestoring) undoUnfinishedRestores();
  ensureDataDirs();
  setAsidePreUuidDb();
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });

  // Apply any pending migrations on boot, so upgrading the container is just
  // pulling a new image.
  migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });

  const hasStatuses = db.select({ id: schema.statuses.id }).from(schema.statuses).limit(1).all();
  if (hasStatuses.length === 0) {
    db.insert(schema.statuses).values(DEFAULT_STATUSES).run();
  }
  return db;
}

export function getDb(): DB {
  if (!globalForDb.__tmDb) globalForDb.__tmDb = open();
  return globalForDb.__tmDb;
}

/**
 * Closes the database, runs `swap` to put other files in its place, and opens the result
 * (which also applies any missing migrations). Everything here is synchronous, so no request
 * can run in between. `settle` then finishes the job on the new database. If any of it fails,
 * `undo` puts the old files back.
 */
export function replaceDb({ swap, settle, undo }: { swap: () => void; settle: () => void; undo: () => void }) {
  const close = () => {
    globalForDb.__tmDb?.$client.close();
    globalForDb.__tmDb = undefined;
  };
  getDb();
  globalForDb.__tmRestoring = true;
  try {
    close();
    swap();
    getDb();
    settle();
  } catch (e) {
    close();
    undo();
    getDb();
    throw e;
  } finally {
    globalForDb.__tmRestoring = false;
  }
}

export { schema };
