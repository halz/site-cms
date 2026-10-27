CREATE TABLE `consents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reservation_id` integer NOT NULL,
	`customer_id` integer NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`signed_name` text NOT NULL,
	`signature` text NOT NULL,
	`signed_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consents_reservation_id_unique` ON `consents` (`reservation_id`);--> statement-breakpoint
CREATE INDEX `consents_customer_idx` ON `consents` (`customer_id`);