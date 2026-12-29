CREATE TABLE `lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`known_language` text NOT NULL,
	`learning_language` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `llm_usage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`prompt_version` text NOT NULL,
	`input_tokens` integer,
	`output_tokens` integer,
	`cost` real,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `model_capabilities` (
	`server` text NOT NULL,
	`model` text NOT NULL,
	`structured` text NOT NULL,
	`checked_at` integer NOT NULL,
	PRIMARY KEY(`server`, `model`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value_json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `turns` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lesson_id` text NOT NULL,
	`learner_text` text,
	`label` text,
	`mood` text,
	`lines_json` text DEFAULT '[]' NOT NULL,
	`problem` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `turns_lesson` ON `turns` (`lesson_id`);