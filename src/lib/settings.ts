import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";

/** Known settings and their defaults. All are stored in the settings table. */
export interface Settings {
  "app.name": string;
  "app.secret": string;
  "app.setupCompletedAt": string | null;
  "appearance.defaultTheme": string;
  "appearance.allowUserThemes": boolean;
  /** Theme JSON installed by admins (validated against themeSchema on read). */
  "themes.installed": unknown[];
}

const DEFAULTS: Settings = {
  "app.name": "Taskmanager",
  "app.secret": "",
  "app.setupCompletedAt": null,
  "appearance.defaultTheme": "midnight-aurora",
  "appearance.allowUserThemes": true,
  "themes.installed": [],
};

export function getSetting<K extends keyof Settings>(key: K): Settings[K] {
  const row = getDb()
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, key))
    .get();
  if (!row) return DEFAULTS[key];
  try {
    return JSON.parse(row.value) as Settings[K];
  } catch {
    return DEFAULTS[key];
  }
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  const json = JSON.stringify(value);
  getDb()
    .insert(schema.settings)
    .values({ key, value: json })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: json } })
    .run();
}

export function isSetupComplete(): boolean {
  return Boolean(getSetting("app.setupCompletedAt"));
}
