ALTER TABLE "job" ADD COLUMN "places" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "country_codes" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "work_mode" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "all_turkey" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "tr_eligible" text;--> statement-breakpoint
CREATE INDEX "job_places_gin_idx" ON "job" USING gin ("places");--> statement-breakpoint
CREATE INDEX "job_country_codes_gin_idx" ON "job" USING gin ("country_codes");--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_work_mode_check" CHECK ("job"."work_mode" is null or "job"."work_mode" in ('remote', 'hybrid', 'onsite'));--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_tr_eligible_check" CHECK ("job"."tr_eligible" is null or "job"."tr_eligible" in ('yes', 'no', 'unknown'));