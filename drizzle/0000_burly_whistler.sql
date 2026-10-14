CREATE TABLE `accounts` (
	`owner` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`csrf` text NOT NULL,
	`created` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `devices` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`token` text NOT NULL,
	`token_expires` real NOT NULL,
	`seen` real DEFAULT 0 NOT NULL,
	`status` text DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `device_token` ON `devices` (`token`);--> statement-breakpoint
CREATE INDEX `device_owner` ON `devices` (`owner`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`device` text NOT NULL,
	`action` text NOT NULL,
	`media` text DEFAULT '' NOT NULL,
	`state` text NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`result` text DEFAULT '{}' NOT NULL,
	`lease` real DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`ack_nonce` text DEFAULT '' NOT NULL,
	`created` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `job_owner_created` ON `jobs` (`owner`,`created`);--> statement-breakpoint
CREATE INDEX `job_device_queue` ON `jobs` (`device`,`state`,`created`);--> statement-breakpoint
CREATE UNIQUE INDEX `job_one_active_per_device` ON `jobs` (`device`) WHERE "jobs"."state" IN ('queued','running');--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`title` text NOT NULL,
	`original` text NOT NULL,
	`kind` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`state` text NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`bytes` integer DEFAULT 0 NOT NULL,
	`duration` real DEFAULT 0 NOT NULL,
	`width` integer DEFAULT 800 NOT NULL,
	`height` integer DEFAULT 1280 NOT NULL,
	`sha256` text DEFAULT '' NOT NULL,
	`protected` integer DEFAULT 0 NOT NULL,
	`legacy_remote` text DEFAULT '' NOT NULL,
	`created` real NOT NULL,
	`deleted_at` real DEFAULT 0 NOT NULL,
	`previous_state` text DEFAULT 'ready' NOT NULL,
	`original_key` text DEFAULT '' NOT NULL,
	`prepared_key` text DEFAULT '' NOT NULL,
	`thumb_key` text DEFAULT '' NOT NULL,
	`prepare_device` text DEFAULT '' NOT NULL,
	`prepare_lease` text DEFAULT '' NOT NULL,
	`prepare_until` real DEFAULT 0 NOT NULL,
	`prepare_attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `media_owner_created` ON `media` (`owner`,`created`);--> statement-breakpoint
CREATE INDEX `media_prepare_queue` ON `media` (`owner`,`state`,`prepare_until`);--> statement-breakpoint
CREATE TABLE `pair_codes` (
	`code` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`expires` real NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pair_owner` ON `pair_codes` (`owner`);--> statement-breakpoint
CREATE INDEX `pair_expiry` ON `pair_codes` (`expires`);--> statement-breakpoint
CREATE TABLE `prepare_artifacts` (
	`id` text PRIMARY KEY NOT NULL,
	`media` text NOT NULL,
	`owner` text NOT NULL,
	`lease` text NOT NULL,
	`kind` text NOT NULL,
	`object_key` text NOT NULL,
	`sha256` text NOT NULL,
	`bytes` integer NOT NULL,
	`created` real NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prepare_artifact_kind` ON `prepare_artifacts` (`media`,`lease`,`kind`);--> statement-breakpoint
CREATE INDEX `prepare_artifact_owner` ON `prepare_artifacts` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rate_limit_expiry` ON `rate_limits` (`expires`);