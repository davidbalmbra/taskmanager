"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/settings";
import { MAX_EMAILS_PER_SECOND, PROVIDERS, parsePrefs, type EmailEvents, type NotifyPrefs } from "@/lib/email/config-types";
import { sendTemplate } from "@/lib/email/send";
import { retryEmail } from "@/lib/email/retry";
import { digestFor, localNow } from "@/lib/email/notify";

type Result = { ok?: boolean; error?: string; message?: string };

const configSchema = z.object({
  provider: z.enum(PROVIDERS),
  fromEmail: z.union([z.literal(""), z.email("Enter a valid From address").trim()]),
  fromName: z.string().trim().max(80),
  smtp: z.object({
    host: z.string().trim().max(200),
    port: z.coerce.number().int().min(1).max(65535),
    secure: z.boolean(),
    user: z.string().trim().max(200),
    pass: z.string().max(500),
  }),
  apiKey: z.string().trim().max(500),
  maxPerSecond: z
    .number("Enter how many emails to send per second.")
    .int("Emails per second must be a whole number.")
    .min(1, "Emails per second must be at least 1.")
    .max(MAX_EMAILS_PER_SECOND, `Emails per second can be at most ${MAX_EMAILS_PER_SECOND}.`),
  appUrl: z.union([z.literal(""), z.url("Enter the full address, like https://tasks.example.com")]),
  timezone: z.string().max(64),
});

export async function saveEmailSettingsAction(input: z.input<typeof configSchema>): Promise<Result> {
  await requireAdmin();
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.provider !== "none" && !d.fromEmail) return { error: "Add the address emails are sent from." };
  if (d.provider === "smtp" && !d.smtp.host) return { error: "Add your SMTP server's host name." };
  if (d.timezone && !Intl.supportedValuesOf("timeZone").includes(d.timezone) && d.timezone !== "UTC") return { error: "Unknown time zone." };
  const prev = getSetting("email.config");
  const changedProvider = prev.provider !== d.provider;
  // Secrets are never sent to the browser, so a blank field means "keep what's saved".
  const apiKey = d.apiKey || (changedProvider ? "" : prev.apiKey);
  if ((d.provider === "resend" || d.provider === "postmark") && !apiKey) return { error: "Add your API key." };
  setSetting("email.config", {
    provider: d.provider,
    fromEmail: d.fromEmail,
    fromName: d.fromName,
    smtp: { ...d.smtp, pass: d.smtp.pass || prev.smtp.pass },
    apiKey,
  });
  setSetting("email.maxPerSecond", d.maxPerSecond);
  setSetting("app.url", d.appUrl.replace(/\/+$/, ""));
  setSetting("app.timezone", d.timezone);
  revalidatePath("/settings", "layout");
  return { ok: true, message: "Email settings saved." };
}

export async function setEmailEventAction(kind: keyof EmailEvents, on: boolean): Promise<Result> {
  await requireAdmin();
  const events = getSetting("email.events");
  if (!(kind in events)) return { error: "Unknown notification." };
  setSetting("email.events", { ...events, [kind]: on });
  revalidatePath("/settings", "layout");
  return { ok: true };
}

const scheduleSchema = z.object({
  hour: z.number().int().min(0).max(23),
  days: z.array(z.number().int().min(0).max(6)).max(7),
});

/** When the daily digest goes out: which weekdays, and at what hour. */
export async function setDigestScheduleAction(input: z.input<typeof scheduleSchema>): Promise<Result> {
  await requireAdmin();
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { error: "That schedule isn't valid." };
  setSetting("email.digestHour", parsed.data.hour);
  setSetting("email.digestDays", [...new Set(parsed.data.days)].sort());
  revalidatePath("/settings", "layout");
  return { ok: true };
}

export async function sendTestEmailAction(): Promise<Result> {
  const me = await requireAdmin();
  const r = await sendTemplate(me.email, "test", { recipientName: me.name });
  revalidatePath("/settings", "layout");
  return r.ok ? { ok: true, message: `Test email sent to ${me.email}.` } : { error: r.error };
}

/** Sends a failed email from the log again. */
export async function retryEmailAction(id: number): Promise<Result> {
  const me = await requireAdmin();
  const r = await retryEmail(z.number().int().parse(id), me);
  revalidatePath("/settings", "layout");
  return r.ok ? { ok: true } : { error: r.error };
}

export async function sendMyDigestAction(): Promise<Result> {
  const me = await requireAdmin();
  const d = digestFor(me, localNow().date);
  if (!d) return { error: "You have no open tasks, so there's no digest to send." };
  const r = await sendTemplate(me.email, "digest", d);
  revalidatePath("/settings", "layout");
  return r.ok ? { ok: true, message: `Digest sent to ${me.email}.` } : { error: r.error };
}

export async function setMyNotifyPrefAction(kind: keyof NotifyPrefs, on: boolean): Promise<Result> {
  const me = await requireUser();
  const db = getDb();
  const row = db.select({ p: schema.users.notifyPrefs }).from(schema.users).where(eq(schema.users.id, me.id)).get();
  const prefs = parsePrefs(row?.p);
  if (!(kind in prefs)) return { error: "Unknown notification." };
  db.update(schema.users).set({ notifyPrefs: JSON.stringify({ ...prefs, [kind]: on }) }).where(eq(schema.users.id, me.id)).run();
  return { ok: true };
}
