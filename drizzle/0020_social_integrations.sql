CREATE TABLE `google_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`stars` integer NOT NULL,
	`comment` text,
	`reviewer_name` text,
	`create_time` text NOT NULL,
	`update_time` text NOT NULL,
	`reply_comment` text,
	`reply_update_time` text,
	`seen_at` text,
	`fetched_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `google_reviews_update_idx` ON `google_reviews` (`update_time`);--> statement-breakpoint
CREATE TABLE `instagram_media` (
	`id` text PRIMARY KEY NOT NULL,
	`media_type` text NOT NULL,
	`caption` text,
	`permalink` text NOT NULL,
	`posted_at` text NOT NULL,
	`content_type` text NOT NULL,
	`data` blob NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `instagram_media_posted_idx` ON `instagram_media` (`posted_at`);--> statement-breakpoint
CREATE TABLE `reservation_sources` (
	`reservation_id` integer PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `social_connections` (
	`provider` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`account_name` text NOT NULL,
	`location_name` text,
	`location_title` text,
	`access_token` text NOT NULL,
	`refresh_token` text,
	`token_expires_at` text,
	`meta` text,
	`last_sync_at` text,
	`sync_started_at` text,
	`last_error` text,
	`connected_at` text NOT NULL,
	`updated_at` text NOT NULL
);
