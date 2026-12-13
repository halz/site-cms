CREATE TABLE `publishing_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`account_id` text NOT NULL,
	`display_name` text NOT NULL,
	`expires_at` integer,
	`ciphertext` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `publishing_accounts_uq` ON `publishing_accounts` (`provider`,`account_id`);--> statement-breakpoint
CREATE TABLE `publishing_posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`account_id` text NOT NULL,
	`text` text NOT NULL,
	`image_url` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`scheduled_at` text,
	`claimed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`remote_id` text,
	`error` text
);
--> statement-breakpoint
CREATE INDEX `publishing_due_idx` ON `publishing_posts` (`status`,`scheduled_at`);--> statement-breakpoint
CREATE INDEX `publishing_target_idx` ON `publishing_posts` (`provider`,`account_id`,`status`);