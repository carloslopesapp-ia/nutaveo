CREATE TABLE "waste_scan" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"items" text DEFAULT '[]' NOT NULL,
	"photos" integer DEFAULT 0 NOT NULL,
	"suggestions" text,
	"suggestions_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "waste_scan" ADD CONSTRAINT "waste_scan_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "waste_scan_user_created_idx" ON "waste_scan" USING btree ("user_id","created_at");