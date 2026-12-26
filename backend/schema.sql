CREATE TABLE `live_tables` (
	`room` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`version` integer NOT NULL,
	`changed` integer NOT NULL,
	`state` text NOT NULL
);
