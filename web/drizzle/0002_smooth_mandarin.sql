CREATE TABLE "application" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"job_id" text NOT NULL,
	"cv_id" text,
	"status" text DEFAULT 'prepared' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_status_check" CHECK ("application"."status" in ('prepared', 'applied', 'interview', 'rejected', 'offer'))
);
--> statement-breakpoint
CREATE TABLE "company" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"domain" text,
	"website" text,
	"country" text,
	"city" text,
	"source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_normalized_name_unique" UNIQUE("normalized_name")
);
--> statement-breakpoint
CREATE TABLE "company_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"source_url" text,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_evidence_kind_check" CHECK ("company_evidence"."kind" in ('website', 'email', 'phone', 'address', 'linkedin', 'careers'))
);
--> statement-breakpoint
CREATE TABLE "cv" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"field" text NOT NULL,
	"title" text NOT NULL,
	"content" jsonb NOT NULL,
	"manually_edited" boolean DEFAULT false NOT NULL,
	"facts_changed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cv_field_check" CHECK ("cv"."field" in ('backend', 'frontend', 'fullstack', 'mobile', 'devops', 'network', 'security', 'data', 'embedded', 'qa', 'game', 'it_support', 'all_engineering'))
);
--> statement-breakpoint
CREATE TABLE "fact" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fact_kind_check" CHECK ("fact"."kind" in ('summary', 'experience', 'education', 'project', 'skill', 'certificate', 'language', 'link'))
);
--> statement-breakpoint
CREATE TABLE "job" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"company_id" text,
	"company_name" text,
	"location" text,
	"country" text,
	"remote" boolean,
	"seniority" text DEFAULT 'unknown' NOT NULL,
	"fields" text[] DEFAULT '{}' NOT NULL,
	"description" text,
	"posted_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "job_seniority_check" CHECK ("job"."seniority" in ('intern', 'new_grad', 'junior', 'mid', 'senior', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"seniority" text[] NOT NULL,
	"fields" text[] NOT NULL,
	"locations" text[] DEFAULT '{}' NOT NULL,
	"remote_ok" boolean DEFAULT true NOT NULL,
	"languages" text[] DEFAULT '{}' NOT NULL,
	"onboarding_step" integer DEFAULT 0 NOT NULL,
	"kvkk_accepted_at" timestamp with time zone,
	"ai_consent" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_seniority_len_check" CHECK (cardinality("profile"."seniority") >= 1),
	CONSTRAINT "profile_fields_len_check" CHECK (cardinality("profile"."fields") between 1 and 5),
	CONSTRAINT "profile_seniority_allowed_check" CHECK ("profile"."seniority" <@ array['intern', 'new_grad', 'junior', 'mid', 'senior']::text[]),
	CONSTRAINT "profile_fields_allowed_check" CHECK ("profile"."fields" <@ array['backend', 'frontend', 'fullstack', 'mobile', 'devops', 'network', 'security', 'data', 'embedded', 'qa', 'game', 'it_support', 'all_engineering']::text[]),
	CONSTRAINT "profile_all_engineering_check" CHECK (not ('all_engineering' = any("profile"."fields")) or ('intern' = any("profile"."seniority") and cardinality("profile"."fields") = 1))
);
--> statement-breakpoint
CREATE TABLE "scan_request" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scan_request_status_check" CHECK ("scan_request"."status" in ('queued', 'running', 'done', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "vote" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vote_target_type_check" CHECK ("vote"."target_type" in ('job', 'company')),
	CONSTRAINT "vote_value_check" CHECK ("vote"."value" in ('ok', 'wrong', 'not_for_me'))
);
--> statement-breakpoint
ALTER TABLE "application" ADD CONSTRAINT "application_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application" ADD CONSTRAINT "application_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application" ADD CONSTRAINT "application_cv_id_cv_id_fk" FOREIGN KEY ("cv_id") REFERENCES "public"."cv"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_evidence" ADD CONSTRAINT "company_evidence_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cv" ADD CONSTRAINT "cv_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact" ADD CONSTRAINT "fact_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_request" ADD CONSTRAINT "scan_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vote" ADD CONSTRAINT "vote_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "application_user_job_uq" ON "application" USING btree ("user_id","job_id");--> statement-breakpoint
CREATE UNIQUE INDEX "company_evidence_uq" ON "company_evidence" USING btree ("company_id","kind","value");--> statement-breakpoint
CREATE UNIQUE INDEX "cv_user_field_uq" ON "cv" USING btree ("user_id","field");--> statement-breakpoint
CREATE INDEX "fact_user_id_idx" ON "fact" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_source_external_uq" ON "job" USING btree ("source","external_id");--> statement-breakpoint
CREATE INDEX "job_seniority_idx" ON "job" USING btree ("seniority");--> statement-breakpoint
CREATE INDEX "job_last_seen_idx" ON "job" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "job_fields_gin_idx" ON "job" USING gin ("fields");--> statement-breakpoint
CREATE UNIQUE INDEX "scan_request_user_day_uq" ON "scan_request" USING btree ("user_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "vote_user_target_uq" ON "vote" USING btree ("user_id","target_type","target_id") WHERE "vote"."user_id" is not null;--> statement-breakpoint
CREATE INDEX "vote_target_idx" ON "vote" USING btree ("target_type","target_id");