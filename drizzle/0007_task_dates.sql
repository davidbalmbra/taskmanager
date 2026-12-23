ALTER TABLE `tasks` ADD `updated_at` integer;--> statement-breakpoint
-- Until now every change to a task overwrote created_at, so it holds the time of the last change.
UPDATE `tasks` SET `updated_at` = `created_at`;--> statement-breakpoint
-- Put the original date back: the earliest trace of the task, normally its "task.created" entry.
UPDATE `tasks` SET `created_at` = min(
	`created_at`,
	coalesce((SELECT min(a.`created_at`) FROM `activity` a WHERE a.`task_id` = `tasks`.`id`), `created_at`),
	coalesce((SELECT min(c.`created_at`) FROM `comments` c WHERE c.`task_id` = `tasks`.`id`), `created_at`)
);
