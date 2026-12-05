ALTER TABLE "company" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "apply_method" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "apply_email" text;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_apply_method_check" CHECK ("job"."apply_method" is null or "job"."apply_method" in ('email', 'ats', 'kariyer.net', 'linkedin', 'site'));