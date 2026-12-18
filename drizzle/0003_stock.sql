ALTER TABLE `items` ADD `stock` real;--> statement-breakpoint
ALTER TABLE `items` ADD `per_check` real DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `low_days` integer DEFAULT 5 NOT NULL;