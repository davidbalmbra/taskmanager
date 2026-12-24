"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { deleteBackup, startBackup, startRestore } from "@/lib/backups";
import { KEEP_MAX, KEEP_MIN, type BackupJob } from "@/lib/backup-shared";
import { setSetting } from "@/lib/settings";

type Started = { job?: BackupJob; error?: string };
const BUSY = "A backup or restore is already running. Try again when it's done.";

const scheduleSchema = z.object({
  enabled: z.boolean(),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  hour: z.number().int().min(0).max(23),
  keep: z.number().int().min(KEEP_MIN).max(KEEP_MAX),
});

export async function setBackupScheduleAction(input: z.input<typeof scheduleSchema>): Promise<{ ok?: boolean; error?: string }> {
  await requireAdmin();
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { error: "That schedule isn't valid." };
  setSetting("backup.schedule", { ...parsed.data, days: [...new Set(parsed.data.days)].sort() });
  revalidatePath("/settings", "layout");
  return { ok: true };
}

/** Starts a backup and returns straight away; the page follows it through /api/backups/status. */
export async function backupNowAction(): Promise<Started> {
  await requireAdmin();
  const started = startBackup("manual");
  return started ? { job: { ...started.job } } : { error: BUSY };
}

export async function restoreBackupAction(name: string): Promise<Started> {
  await requireAdmin();
  const started = startRestore(z.string().parse(name));
  return started ? { job: { ...started.job } } : { error: BUSY };
}

export async function deleteBackupAction(name: string) {
  await requireAdmin();
  deleteBackup(z.string().parse(name));
  revalidatePath("/settings", "layout");
}

