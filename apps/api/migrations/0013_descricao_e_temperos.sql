CREATE TABLE "recipe_seasoning" (
	"id" text PRIMARY KEY NOT NULL,
	"recipe_id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"qty" real DEFAULT 0 NOT NULL,
	"unit" text DEFAULT 'qb' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_seasoning" ADD CONSTRAINT "recipe_seasoning_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_seasoning_recipe_idx" ON "recipe_seasoning" USING btree ("recipe_id","position");