CREATE TABLE "seniority_label" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"job_id" text NOT NULL,
	"predicted" text NOT NULL,
	"actual" text NOT NULL,
	"labeled_by" text,
	"labeled_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seniority_label" ADD CONSTRAINT "seniority_label_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seniority_label" ADD CONSTRAINT "seniority_label_labeled_by_user_id_fk" FOREIGN KEY ("labeled_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seniority_label_kind_job_uq" ON "seniority_label" USING btree ("kind","job_id");