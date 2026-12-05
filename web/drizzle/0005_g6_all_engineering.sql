ALTER TABLE "profile" DROP CONSTRAINT "profile_all_engineering_check";--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "ai_day" date;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "ai_count" integer;--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_all_engineering_check" CHECK (not ('all_engineering' = any("profile"."fields")) or cardinality("profile"."fields") = 1);