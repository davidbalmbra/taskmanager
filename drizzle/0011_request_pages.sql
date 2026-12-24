ALTER TABLE `requesters` ADD `page_token` text;--> statement-breakpoint
ALTER TABLE `requesters` ADD `page_enabled` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `requesters` ADD `page_message` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `requesters` ADD `page_theme` text;--> statement-breakpoint
ALTER TABLE `requesters` ADD `page_project_id` text REFERENCES projects(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `requesters` ADD `page_viewed_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `requesters_page_token_unique` ON `requesters` (`page_token`);--> statement-breakpoint
UPDATE `requesters` SET `page_token` = lower(hex(randomblob(48))) WHERE `page_token` IS NULL;