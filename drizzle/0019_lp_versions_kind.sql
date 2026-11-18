ALTER TABLE `lp_page_versions` ADD `kind` text DEFAULT 'publish' NOT NULL;--> statement-breakpoint
ALTER TABLE `lp_page_versions` ADD `label` text;