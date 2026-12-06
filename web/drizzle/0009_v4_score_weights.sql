CREATE TABLE "score_weights" (
	"scope" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"weights" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "score_weights" ADD CONSTRAINT "score_weights_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "score_weights" ("scope", "weights") VALUES ('global', '{"skills":35,"role":15,"experience":15,"text":15,"conditions":10,"freshness":10,"requiredBoost":2,"halfLifeDays":14}'::jsonb);
