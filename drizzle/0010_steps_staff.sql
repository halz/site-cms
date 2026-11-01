CREATE TABLE `staff` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`role` text,
	`color` text,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `menus` ADD `steps` text;--> statement-breakpoint
ALTER TABLE `reservation_menus` ADD `steps` text;--> statement-breakpoint
ALTER TABLE `reservations` ADD `staff_id` integer REFERENCES staff(id);