CREATE TABLE "recipe" (
	"id" text PRIMARY KEY NOT NULL,
	"country" text NOT NULL,
	"category_id" text NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"servings" integer DEFAULT 2 NOT NULL,
	"difficulty" integer DEFAULT 1 NOT NULL,
	"prep_min" integer DEFAULT 0 NOT NULL,
	"cook_min" integer DEFAULT 0 NOT NULL,
	"image_key" text,
	"image_prompt" text DEFAULT '' NOT NULL,
	"tags_add" text DEFAULT '[]' NOT NULL,
	"tags_remove" text DEFAULT '[]' NOT NULL,
	"cost_min_minor" integer,
	"cost_max_minor" integer,
	"cost_currency" text,
	"cost_sources" text,
	"cost_note" text,
	"cost_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_category" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"names" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_category_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredient" (
	"id" text PRIMARY KEY NOT NULL,
	"recipe_id" text NOT NULL,
	"position" integer NOT NULL,
	"food_source" text NOT NULL,
	"food_code" text NOT NULL,
	"grams" real NOT NULL,
	"note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_step" (
	"id" text PRIMARY KEY NOT NULL,
	"recipe_id" text NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipe" ADD CONSTRAINT "recipe_category_id_recipe_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."recipe_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_food_source_food_code_food_composition_source_code_fk" FOREIGN KEY ("food_source","food_code") REFERENCES "public"."food_composition"("source","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step" ADD CONSTRAINT "recipe_step_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_country_status_idx" ON "recipe" USING btree ("country","status");--> statement-breakpoint
CREATE INDEX "recipe_category_idx" ON "recipe" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "recipe_ingredient_recipe_idx" ON "recipe_ingredient" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_step_recipe_idx" ON "recipe_step" USING btree ("recipe_id","position");--> statement-breakpoint
INSERT INTO "recipe_category" ("id","slug","names","position") VALUES
('cat_traditional','traditional','{"pt-PT": "Tradicionais", "pt-BR": "Tradicionais", "es-ES": "Tradicionales", "en-GB": "Traditional", "en-US": "Traditional"}',0),
('cat_vegetarian','vegetarian','{"pt-PT": "Vegetarianas", "pt-BR": "Vegetarianas", "es-ES": "Vegetarianas", "en-GB": "Vegetarian", "en-US": "Vegetarian"}',1),
('cat_vegan','vegan','{"pt-PT": "Veganas", "pt-BR": "Veganas", "es-ES": "Veganas", "en-GB": "Vegan", "en-US": "Vegan"}',2),
('cat_budget','budget','{"pt-PT": "Económicas", "pt-BR": "Econômicas", "es-ES": "Económicas", "en-GB": "Budget-friendly", "en-US": "Budget-friendly"}',3),
('cat_quick','quick','{"pt-PT": "Rápidas", "pt-BR": "Rápidas", "es-ES": "Rápidas", "en-GB": "Quick", "en-US": "Quick"}',4),
('cat_kids','kids','{"pt-PT": "Para crianças", "pt-BR": "Para crianças", "es-ES": "Para niños", "en-GB": "For kids", "en-US": "For kids"}',5),
('cat_low_calorie','low_calorie','{"pt-PT": "Baixa caloria", "pt-BR": "Baixa caloria", "es-ES": "Bajas en calorías", "en-GB": "Low calorie", "en-US": "Low calorie"}',6),
('cat_juices','juices','{"pt-PT": "Sumos", "pt-BR": "Sucos", "es-ES": "Zumos", "en-GB": "Juices", "en-US": "Juices"}',7),
('cat_smoothies','smoothies','{"pt-PT": "Batidos", "pt-BR": "Vitaminas", "es-ES": "Batidos", "en-GB": "Smoothies", "en-US": "Smoothies"}',8),
('cat_teas','teas','{"pt-PT": "Chás", "pt-BR": "Chás", "es-ES": "Tés", "en-GB": "Teas", "en-US": "Teas"}',9),
('cat_diabetic','diabetic','{"pt-PT": "Para diabéticos", "pt-BR": "Para diabéticos", "es-ES": "Para personas con diabetes", "en-GB": "For people with diabetes", "en-US": "For people with diabetes"}',10),
('cat_lactose_free','lactose_free','{"pt-PT": "Sem lactose", "pt-BR": "Sem lactose", "es-ES": "Sin lactosa", "en-GB": "Lactose-free", "en-US": "Lactose-free"}',11),
('cat_gluten_free','gluten_free','{"pt-PT": "Sem glúten", "pt-BR": "Sem glúten", "es-ES": "Sin gluten", "en-GB": "Gluten-free", "en-US": "Gluten-free"}',12),
('cat_sugar_free','sugar_free','{"pt-PT": "Sem açúcar adicionado", "pt-BR": "Sem açúcar adicionado", "es-ES": "Sin azúcar añadido", "en-GB": "No added sugar", "en-US": "No added sugar"}',13),
('cat_sauces','sauces','{"pt-PT": "Molhos", "pt-BR": "Molhos", "es-ES": "Salsas", "en-GB": "Sauces", "en-US": "Sauces"}',14),
('cat_air_fryer','air_fryer','{"pt-PT": "Air fryer", "pt-BR": "Air fryer", "es-ES": "Freidora de aire", "en-GB": "Air fryer", "en-US": "Air fryer"}',15),
('cat_infused_waters','infused_waters','{"pt-PT": "Águas aromatizadas", "pt-BR": "Águas aromatizadas", "es-ES": "Aguas aromatizadas", "en-GB": "Infused waters", "en-US": "Infused waters"}',16)
ON CONFLICT ("slug") DO NOTHING;
