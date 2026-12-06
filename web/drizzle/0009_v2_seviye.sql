ALTER TABLE "job" ADD COLUMN "seniority_source" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "seniority_confidence" real;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "level_raw" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "experience_min" integer;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "experience_max" integer;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "detail_fetched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "live_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_seniority_source_check" CHECK ("job"."seniority_source" is null or "job"."seniority_source" in ('field', 'years', 'title', 'desc', 'model', 'ai', 'user'));