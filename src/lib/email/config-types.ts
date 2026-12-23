/** Shared (client + server) email setting shapes. */
export const PROVIDERS = ["none", "smtp", "resend", "postmark"] as const;
export type Provider = (typeof PROVIDERS)[number];

/** Highest value allowed for the "Maximum emails per second" setting. */
export const MAX_EMAILS_PER_SECOND = 100;

export type EmailConfig = {
  provider: Provider;
  fromEmail: string;
  fromName: string;
  smtp: { host: string; port: number; secure: boolean; user: string; pass: string };
  /** Resend or Postmark server token. */
  apiKey: string;
};

/** Which notifications the workspace sends at all. Users can opt out of each too. */
export type EmailEvents = { assigned: boolean; status: boolean; comment: boolean; digest: boolean; requester: boolean };

/** Per-user choices, stored as JSON on users.notify_prefs. */
export type NotifyPrefs = { assigned: boolean; status: boolean; comment: boolean; digest: boolean };
export const DEFAULT_PREFS: NotifyPrefs = { assigned: true, status: true, comment: true, digest: true };

export function parsePrefs(json: string | null | undefined): NotifyPrefs {
  if (!json) return DEFAULT_PREFS;
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(json) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const TEMPLATE_INFO = {
  assigned: { label: "Task assigned", text: "When someone assigns you a task." },
  status: { label: "Status changed", text: "When a task you're on moves to another status." },
  comment: { label: "New comment", text: "When someone comments on a task you're on." },
  requester: { label: "Requester updates", text: "Emails the person who requested a task when it moves to a status with the bell on (Settings › Statuses). They can unsubscribe from the email." },
  digest: { label: "Daily digest", text: "A morning summary of all your open tasks: repeating tasks not done yesterday first, then overdue and soonest." },
} as const;

/** Account emails. These always go out when email is set up. */
export const SYSTEM_TEMPLATES = {
  invite: { label: "Invitation", text: "Sent when an admin invites someone. They pick their own name and password." },
  reset: { label: "Password reset", text: "Sent when an admin sends someone a link to choose a new password." },
} as const;

export type TemplateId = keyof typeof TEMPLATE_INFO | keyof typeof SYSTEM_TEMPLATES | "test";
