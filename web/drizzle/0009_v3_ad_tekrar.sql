ALTER TABLE "company" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "cluster_id" text;--> statement-breakpoint
CREATE INDEX "job_cluster_idx" ON "job" USING btree ("cluster_id");