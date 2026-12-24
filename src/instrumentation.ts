/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startDigestScheduler } = await import("./lib/email/notify");
    startDigestScheduler();
    const { startRecurringScheduler } = await import("./lib/recurring");
    startRecurringScheduler();
    const { startReminderScheduler } = await import("./lib/notifications");
    startReminderScheduler();
    const { startBackupScheduler } = await import("./lib/backups");
    startBackupScheduler();
  }
}
