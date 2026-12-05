CREATE TABLE "collect_run" (
	"id" text PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"trigger" text NOT NULL,
	"summary" jsonb NOT NULL,
	CONSTRAINT "collect_run_trigger_check" CHECK ("collect_run"."trigger" in ('cron', 'admin', 'cli'))
);
