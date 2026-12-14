CREATE TABLE `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`list_id` text NOT NULL,
	`at` integer NOT NULL,
	`day` text NOT NULL,
	`text` text NOT NULL,
	`tag_id` text DEFAULT '' NOT NULL,
	`amount` real,
	`unit` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `entries_day_idx` ON `entries` (`day`);--> statement-breakpoint
CREATE INDEX `entries_list_idx` ON `entries` (`list_id`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT 'blue' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `lists` ADD `kind` text DEFAULT 'items' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `log_nudge_at` text DEFAULT '' NOT NULL;