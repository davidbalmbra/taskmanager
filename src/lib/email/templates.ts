/**
 * Email templates. Plain functions that return subject, HTML and text, so they
 * can be previewed in Settings and sent by any provider.
 *
 * The HTML uses tables and inline styles because many mail clients ignore
 * <style> blocks and modern CSS.
 */
import { PRIORITY_META, type Priority } from "@/lib/task-meta";
import type { TemplateId } from "./config-types";

/** Colours for one email, taken from the recipient's theme so mail looks like the site. */
export type EmailColors = {
  scheme: "light" | "dark";
  page: string;
  card: string;
  heading: string;
  text: string;
  secondary: string;
  muted: string;
  faint: string;
  border: string;
  soft: string;
  onAccent: string;
  accentText: string;
  danger: string;
  warning: string;
};

export type Brand = { appName: string; appUrl: string; accent: string; accent2: string; c: EmailColors };

export type TaskRef = {
  title: string;
  url: string;
  projectName: string;
  priority: Priority;
  dueDate: string | null;
  statusName?: string | null;
  description?: string;
};

export type TemplateData = {
  assigned: { recipientName: string; actorName: string; task: TaskRef };
  status: { recipientName: string; actorName: string; task: TaskRef; from: string | null; to: string };
  comment: { recipientName: string; actorName: string; task: TaskRef; comment: string; files: number };
  /** To someone outside the app who asked for the task, so the only link is to their own request page. */
  requester: { recipientName: string; actorName: string; task: TaskRef; from: string | null; to: string; done: boolean; unsubscribeUrl: string; pageUrl?: string };
  digest: { recipientName: string; missed: TaskRef[]; overdue: TaskRef[]; today: TaskRef[]; soon: TaskRef[]; later: TaskRef[]; undated: TaskRef[] };
  invite: { inviterName: string; email: string; url: string; role: "admin" | "user"; projects: string[]; expiresDays: number };
  reset: { recipientName: string; actorName: string; url: string; expiresHours: number };
  test: { recipientName: string };
};

export type Rendered = { subject: string; html: string; text: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const first = (name: string) => name.split(" ")[0] || name;
const excerpt = (s: string, n = 280) => (s.length > n ? s.slice(0, n).trimEnd() + "…" : s);

function formatDue(due: string | null) {
  if (!due) return null;
  const [y, m, d] = due.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function button(b: Brand, href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px"><tr><td style="border-radius:10px;background:${b.accent};background-image:linear-gradient(135deg,${b.accent},${b.accent2})">
<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font-weight:600;font-size:14px;color:${b.c.onAccent};text-decoration:none;border-radius:10px">${esc(label)}</a></td></tr></table>`;
}

function pill(text: string, color: string) {
  return `<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;color:${color};background:${color}1f;border:1px solid ${color}40">${esc(text)}</span>`;
}

function taskCard(b: Brand, t: TaskRef) {
  const p = PRIORITY_META[t.priority];
  const due = formatDue(t.dueDate);
  const meta = [
    `<span style="color:${b.c.muted}">${esc(t.projectName)}</span>`,
    pill(p.label, p.color),
    t.statusName ? pill(t.statusName, b.c.secondary) : "",
    due ? `<span style="color:${b.c.secondary}">Due ${esc(due)}</span>` : "",
  ].filter(Boolean).join(" &nbsp; ");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;border:1px solid ${b.c.border};border-left:4px solid ${b.accent};border-radius:12px">
<tr><td style="padding:16px 18px">
${t.url ? `<a href="${esc(t.url)}" style="font-size:16px;font-weight:600;color:${b.c.heading};text-decoration:none">${esc(t.title)}</a>` : `<span style="font-size:16px;font-weight:600;color:${b.c.heading}">${esc(t.title)}</span>`}
<div style="margin-top:8px;font-size:13px;line-height:22px">${meta}</div>
${t.description ? `<div style="margin-top:10px;font-size:14px;line-height:21px;color:${b.c.secondary};white-space:pre-wrap">${esc(excerpt(t.description))}</div>` : ""}
</td></tr></table>`;
}

function layout(b: Brand, o: { preheader: string; heading: string; body: string; footer?: string }) {
  const settingsUrl = `${b.appUrl}/settings/account`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="${b.c.scheme}"><meta name="supported-color-schemes" content="${b.c.scheme}"><title>${esc(o.heading)}</title></head>
<body style="margin:0;padding:0;background:${b.c.page};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${b.c.heading}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${b.c.page}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="width:30px;height:30px;border-radius:9px;background:${b.accent};background-image:linear-gradient(135deg,${b.accent},${b.accent2});color:${b.c.onAccent};font-weight:700;font-size:15px;text-align:center">✓</td>
<td style="padding-left:10px;font-weight:600;font-size:15px;color:${b.c.heading}">${esc(b.appName)}</td>
</tr></table></td></tr>
<tr><td style="background:${b.c.card};border:1px solid ${b.c.border};border-radius:16px;overflow:hidden">
<div style="height:4px;background:${b.accent};background-image:linear-gradient(90deg,${b.accent},${b.accent2})"></div>
<div style="padding:28px 28px 30px">
<h1 style="margin:0 0 6px;font-size:20px;line-height:28px;font-weight:700;color:${b.c.heading}">${o.heading}</h1>
${o.body}
</div></td></tr>
<tr><td style="padding:18px 8px;font-size:12px;line-height:18px;color:${b.c.faint};text-align:center">
${o.footer ?? `You're getting this because of your notification settings. <a href="${esc(settingsUrl)}" style="color:${b.c.muted}">Change them</a>.`}
</td></tr>
</table></td></tr></table></body></html>`;
}

const para = (b: Brand) => (html: string) => `<p style="margin:12px 0 0;font-size:15px;line-height:23px;color:${b.c.text}">${html}</p>`;
const textTask = (t: TaskRef) =>
  `${t.title}\n${t.projectName} · ${PRIORITY_META[t.priority].label}${t.statusName ? ` · ${t.statusName}` : ""}${t.dueDate ? ` · Due ${formatDue(t.dueDate)}` : ""}${t.url ? `\n${t.url}` : ""}`;

export function renderTemplate<K extends TemplateId>(id: K, data: TemplateData[K], b: Brand): Rendered {
  const p = para(b);
  switch (id) {
    case "assigned": {
      const d = data as TemplateData["assigned"];
      return {
        subject: `${d.actorName} assigned you: ${d.task.title}`,
        html: layout(b, {
          preheader: `${d.task.projectName} · ${d.task.title}`,
          heading: "You've got a new task",
          body: p(`Hi ${esc(first(d.recipientName))}, <strong>${esc(d.actorName)}</strong> assigned you a task in <strong>${esc(d.task.projectName)}</strong>.`) + taskCard(b, d.task) + button(b, d.task.url, "Open task"),
        }),
        text: `Hi ${first(d.recipientName)},\n\n${d.actorName} assigned you a task in ${d.task.projectName}.\n\n${textTask(d.task)}\n`,
      };
    }
    case "status": {
      const d = data as TemplateData["status"];
      const move = d.from ? `${pill(d.from, b.c.muted)} &nbsp;→&nbsp; ${pill(d.to, b.accent)}` : pill(d.to, b.accent);
      return {
        subject: `${d.task.title} → ${d.to}`,
        html: layout(b, {
          preheader: `${d.actorName} moved it to ${d.to}`,
          heading: "A task moved on",
          body: p(`<strong>${esc(d.actorName)}</strong> changed the status of a task you're on.`) + `<div style="margin:16px 0 0">${move}</div>` + taskCard(b, { ...d.task, statusName: null }) + button(b, d.task.url, "Open task"),
        }),
        text: `${d.actorName} moved "${d.task.title}" from ${d.from ?? "no status"} to ${d.to}.\n\n${textTask(d.task)}\n`,
      };
    }
    case "requester": {
      const d = data as TemplateData["requester"];
      const move = d.from ? `${pill(d.from, b.c.muted)} &nbsp;→&nbsp; ${pill(d.to, b.accent)}` : pill(d.to, b.accent);
      const intro = d.done ? "The task you requested is done." : `The task you requested has moved to <strong>${esc(d.to)}</strong>.`;
      return {
        subject: d.done ? `Done: ${d.task.title}` : `${d.task.title} → ${d.to}`,
        html: layout(b, {
          preheader: d.done ? `${d.actorName} marked it ${d.to}` : `${d.actorName} moved it to ${d.to}`,
          heading: d.done ? "Your request is done ✓" : "An update on your request",
          body: p(`Hi ${esc(first(d.recipientName))}, ${intro.replace(/^T/, "t")}`) + p(`Updated by <strong>${esc(d.actorName)}</strong>.`) + `<div style="margin:16px 0 0">${move}</div>` + taskCard(b, { ...d.task, statusName: null }) + (d.pageUrl ? button(b, d.pageUrl, "See all your requests") : ""),
          footer: `You're getting this because you requested this task. <a href="${esc(d.unsubscribeUrl)}" style="color:${b.c.muted}">Unsubscribe</a>.`,
        }),
        text: `Hi ${first(d.recipientName)},\n\n${intro.replace(/<[^>]+>/g, "")} Updated by ${d.actorName}.\n${d.from ?? "No status"} → ${d.to}\n\n${textTask(d.task)}\n${d.pageUrl ? `\nAll your requests: ${d.pageUrl}\n` : ""}\nUnsubscribe: ${d.unsubscribeUrl}\n`,
      };
    }
    case "comment": {
      const d = data as TemplateData["comment"];
      const files = d.files ? `<div style="margin-top:8px;font-size:13px;color:${b.c.muted}">📎 ${d.files} file${d.files === 1 ? "" : "s"} attached</div>` : "";
      return {
        subject: `${d.actorName} commented on ${d.task.title}`,
        html: layout(b, {
          preheader: excerpt(d.comment || "New attachment", 120),
          heading: `New comment on <span style="color:${b.c.accentText}">${esc(d.task.title)}</span>`,
          body:
            p(`<strong>${esc(d.actorName)}</strong> wrote:`) +
            `<div style="margin:12px 0 0;padding:14px 16px;background:${b.c.soft};border-radius:4px 14px 14px 14px;font-size:15px;line-height:23px;color:${b.c.text};white-space:pre-wrap">${esc(excerpt(d.comment || "(attachment)", 1200))}${files}</div>` +
            button(b, d.task.url, "Reply"),
        }),
        text: `${d.actorName} commented on "${d.task.title}":\n\n${d.comment}\n\n${d.task.url}\n`,
      };
    }
    case "digest": {
      const d = data as TemplateData["digest"];
      const missed = d.missed ?? [];
      const groups = [
        ["Not done yesterday", b.c.danger, missed],
        ["Overdue", b.c.danger, d.overdue],
        ["Due today", b.c.warning, d.today],
        ["Next few days", b.c.secondary, d.soon],
        ["Later", b.c.secondary, d.later],
        ["No due date", b.c.muted, d.undated],
      ] as const;
      const total = groups.reduce((n, [, , list]) => n + list.length, 0);
      const open = `${total} open task${total === 1 ? "" : "s"}`;
      const group = (title: string, color: string, list: TaskRef[]) =>
        list.length === 0
          ? ""
          : `<h2 style="margin:24px 0 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${color}">${title} · ${list.length}</h2>` +
            list
              .map((t) => {
                const pm = PRIORITY_META[t.priority];
                const due = formatDue(t.dueDate);
                return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ${b.c.border}"><tr>
<td style="padding:10px 0;font-size:14px"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${pm.color};margin-right:8px"></span><a href="${esc(t.url)}" style="color:${b.c.heading};text-decoration:none;font-weight:500">${esc(t.title)}</a><div style="padding-left:16px;font-size:12px;color:${b.c.faint}">${esc(t.projectName)}</div></td>
<td align="right" style="padding:10px 0;font-size:12px;color:${b.c.muted};white-space:nowrap">${due ? esc(due) : ""}</td></tr></table>`;
              })
              .join("");
      return {
        subject: missed.length
          ? `${missed.length} not done yesterday, ${d.today.length} due today`
          : d.overdue.length ? `${d.overdue.length} overdue, ${d.today.length} due today` : d.today.length || d.soon.length ? `Your day: ${d.today.length} due today, ${d.soon.length} coming up` : `Your day: ${open}`,
        html: layout(b, {
          preheader: `You have ${open}`,
          heading: `Good morning, ${esc(first(d.recipientName))} ☀️`,
          body:
            p(`You have ${open}, with the most pressing first.`) +
            (missed.length
              ? `<div style="margin:20px 0 0;padding:4px 16px 12px;border:1px solid ${b.c.danger};border-left-width:4px;border-radius:12px">` +
                group(groups[0][0], groups[0][1], missed).replace("margin:24px 0 0", "margin:12px 0 4px") +
                `<p style="margin:10px 0 0;font-size:12px;color:${b.c.muted}">Repeating tasks that weren&rsquo;t finished on their day.</p></div>`
              : "") +
            groups.slice(1).map(([title, color, list]) => group(title, color, list)).join("") +
            button(b, `${b.appUrl}/dashboard`, "Open my tasks"),
        }),
        text:
          `Good morning ${first(d.recipientName)}.\n` +
          groups
            .filter(([, , l]) => l.length)
            .map(([h, , l]) => `\n${h}:\n` + l.map((t) => `- ${t.title} (${t.projectName})${t.dueDate ? ` due ${formatDue(t.dueDate)}` : ""}\n  ${t.url}`).join("\n"))
            .join("\n") +
          `\n\n${b.appUrl}/dashboard\n`,
      };
    }
    case "invite": {
      const d = data as TemplateData["invite"];
      const list = d.projects.length
        ? `<div style="margin:14px 0 0">${d.projects.map((n) => `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;font-size:13px;color:${b.c.text};background:${b.c.soft}">${esc(n)}</span>`).join("")}</div>`
        : "";
      return {
        subject: `${d.inviterName} invited you to ${b.appName}`,
        html: layout(b, {
          preheader: `Join ${b.appName} and pick your password`,
          heading: `You're invited 👋`,
          body:
            p(`<strong>${esc(d.inviterName)}</strong> invited you to join <strong>${esc(b.appName)}</strong>${d.role === "admin" ? " as an admin" : ""}. Choose your name and password to get started.`) +
            (d.projects.length ? p(`You'll be added to:`) + list : "") +
            button(b, d.url, "Accept invitation") +
            `<p style="margin:14px 0 0;font-size:13px;line-height:20px;color:${b.c.faint}">The link works once and expires in ${d.expiresDays} days. Your sign-in email will be ${esc(d.email)}.</p>`,
          footer: `You're getting this because an admin invited ${esc(d.email)} to ${esc(b.appName)}. If you weren't expecting it, you can ignore it.`,
        }),
        text: `${d.inviterName} invited you to join ${b.appName}.${d.projects.length ? `\nProjects: ${d.projects.join(", ")}` : ""}\n\nAccept and choose your password: ${d.url}\n\nThe link works once and expires in ${d.expiresDays} days.\n`,
      };
    }
    case "reset": {
      const d = data as TemplateData["reset"];
      return {
        subject: `Choose a new ${b.appName} password`,
        html: layout(b, {
          preheader: "Your password reset link",
          heading: "Choose a new password",
          body:
            p(`Hi ${esc(first(d.recipientName))}, ${esc(d.actorName)} sent you a link to set a new password for ${esc(b.appName)}.`) +
            button(b, d.url, "Set new password") +
            `<p style="margin:14px 0 0;font-size:13px;line-height:20px;color:${b.c.faint}">The link works once and expires in ${d.expiresHours} hours. Signing in with the new password signs you out everywhere else.</p>`,
          footer: `If you didn't expect this, you can ignore it. Your current password still works until the link is used.`,
        }),
        text: `Hi ${first(d.recipientName)},\n\n${d.actorName} sent you a link to set a new ${b.appName} password:\n${d.url}\n\nIt works once and expires in ${d.expiresHours} hours.\n`,
      };
    }
    case "test":
    default: {
      const d = data as TemplateData["test"];
      return {
        subject: `${b.appName} test email`,
        html: layout(b, {
          preheader: "Your email settings work",
          heading: "It works! 🎉",
          body: p(`Hi ${esc(first(d.recipientName))}, this test came from ${esc(b.appName)}. Your email settings are good to go.`) + button(b, `${b.appUrl}/settings/email`, "Back to settings"),
          footer: "Sent from the Email settings page.",
        }),
        text: `It works! This test came from ${b.appName}. Your email settings are good to go.\n`,
      };
    }
  }
}

/** Realistic data for previews in Settings. */
export function sampleData(appUrl: string, recipientName: string): TemplateData {
  const task = (title: string, priority: Priority, dueDate: string | null, projectName = "Website", statusName = "In progress"): TaskRef => ({
    title,
    url: `${appUrl}/projects/${crypto.randomUUID()}/${crypto.randomUUID()}`,
    projectName,
    priority,
    dueDate,
    statusName,
  });
  const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const main = { ...task("Redesign the homepage hero", "high", day(2)), description: "New hero image, punchier headline and a clearer call to action. Mockups are in the attachments." };
  return {
    assigned: { recipientName, actorName: "Alex Morgan", task: main },
    status: { recipientName, actorName: "Alex Morgan", task: main, from: "In progress", to: "In review" },
    requester: { recipientName: "Sam Taylor", actorName: "Alex Morgan", task: { ...main, url: "" }, from: "In review", to: "Done", done: true, unsubscribeUrl: `${appUrl}/unsubscribe/sample`, pageUrl: `${appUrl}/r/sample` },
    comment: { recipientName, actorName: "Alex Morgan", task: main, comment: "Looks great! Could we try the headline in the brand colour?\nAlso added a darker variant.", files: 1 },
    digest: {
      recipientName,
      missed: [task("Daily stand-up notes", "high", day(-1))],
      overdue: [task("Fix broken footer links", "urgent", day(-3))],
      today: [task("Send launch email", "high", day(0), "Marketing"), task("Review SEO report", "medium", day(0))],
      soon: [task("Set up analytics", "low", day(2)), task("Write About page copy", "medium", day(3))],
      later: [task("Plan the spring campaign", "medium", day(12), "Marketing")],
      undated: [task("Tidy up the image library", "low", null)],
    },
    invite: { inviterName: "Alex Morgan", email: "you@example.com", url: `${appUrl}/invite/sample`, role: "user", projects: ["Website", "Marketing"], expiresDays: 7 },
    reset: { recipientName, actorName: "Alex Morgan", url: `${appUrl}/reset/sample`, expiresHours: 24 },
    test: { recipientName },
  };
}
