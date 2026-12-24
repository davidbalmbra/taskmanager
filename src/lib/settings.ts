import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { EmailConfig, EmailEvents } from "./email/config-types";
import type { BackupLast, BackupSchedule } from "./backup-shared";

/** Known settings and their defaults. All are stored in the settings table. */
export interface Settings {
  "app.name": string;
  "app.secret": string;
  "app.setupCompletedAt": string | null;
  "appearance.defaultTheme": string;
  "appearance.allowUserThemes": boolean;
  /** Theme JSON installed by admins (validated against themeSchema on read). */
  "themes.installed": unknown[];
  /** Public address of the app, used for links in emails, e.g. https://tasks.example.com */
  "app.url": string;
  /** IANA time zone for due dates and the daily digest; "" means the server's zone. */
  "app.timezone": string;
  "email.config": EmailConfig;
  "email.events": EmailEvents;
  /** Request pages: where new requests go, who gets them, and whether update emails link to the page. */
  "requests.config": { projectId: string | null; assigneeId: number | null; linkInEmails: boolean };
  /** The most emails the app sends in one second; the rest wait their turn. */
  "email.maxPerSecond": number;
  /** Local hour (0-23) the daily digest goes out. */
  "email.digestHour": number;
  /** Weekdays the daily digest goes out, 0 = Sunday … 6 = Saturday. */
  "email.digestDays": number[];
  /** Local date (YYYY-MM-DD) the last digest was sent, so it goes once a day. */
  "email.lastDigest": string | null;
  /** Local date (YYYY-MM-DD) due reminders last went to the notification centre. */
  "notifications.lastReminders": string | null;
  /** When automatic backups run, and how many of them to keep. */
  "backup.schedule": BackupSchedule;
  /** Local date (YYYY-MM-DD) of the last automatic backup that worked. */
  "backup.lastAuto": string | null;
  /** How the latest backup went, automatic or not. */
  "backup.last": BackupLast | null;
}

const DEFAULTS: Settings = {
  "app.name": "Taskmanager",
  "app.secret": "",
  "app.setupCompletedAt": null,
  "appearance.defaultTheme": "midnight-aurora",
  "appearance.allowUserThemes": true,
  "themes.installed": [],
  "app.url": "",
  "app.timezone": "",
  "email.config": { provider: "none", fromEmail: "", fromName: "", smtp: { host: "", port: 587, secure: false, user: "", pass: "" }, apiKey: "" },
  "email.events": { assigned: true, status: true, comment: true, digest: true, requester: true },
  "requests.config": { projectId: null, assigneeId: null, linkInEmails: true },
  "email.maxPerSecond": 1,
  "email.digestHour": 8,
  "email.digestDays": [0, 1, 2, 3, 4, 5, 6],
  "email.lastDigest": null,
  "notifications.lastReminders": null,
  "backup.schedule": { enabled: true, days: [0, 1, 2, 3, 4, 5, 6], hour: 3, keep: 14 },
  "backup.lastAuto": null,
  "backup.last": null,
};

export function getSetting<K extends keyof Settings>(key: K): Settings[K] {
  const row = getDb()
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, key))
    .get();
  if (!row) return DEFAULTS[key];
  try {
    const v = JSON.parse(row.value);
    // Objects merge over their defaults so new fields get sensible values.
    const d = DEFAULTS[key];
    if (d && typeof d === "object" && !Array.isArray(d) && v && typeof v === "object") return { ...d, ...v } as Settings[K];
    return v as Settings[K];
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
