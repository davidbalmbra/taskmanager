import { sql } from "drizzle-orm";
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
  index,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

/** Random UUID primary key for rows that show up in URLs and the API. */
const uuidPk = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

/** 96 random hex characters: too long to guess, since the link is the only key to a person's page. */
export function newPageToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(48)), (b) => b.toString(16).padStart(2, "0")).join("");
}

const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  /** Personal theme choice; null follows the workspace default. */
  theme: text("theme"),
  /** JSON of NotifyPrefs (src/lib/email/prefs.ts); null means all on. */
  notifyPrefs: text("notify_prefs"),
  /** JSON of per-user UI preferences, such as saved task filters (src/lib/prefs.ts). */
  prefs: text("prefs"),
  /** Profile photo file in /data/avatars (a random name, so it changes on each upload); null shows initials. */
  avatar: text("avatar"),
  createdAt: createdAt(),
  lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
});

export const sessions = sqliteTable(
  "sessions",
  {
    // SHA-256 of the cookie token, so a leaked database can't be replayed.
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/**
 * Access for Claude and other API clients. A row is either a personal API token
 * someone made in Settings, or an app connected through OAuth sign-in (which
 * also has a refresh token). Only SHA-256 hashes of tokens are stored.
 */
export const apiTokens = sqliteTable(
  "api_tokens",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["personal", "oauth"] }).notNull().default("personal"),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    /** First characters of a personal token, shown in the list so people can tell tokens apart. */
    prefix: text("prefix").notNull(),
    /** "read" can only look; "write" can also create and change tasks and comments. */
    scope: text("scope", { enum: ["read", "write"] }).notNull().default("write"),
    /** OAuth only: the registered client, and the refresh token that renews access. */
    clientId: text("client_id"),
    refreshHash: text("refresh_hash").unique(),
    refreshExpiresAt: integer("refresh_expires_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
    expiresAt: integer("expires_at", { mode: "timestamp" }),
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)],
);

/** Apps that registered themselves for OAuth sign-in (Dynamic Client Registration). */
export const oauthClients = sqliteTable("oauth_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** JSON array of allowed redirect URIs. */
  redirectUris: text("redirect_uris").notNull(),
  createdAt: createdAt(),
});

/** Short-lived authorization codes, swapped for tokens at the token endpoint. */
export const oauthCodes = sqliteTable("oauth_codes", {
  codeHash: text("code_hash").primaryKey(),
  clientId: text("client_id").notNull(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  codeChallenge: text("code_challenge").notNull(),
  scope: text("scope", { enum: ["read", "write"] }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

/** Every app setting lives here as JSON, so the container needs no env vars. */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const projects = sqliteTable("projects", {
  id: uuidPk(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  color: text("color").notNull().default("violet"),
  icon: text("icon").notNull().default("folder"),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  /** Set for a user's private "Personal tasks" list. Hidden from project lists, no members. */
  personalOwnerId: integer("personal_owner_id")
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  createdById: integer("created_by_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: createdAt(),
});

export const projectMembers = sqliteTable(
  "project_members",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Project admins can edit the project and manage its members. */
    role: text("role", { enum: ["admin", "member"] }).notNull().default("member"),
    addedAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("project_members_user_idx").on(t.userId),
  ],
);

/** Admin-editable task statuses. */
export const statuses = sqliteTable("statuses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  color: text("color").notNull().default("slate"),
  position: integer("position").notNull().default(0),
  isDone: integer("is_done", { mode: "boolean" }).notNull().default(false),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  /** Email a task's requester when it moves into this status (the bell in Settings > Statuses). */
  notifyRequester: integer("notify_requester", { mode: "boolean" }).notNull().default(false),
});

export const tasks = sqliteTable(
  "tasks",
  {
    id: uuidPk(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    statusId: integer("status_id").references(() => statuses.id, {
      onDelete: "set null",
    }),
    priority: text("priority", { enum: ["low", "medium", "high", "urgent"] })
      .notNull()
      .default("medium"),
    startDate: text("start_date"), // YYYY-MM-DD; when work begins, never after dueDate
    dueDate: text("due_date"), // YYYY-MM-DD
    createdById: integer("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    /** Last edit, status change or comment; null until the first one. */
    updatedAt: integer("updated_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    /** Set on tasks made by a repeating schedule. */
    recurrenceId: text("recurrence_id").references((): AnySQLiteColumn => recurrences.id, { onDelete: "set null" }),
    /** Who asked for this task (someone outside the app, usually). Emailed when the status changes. */
    requesterId: text("requester_id").references((): AnySQLiteColumn => requesters.id, { onDelete: "set null" }),
  },
  (t) => [
    index("tasks_project_idx").on(t.projectId),
    index("tasks_status_idx").on(t.statusId),
    // One task per schedule per day, even if two servers or ticks race.
    uniqueIndex("tasks_recurrence_day_idx").on(t.recurrenceId, t.dueDate).where(sql`${t.recurrenceId} is not null`),
  ],
);

/**
 * A repeating task: on each chosen weekday between the start and end dates, a
 * task is created from these fields, due that day.
 */
/** People who ask for tasks. Shared by the whole workspace; they don't sign in. */
export const requesters = sqliteTable(
  "requesters",
  {
    id: uuidPk(),
    name: text("name").notNull(),
    /** Stored lowercased. */
    email: text("email").notNull().unique(),
    /** Secret for the unsubscribe link in their emails. */
    unsubscribeToken: text("unsubscribe_token").notNull().unique().$defaultFn(() => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "")),
    unsubscribedAt: integer("unsubscribed_at", { mode: "timestamp" }),
    /** Secret in the address of their own request page, /r/{token}. */
    pageToken: text("page_token").unique().$defaultFn(newPageToken),
    pageEnabled: integer("page_enabled", { mode: "boolean" }).notNull().default(true),
    /** A note from the team at the top of their page. */
    pageMessage: text("page_message").notNull().default(""),
    /** Theme of their page; null follows the workspace default. */
    pageTheme: text("page_theme"),
    /** Where their new requests go; null uses the workspace choice. */
    pageProjectId: text("page_project_id").references((): AnySQLiteColumn => projects.id, { onDelete: "set null" }),
    pageViewedAt: integer("page_viewed_at", { mode: "timestamp" }),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
);

export const recurrences = sqliteTable(
  "recurrences",
  {
    id: uuidPk(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priority: text("priority", { enum: ["low", "medium", "high", "urgent"] }).notNull().default("medium"),
    statusId: integer("status_id").references(() => statuses.id, { onDelete: "set null" }),
    /** JSON array of user ids. */
    assigneeIds: text("assignee_ids").notNull().default("[]"),
    /** JSON array of weekdays, 0 = Sunday … 6 = Saturday. */
    days: text("days").notNull(),
    startDate: text("start_date").notNull(), // YYYY-MM-DD
    endDate: text("end_date"), // YYYY-MM-DD, inclusive; null = no end
    paused: integer("paused", { mode: "boolean" }).notNull().default(false),
    /** Don't make a new copy while the last one is still open. */
    waitForDone: integer("wait_for_done", { mode: "boolean" }).notNull().default(false),
    /** The last day a task was made, so each day runs once. */
    lastRunDate: text("last_run_date"),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("recurrences_project_idx").on(t.projectId)],
);

/** Saved starting points for new tasks, per project. */
export const taskTemplates = sqliteTable(
  "task_templates",
  {
    id: uuidPk(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priority: text("priority", { enum: ["low", "medium", "high", "urgent"] }).notNull().default("medium"),
    statusId: integer("status_id").references(() => statuses.id, { onDelete: "set null" }),
    assigneeIds: text("assignee_ids").notNull().default("[]"),
    /** Due this many days after the task is made; null = no due date. */
    dueInDays: integer("due_in_days"),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("task_templates_project_idx").on(t.projectId)],
);

/** The tick-list inside a task. */
export const subtasks = sqliteTable(
  "subtasks",
  {
    id: uuidPk(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    position: integer("position").notNull().default(0),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    completedById: integer("completed_by_id").references(() => users.id, { onDelete: "set null" }),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("subtasks_task_idx").on(t.taskId)],
);

export const taskAssignees = sqliteTable(
  "task_assignees",
  {
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.taskId, t.userId] }),
    index("task_assignees_user_idx").on(t.userId),
  ],
);

export const comments = sqliteTable(
  "comments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp" }),
  },
  (t) => [index("comments_task_idx").on(t.taskId)],
);

export const attachments = sqliteTable(
  "attachments",
  {
    id: uuidPk(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    commentId: integer("comment_id").references(() => comments.id, {
      onDelete: "set null",
    }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    fileName: text("file_name").notNull(),
    storedName: text("stored_name").notNull(),
    mimeType: text("mime_type").notNull(),
    size: integer("size").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("attachments_task_idx").on(t.taskId)],
);

export const activity = sqliteTable(
  "activity",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    taskId: text("task_id").references(() => tasks.id, {
      onDelete: "cascade",
    }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull(),
    data: text("data").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_task_idx").on(t.taskId),
    index("activity_project_idx").on(t.projectId),
  ],
);

/** The notification centre: things that involve one person, newest id first. */
export const notifications = sqliteTable(
  "notifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Who did it; null for reminders. */
    actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    /** A NotificationType (src/lib/notifications-shared.ts). */
    type: text("type").notNull(),
    data: text("data").notNull().default("{}"),
    readAt: integer("read_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt), index("notifications_task_idx").on(t.taskId), index("notifications_project_idx").on(t.projectId)],
);

export type User = typeof users.$inferSelect;
export type ApiToken = typeof apiTokens.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Status = typeof statuses.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Recurrence = typeof recurrences.$inferSelect;
export type TaskTemplate = typeof taskTemplates.$inferSelect;

/** Recent outgoing emails, for the Email settings log. Trimmed to the newest 200. */
export const emailLog = sqliteTable("email_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  template: text("template").notNull(),
  status: text("status", { enum: ["sent", "failed", "skipped"] }).notNull(),
  error: text("error"),
  /** The rendered email, kept only while it's failed so an admin can retry it. Never set for invites and resets: they hold a secret link. */
  html: text("html"),
  text: text("text"),
  createdAt: createdAt(),
});

/**
 * One-time links: invites for new people and password resets for existing ones.
 * Only a SHA-256 of the token is stored, like sessions.
 */
export const invites = sqliteTable(
  "invites",
  {
    id: uuidPk(),
    tokenHash: text("token_hash").notNull().unique(),
    kind: text("kind", { enum: ["invite", "reset"] }).notNull().default("invite"),
    email: text("email").notNull(),
    role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
    /** JSON array of project ids the new user joins. */
    projectIds: text("project_ids").notNull().default("[]"),
    /** For resets: whose password this changes. */
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    invitedById: integer("invited_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp" }),
  },
  (t) => [index("invites_email_idx").on(t.email)],
);

/** Full-screen dashboards for a TV. Anyone with the long link can watch one without signing in. */
export const wallboards = sqliteTable("wallboards", {
  id: uuidPk(),
  name: text("name").notNull(),
  /** The secret in the public link. Kept readable so admins can copy the link again later. */
  token: text("token").notNull().unique(),
  /** Off closes the public link without deleting the board. */
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  /** JSON of WallConfig (src/lib/wallboards-shared.ts). */
  config: text("config").notNull(),
  createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp" }),
});
export type Wallboard = typeof wallboards.$inferSelect;
