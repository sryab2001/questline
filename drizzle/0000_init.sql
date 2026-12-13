CREATE TABLE `checks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`item_id` text NOT NULL,
	`at` integer NOT NULL,
	`day` text NOT NULL,
	`amount` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `checks_item_day_idx` ON `checks` (`item_id`,`day`);--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`list_id` text NOT NULL,
	`name` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'count' NOT NULL,
	`target` integer DEFAULT 1 NOT NULL,
	`period` text DEFAULT 'day' NOT NULL,
	`days` text DEFAULT 'daily' NOT NULL,
	`reminders_json` text DEFAULT '{}' NOT NULL,
	`start_day` text NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `items_list_idx` ON `items` (`list_id`);--> statement-breakpoint
CREATE TABLE `journal` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`day` text NOT NULL,
	`mood` integer DEFAULT 0 NOT NULL,
	`energy` integer DEFAULT 0 NOT NULL,
	`text` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `journal_day_idx` ON `journal` (`day`);--> statement-breakpoint
CREATE TABLE `lists` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`player_name` text DEFAULT '' NOT NULL,
	`time_zone` text NOT NULL,
	`reset_hour` integer DEFAULT 0 NOT NULL,
	`server_url` text,
	`last_pull_at` integer,
	`ai_report` integer DEFAULT false NOT NULL,
	`ai_reads_writing` integer DEFAULT false NOT NULL
);
