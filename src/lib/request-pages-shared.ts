import type { Priority } from "./task-meta";

/** Shapes and limits for people's request pages, shared by the client and server. */

export const MAX_REQUEST_FILES = 5;
export const MAX_REQUEST_FILE_BYTES = 10 * 1024 * 1024;

export type RequestStep = { name: string; color: string };

export type RequestItem = {
  id: string;
  title: string;
  /** What they wrote themselves on this page. Never the team's own description. */
  details: string;
  files: { name: string; size: number }[];
  status: RequestStep;
  done: boolean;
  /** Still in the status new requests start in. */
  waiting: boolean;
  /** The road to done, and how far along it this request is. */
  steps: RequestStep[];
  step: number;
  priority: Priority;
  dueDate: string | null;
  createdAt: string;
  completedAt: string | null;
  history: { id: number; at: string; to: string; color: string; done: boolean }[];
};

export type RequestPageData = {
  name: string;
  email: string;
  emailsOn: boolean;
  /** Whether the app can send email at all; the switch is hidden when it can't. */
  emailReady: boolean;
  message: string;
  requests: RequestItem[];
  /** Middle time from asking to done, in days; null until something is done. */
  typicalDays: number | null;
  months: { month: string; asked: number; done: number }[];
};

/** Everything an admin needs to share and tailor one person's page. */
export type PersonPage = {
  token: string;
  enabled: boolean;
  message: string;
  theme: string | null;
  projectId: string | null;
  viewedAt: string | null;
};

export type RequestsConfig = { projectId: string | null; assigneeId: number | null; linkInEmails: boolean };
