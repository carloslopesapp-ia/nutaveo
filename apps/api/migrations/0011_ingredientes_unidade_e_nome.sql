ALTER TABLE "recipe_ingredient" ADD COLUMN "qty" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD COLUMN "unit" text DEFAULT 'g' NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD COLUMN "unit_grams" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD COLUMN "label" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "recipe_ingredient" SET "qty" = "grams" WHERE "qty" = 0;
