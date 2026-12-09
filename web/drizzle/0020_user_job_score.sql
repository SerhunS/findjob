CREATE TABLE "user_job_score" (
	"user_id" text NOT NULL,
	"job_id" text NOT NULL,
	"score" real,
	"result" jsonb,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_job_score_user_id_job_id_pk" PRIMARY KEY("user_id","job_id")
);
--> statement-breakpoint
CREATE TABLE "user_score_state" (
	"user_id" text PRIMARY KEY NOT NULL,
	"input_hash" text NOT NULL,
	"job_stamp" text NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"job_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_job_score" ADD CONSTRAINT "user_job_score_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_job_score" ADD CONSTRAINT "user_job_score_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_score_state" ADD CONSTRAINT "user_score_state_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_job_score_user_score_idx" ON "user_job_score" USING btree ("user_id","score" DESC NULLS LAST);