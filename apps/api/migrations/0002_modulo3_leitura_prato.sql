CREATE TABLE "plate_reading" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"foods" text NOT NULL,
	"confidence" text NOT NULL,
	"model" text NOT NULL,
	"photo_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plate_reading" ADD CONSTRAINT "plate_reading_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plate_reading_user_created_idx" ON "plate_reading" USING btree ("user_id","created_at");