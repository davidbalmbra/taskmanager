CREATE TABLE `recurrences` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`status_id` integer,
	`assignee_ids` text DEFAULT '[]' NOT NULL,
	`days` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`paused` integer DEFAULT false NOT NULL,
	`last_run_date` text,
	`created_by_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`status_id`) REFERENCES `statuses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `recurrences_project_idx` ON `recurrences` (`project_id`);--> statement-breakpoint
CREATE TABLE `task_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`status_id` integer,
	`assignee_ids` text DEFAULT '[]' NOT NULL,
	`due_in_days` integer,
	`created_by_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`status_id`) REFERENCES `statuses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `task_templates_project_idx` ON `task_templates` (`project_id`);--> statement-breakpoint
ALTER TABLE `tasks` ADD `recurrence_id` text REFERENCES recurrences(id) ON DELETE set null;--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_recurrence_day_idx` ON `tasks` (`recurrence_id`,`due_date`) WHERE "recurrence_id" is not null;