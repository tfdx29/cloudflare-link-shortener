CREATE TABLE `links` (
	`id` text PRIMARY KEY NOT NULL,
	`destination_url` text NOT NULL,
	`title` text NOT NULL,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP),
	`is_active` integer DEFAULT true
);
