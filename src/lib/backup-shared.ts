/** Client-safe types and helpers for backups (no server imports). */

export type BackupKind = "auto" | "manual" | "before-restore";

export type BackupSchedule = {
  enabled: boolean;
  /** Weekdays, 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** Local hour (0-23). */
  hour: number;
  /** How many automatic backups to keep; older ones are deleted. */
  keep: number;
};

export type BackupLast = { at: string; ok: boolean; kind: BackupKind; name?: string; error?: string };

export type BackupContents = { users: number; projects: number; tasks: number; files: number };

export type BackupInfo = {
  name: string;
  size: number;
  createdAt: string;
  /** null when the file has no readable description, e.g. a damaged copy. */
  kind: BackupKind | null;
  contents: BackupContents | null;
};

export const PHASES = {
  backup: ["Copying the database", "Gathering files", "Packing it up", "Checking the backup"],
  restore: ["Checking the backup", "Saving what you have now", "Unpacking", "Swapping it in"],
} as const;

export type BackupJob = {
  id: string;
  type: "backup" | "restore";
  /** Index into PHASES[type]. */
  phase: number;
  /** 0 to 1 over the whole job. */
  progress: number;
  state: "running" | "done" | "failed";
  /** The backup being made or restored. */
  name?: string;
  error?: string;
};

export const KEEP_MIN = 1;
export const KEEP_MAX = 90;
