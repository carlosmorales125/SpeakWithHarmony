CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lesson_id` text NOT NULL,
	`method` text NOT NULL,
	`reason` text NOT NULL,
	`turns` integer DEFAULT 0 NOT NULL,
	`ended` integer DEFAULT false NOT NULL,
	`items_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `activities_lesson` ON `activities` (`lesson_id`);--> statement-breakpoint
CREATE TABLE `checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`learning_language` text NOT NULL,
	`method` text,
	`result` text NOT NULL,
	`predicted` real NOT NULL,
	`days` real NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`learning_language` text NOT NULL,
	`known_language` text NOT NULL,
	`text` text NOT NULL,
	`meaning` text NOT NULL,
	`key` text NOT NULL,
	`method` text,
	`due` integer NOT NULL,
	`stability` real NOT NULL,
	`difficulty` real NOT NULL,
	`reps` integer NOT NULL,
	`lapses` integer NOT NULL,
	`last_seen` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `items_key` ON `items` (`learning_language`,`known_language`,`key`);--> statement-breakpoint
CREATE TABLE `skills` (
	`learning_language` text NOT NULL,
	`skill` text NOT NULL,
	`level` real NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`learning_language`, `skill`)
);
--> statement-breakpoint
ALTER TABLE `lessons` ADD `reviewed_turn` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `turns` ADD `spoken` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `turns` ADD `activity_id` integer REFERENCES activities(id);