import "server-only";
import nodemailer from "nodemailer";
import { desc, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { themeForUser, workspaceTheme } from "@/lib/themes";
import type { Theme } from "@/lib/themes/types";
import type { EmailConfig, TemplateId } from "./config-types";
import { emailSlot } from "./throttle";
import { renderTemplate, type Brand, type TemplateData } from "./templates";

export function appUrl() {
  return getSetting("app.url").replace(/\/+$/, "");
}

/** Mail clients want plain 6-digit hex (templates append alpha to some colours). */
function hex6(c: string) {
  const h = c.replace("#", "");
  if (h.length === 3) return "#" + [...h].map((x) => x + x).join("");
  return "#" + h.slice(0, 6);
}

/**
 * Email colours follow the recipient's theme, the same one they see on the site.
 * Pass no theme for the workspace default.
 */
export function brand(theme: Theme = workspaceTheme()): Brand {
  const { neutral: n, accent, accent2, onAccent, danger } = theme.colors;
  const dark = theme.mode === "dark";
  return {
    appName: getSetting("app.name"),
    appUrl: appUrl(),
    accent: hex6(accent["500"]),
    accent2: hex6(accent2["500"]),
    c: {
      scheme: theme.mode,
      // Dark themes sit a card on the darkest shade; light ones lift a white-ish card off a grey page.
      page: hex6(dark ? n["950"] : n["900"]),
      card: hex6(dark ? n["900"] : n["950"]),
      heading: hex6(n["50"]),
      text: hex6(n["200"]),
      secondary: hex6(n["300"]),
      muted: hex6(n["400"]),
      faint: hex6(n["500"]),
      border: hex6(n["800"]),
      soft: hex6(dark ? n["800"] : n["900"]),
      onAccent: hex6(onAccent),
      accentText: hex6(dark ? accent["300"] : accent["600"]),
      danger: hex6(danger ?? (dark ? "#f87171" : "#dc2626")),
      warning: dark ? "#fbbf24" : "#d97706",
    },
  };
}

/** The theme a recipient sees on the site, found by their email address. */
function themeForEmail(to: string) {
  const u = getDb()
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role })
    .from(schema.users)
    .where(eq(schema.users.email, to.toLowerCase()))
    .get();
  return themeForUser(u ?? null);
}

export function emailReady(cfg = getSetting("email.config")) {
  if (cfg.provider === "none" || !cfg.fromEmail) return false;
  if (cfg.provider === "smtp") return Boolean(cfg.smtp.host);
  return Boolean(cfg.apiKey);
}

/** Someone is usually waiting on these, so they go ahead of queued notifications. */
const URGENT: TemplateId[] = ["invite", "reset", "test"];

type Message = { to: string; subject: string; html: string; text: string };

async function deliver(cfg: EmailConfig, m: Message) {
  const from = cfg.fromName ? `"${cfg.fromName.replace(/"/g, "")}" <${cfg.fromEmail}>` : cfg.fromEmail;
  const timeout = AbortSignal.timeout(15000);
  if (cfg.provider === "smtp") {
    const t = nodemailer.createTransport({
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.secure,
      auth: cfg.smtp.user ? { user: cfg.smtp.user, pass: cfg.smtp.pass } : undefined,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
    });
    await t.sendMail({ from, to: m.to, subject: m.subject, html: m.html, text: m.text });
    return;
  }
  if (cfg.provider === "resend") {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
      signal: timeout,
    });
    if (!r.ok) throw new Error(`Resend: ${r.status} ${(await r.text()).slice(0, 300)}`);
    return;
  }
  if (cfg.provider === "postmark") {
    const r = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: { "X-Postmark-Server-Token": cfg.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ From: from, To: m.to, Subject: m.subject, HtmlBody: m.html, TextBody: m.text, MessageStream: "outbound" }),
      signal: timeout,
    });
    if (!r.ok) throw new Error(`Postmark: ${r.status} ${(await r.text()).slice(0, 300)}`);
    return;
  }
  throw new Error("Email is turned off.");
}

function log(entry: typeof schema.emailLog.$inferInsert) {
  const db = getDb();
  db.insert(schema.emailLog).values(entry).run();
  const cutoff = db.select({ id: schema.emailLog.id }).from(schema.emailLog).orderBy(desc(schema.emailLog.id)).limit(1).offset(200).get();
  if (cutoff) db.delete(schema.emailLog).where(lt(schema.emailLog.id, cutoff.id + 1)).run();
}

/** Records a send: a new log row, or the result of retrying an existing one. */
function record(entry: typeof schema.emailLog.$inferInsert, retryOf?: number) {
  if (retryOf === undefined) return log(entry);
  getDb().update(schema.emailLog).set({ ...entry, error: entry.error ?? null, html: entry.html ?? null, text: entry.text ?? null }).where(eq(schema.emailLog.id, retryOf)).run();
}

type SendResult = { ok: boolean; error?: string };

/**
 * Sends a rendered email, waiting its turn under the per-second limit. Never throws: failures
 * are logged and returned. Pass the log row's id as retryOf to update it instead of adding one.
 */
export async function sendRendered(to: string, id: TemplateId, msg: Omit<Message, "to">, cfg = getSetting("email.config"), retryOf?: number): Promise<SendResult> {
  const entry = { to, subject: msg.subject, template: id };
  if (!emailReady(cfg)) {
    if (retryOf === undefined) record({ ...entry, status: "skipped", error: "Email isn't set up" });
    return { ok: false, error: "Email isn't set up yet." };
  }
  try {
    await emailSlot(retryOf !== undefined || URGENT.includes(id));
    await deliver(cfg, { to, ...msg });
    record({ ...entry, status: "sent" }, retryOf);
    return { ok: true };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    // Invites and resets carry a one-time link, so their content is never stored; a retry makes a new link.
    const body = id === "invite" || id === "reset" ? {} : { html: msg.html, text: msg.text };
    record({ ...entry, ...body, status: "failed", error: error.slice(0, 500) }, retryOf);
    console.error(`[email] ${id} to ${to} failed:`, error);
    return { ok: false, error };
  }
}

/**
 * Renders a template and sends it. Never throws, so a broken provider never breaks
 * the action that triggered the email.
 */
export async function sendTemplate<K extends TemplateId>(to: string, id: K, data: TemplateData[K], cfg?: EmailConfig, retryOf?: number): Promise<SendResult> {
  return sendRendered(to, id, renderTemplate(id, data, brand(themeForEmail(to))), cfg, retryOf);
}
