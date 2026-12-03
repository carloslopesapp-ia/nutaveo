CREATE TABLE "recipe_state" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"slug" text NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"liked" boolean DEFAULT false NOT NULL,
	"to_try" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipe_state" ADD CONSTRAINT "recipe_state_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_state_user_slug_uq" ON "recipe_state" USING btree ("user_id","slug");