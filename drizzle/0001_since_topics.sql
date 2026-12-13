CREATE TABLE `topics` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`item_id` text NOT NULL,
	`section` text DEFAULT '' NOT NULL,
	`title` text NOT NULL,
	`link` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`done_at` integer,
	`reviewed_at` integer,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `topics_item_idx` ON `topics` (`item_id`);--> statement-breakpoint
ALTER TABLE `items` ADD `aim` text DEFAULT 'do' NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `color` text DEFAULT 'blue' NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `icon` text DEFAULT '' NOT NULL;