CREATE TABLE "score_weights" (
	"scope" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"weights" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "places" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "country_codes" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "work_mode" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "all_turkey" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "tr_eligible" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "seniority_source" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "seniority_confidence" real;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "level_raw" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "experience_min" integer;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "experience_max" integer;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "detail_fetched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "live_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "score_weights" ADD CONSTRAINT "score_weights_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_places_gin_idx" ON "job" USING gin ("places");--> statement-breakpoint
CREATE INDEX "job_country_codes_gin_idx" ON "job" USING gin ("country_codes");--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_work_mode_check" CHECK ("job"."work_mode" is null or "job"."work_mode" in ('remote', 'hybrid', 'onsite'));--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_tr_eligible_check" CHECK ("job"."tr_eligible" is null or "job"."tr_eligible" in ('yes', 'no', 'unknown'));--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_seniority_source_check" CHECK ("job"."seniority_source" is null or "job"."seniority_source" in ('field', 'years', 'title', 'desc', 'model', 'ai', 'user'));--> statement-breakpoint
INSERT INTO "score_weights" ("scope", "weights") VALUES ('global', '{"skills":35,"role":15,"experience":15,"text":15,"conditions":10,"freshness":10,"requiredBoost":2,"halfLifeDays":14}'::jsonb);
