CREATE TABLE `schedule_blocks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`start_min` integer NOT NULL,
	`end_min` integer NOT NULL,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `schedule_blocks_date_idx` ON `schedule_blocks` (`date`);--> statement-breakpoint
ALTER TABLE `customers` ADD `line_user_id` text;--> statement-breakpoint
ALTER TABLE `customers` ADD `line_name` text;--> statement-breakpoint
ALTER TABLE `customers` ADD `line_picture_url` text;--> statement-breakpoint
CREATE UNIQUE INDEX `customers_line_user_uq` ON `customers` (`line_user_id`);--> statement-breakpoint
ALTER TABLE `menus` ADD `process_start_min` integer;--> statement-breakpoint
ALTER TABLE `menus` ADD `process_min` integer;--> statement-breakpoint
ALTER TABLE `menus` ADD `bookable` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `menus` ADD `description` text;--> statement-breakpoint
ALTER TABLE `reservation_menus` ADD `process_start_min` integer;--> statement-breakpoint
ALTER TABLE `reservation_menus` ADD `process_min` integer;--> statement-breakpoint
ALTER TABLE `reservations` ADD `request` text;--> statement-breakpoint
ALTER TABLE `reservations` ADD `status_note` text;