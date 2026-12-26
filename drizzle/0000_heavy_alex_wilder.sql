CREATE TABLE `ai_usage` (
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `day`)
);
--> statement-breakpoint
CREATE TABLE `journey_days` (
	`user_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`day` integer NOT NULL,
	`devotional` text NOT NULL,
	`completed` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `plan_id`, `day`)
);
--> statement-breakpoint
CREATE TABLE `journeys` (
	`user_id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`topic` text NOT NULL,
	`start_date` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `library` (
	`user_id` text NOT NULL,
	`entry_id` text NOT NULL,
	`devotional` text,
	`is_saved` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `entry_id`)
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
