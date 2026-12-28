CREATE TABLE `ai_eval_runs` (
	`day` text NOT NULL,
	`fixture` text NOT NULL,
	`result` text,
	PRIMARY KEY(`day`, `fixture`)
);
