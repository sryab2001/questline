CREATE TABLE `cards` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`kind` text NOT NULL,
	`quest_id` text DEFAULT '' NOT NULL,
	`group_name` text DEFAULT '' NOT NULL,
	`prompt` text NOT NULL,
	`criteria_json` text DEFAULT '[]' NOT NULL,
	`explanation` text DEFAULT '' NOT NULL,
	`example` text DEFAULT '' NOT NULL,
	`gap` text DEFAULT '' NOT NULL,
	`interval` integer DEFAULT 0 NOT NULL,
	`ease` real DEFAULT 2.5 NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`due` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cards_due_idx` ON `cards` (`due`);