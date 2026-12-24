import { z } from "zod";

/** Kinds of in-app notification people can turn on and off for themselves. */
export const NOTIFICATION_KINDS = {
  assigned: { label: "Assignments", text: "When someone assigns you a task or takes you off one." },
  request: { label: "New requests", text: "When someone sends a request from their own page to one of your projects." },
  comment: { label: "Comments and files", text: "New comments and files on tasks you're on." },
  status: { label: "Status changes", text: "When a task you're on moves to another status." },
  change: { label: "Other changes", text: "New due dates, priorities and subtasks, finished tick-lists, and deleted tasks." },
  reminder: { label: "Due reminders", text: "A nudge the morning a task is due, and the day after if it's still open." },
  project: { label: "Projects", text: "When you're added to a project or your role changes." },
} as const;

export type NotificationKind = keyof typeof NOTIFICATION_KINDS;
export type NotificationPrefs = Record<NotificationKind, boolean>;

export const notificationPrefsSchema = z.object({
  assigned: z.boolean().default(true),
  request: z.boolean().default(true),
  comment: z.boolean().default(true),
  status: z.boolean().default(true),
  change: z.boolean().default(true),
  reminder: z.boolean().default(true),
  project: z.boolean().default(true),
});

/** What happened. Each type belongs to one kind above. */
export const TYPE_KIND = {
  assigned: "assigned",
  unassigned: "assigned",
  requested: "request",
  comment: "comment",
  attached: "comment",
  status: "status",
  due: "change",
  priority: "change",
  "subtasks.added": "change",
  "subtasks.done": "change",
  deleted: "change",
  "due.today": "reminder",
  "due.overdue": "reminder",
  "project.added": "project",
  "project.role": "project",
} as const satisfies Record<string, NotificationKind>;

export type NotificationType = keyof typeof TYPE_KIND;

export type NotificationData = {
  /** The task's title when this happened (used once the task is gone). */
  title?: string;
  from?: string | null;
  to?: string | null;
  done?: boolean;
  /** Start of a comment. */
  excerpt?: string;
  files?: number;
  /** New subtasks. */
  titles?: string[];
  dueDate?: string;
  role?: "admin" | "member";
  /** Who sent a request: they have no account, so no actor. */
  by?: string;
};

export type NotificationItem = {
  id: number;
  type: NotificationType;
  data: NotificationData;
  read: boolean;
  at: string;
  actorId: number | null;
  actorName: string | null;
  taskTitle: string | null;
  projectName: string | null;
  projectColor: string;
  /** Where clicking it goes; null when there's nothing left to open. */
  href: string | null;
};

export type NotificationPage = { items: NotificationItem[]; unread: number; more: boolean };
