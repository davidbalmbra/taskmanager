import "server-only";
import nodemailer from "nodemailer";
import { desc, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { workspaceTheme } from "@/lib/themes";
import type { EmailConfig, TemplateId } from "./config-types";
import { renderTemplate, type Brand, type TemplateData } from "./templates";

export function appUrl() {
  return getSetting("app.url").replace(/\/+$/, "");
}

/** Email colours follow the workspace theme's accent. */
export function brand(): Brand {
  const t = workspaceTheme();
  return { appName: getSetting("app.name"), appUrl: appUrl(), accent: t.colors.accent["500"], accent2: t.colors.accent2["500"] };
}

export function emailReady(cfg = getSetting("email.config")) {
  if (cfg.provider === "none" || !cfg.fromEmail) return false;
  if (cfg.provider === "smtp") return Boolean(cfg.smtp.host);
  return Boolean(cfg.apiKey);
}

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

/**
 * Renders a template and sends it. Never throws: failures are logged and returned,
 * so a broken provider never breaks the action that triggered the email.
 */
export async function sendTemplate<K extends TemplateId>(to: string, id: K, data: TemplateData[K], cfg = getSetting("email.config")): Promise<{ ok: boolean; error?: string }> {
  const msg = renderTemplate(id, data, brand());
  if (!emailReady(cfg)) {
    log({ to, subject: msg.subject, template: id, status: "skipped", error: "Email isn't set up" });
    return { ok: false, error: "Email isn't set up yet." };
  }
  try {
    await deliver(cfg, { to, ...msg });
    log({ to, subject: msg.subject, template: id, status: "sent" });
    return { ok: true };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    log({ to, subject: msg.subject, template: id, status: "failed", error: error.slice(0, 500) });
    console.error(`[email] ${id} to ${to} failed:`, error);
    return { ok: false, error };
  }
}
