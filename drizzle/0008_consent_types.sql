DROP INDEX `consents_reservation_id_unique`;--> statement-breakpoint
ALTER TABLE `consents` ADD `type_id` text DEFAULT 'color' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `consents_reservation_type_uq` ON `consents` (`reservation_id`,`type_id`);