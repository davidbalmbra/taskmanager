CREATE TABLE `requesters` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`unsubscribe_token` text NOT NULL,
	`unsubscribed_at` integer,
	`created_by_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `requesters_email_unique` ON `requesters` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `requesters_unsubscribe_token_unique` ON `requesters` (`unsubscribe_token`);--> statement-breakpoint
ALTER TABLE `statuses` ADD `notify_requester` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `requester_id` text REFERENCES requesters(id) ON DELETE SET NULL;