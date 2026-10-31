CREATE TABLE `audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` integer,
	`details` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `checkins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` integer NOT NULL,
	`reservation_id` integer,
	`date` text NOT NULL,
	`method` text NOT NULL,
	`status` text NOT NULL,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`resolved_at` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `checkins_date_idx` ON `checkins` (`date`,`status`);--> statement-breakpoint
CREATE INDEX `checkins_customer_idx` ON `checkins` (`customer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `checkins_waiting_uq` ON `checkins` (`customer_id`,`date`) WHERE status = 'waiting';--> statement-breakpoint
ALTER TABLE `reservations` ADD `checked_in_at` text;--> statement-breakpoint
ALTER TABLE `reservations` ADD `checkin_method` text;