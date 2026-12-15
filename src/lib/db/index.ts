import "server-only";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";
import { DB_PATH, ensureDataDirs } from "../paths";

type DB = BetterSQLite3Database<typeof schema>;

const globalForDb = globalThis as unknown as { __tmDb?: DB };

const DEFAULT_STATUSES = [
  { name: "To do", color: "slate", position: 0, isDone: false, isDefault: true },
  { name: "In progress", color: "blue", position: 1, isDone: false, isDefault: false },
  { name: "In review", color: "amber", position: 2, isDone: false, isDefault: false },
  { name: "Done", color: "emerald", position: 3, isDone: true, isDefault: false },
];

function open(): DB {
  ensureDataDirs();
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

export { schema };
