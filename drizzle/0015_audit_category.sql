ALTER TABLE `audit_logs` ADD `category` text DEFAULT 'system' NOT NULL;--> statement-breakpoint
CREATE INDEX `audit_logs_category_idx` ON `audit_logs` (`category`,`created_at`);--> statement-breakpoint
UPDATE `audit_logs` SET `category` = 'business' WHERE `action` LIKE 'sale.%' OR `action` LIKE 'cash.%';--> statement-breakpoint
UPDATE `audit_logs` SET `category` = 'reservation' WHERE `action` LIKE 'checkin.%' OR `action` LIKE 'reservation.%';--> statement-breakpoint
UPDATE `audit_logs` SET `category` = 'customer' WHERE `action` LIKE 'subscription.%';--> statement-breakpoint
UPDATE `audit_logs` SET `category` = 'settings' WHERE `action` LIKE 'permissions.%';
