CREATE TABLE "job_analysis" (
	"job_id" text PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"source" text NOT NULL,
	"content_hash" text NOT NULL,
	"data" jsonb NOT NULL,
	"ai_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_analysis_source_check" CHECK ("job_analysis"."source" in ('ai', 'rules'))
);
--> statement-breakpoint
ALTER TABLE "job_analysis" ADD CONSTRAINT "job_analysis_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_analysis_source_idx" ON "job_analysis" USING btree ("source");