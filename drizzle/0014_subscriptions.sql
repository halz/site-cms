CREATE TABLE `customer_subscriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` integer NOT NULL,
	`menu_id` integer NOT NULL,
	`start_date` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`suspended_on` text,
	`cancelled_on` text,
	`cancelled_by` text,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`menu_id`) REFERENCES `menus`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `customer_subscriptions_customer_idx` ON `customer_subscriptions` (`customer_id`);--> statement-breakpoint
ALTER TABLE `inventory_items` ADD `discount_exempt` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `menus` ADD `discount_exempt` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `menus` ADD `is_subscription` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `menus` ADD `subscribe_url` text;--> statement-breakpoint
ALTER TABLE `menus` ADD `cancel_url` text;--> statement-breakpoint
ALTER TABLE `sale_items` ADD `discount_exempt` integer DEFAULT false NOT NULL;