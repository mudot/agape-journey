CREATE TABLE `ai_daily_metrics` (
	`day` text NOT NULL,
	`provider` text NOT NULL,
	`outcome` text NOT NULL,
	`retrieval` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `provider`, `outcome`, `retrieval`)
);
--> statement-breakpoint
CREATE TABLE `ai_trace_budget` (
	`month` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `local_ai_heartbeat` (
	`id` text PRIMARY KEY NOT NULL,
	`last_seen` integer NOT NULL,
	`features` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `local_ai_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`stage` text NOT NULL,
	`status` text NOT NULL,
	`payload` text NOT NULL,
	`state` text NOT NULL,
	`result` text,
	`lease` text,
	`lease_until` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
