CREATE TABLE `app_accounts` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`salt` text NOT NULL,
	`password_hash` text NOT NULL,
	`kdf` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_accounts_email_unique` ON `app_accounts` (`email`);--> statement-breakpoint
CREATE TABLE `auth_attempts` (
	`scope` text NOT NULL,
	`period` integer NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`scope`, `period`)
);
--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `app_accounts`(`user_id`) ON UPDATE no action ON DELETE cascade
);
