CREATE TABLE "recipe_meal" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"names" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_meal_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "meal_id" text;--> statement-breakpoint
ALTER TABLE "recipe" ADD CONSTRAINT "recipe_meal_id_recipe_meal_id_fk" FOREIGN KEY ("meal_id") REFERENCES "public"."recipe_meal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
INSERT INTO "recipe_meal" ("id","slug","names","position") VALUES
('meal_breakfast','breakfast','{"pt-PT": "Pequeno-almoço", "pt-BR": "Café da manhã", "es-ES": "Desayuno", "en-GB": "Breakfast", "en-US": "Breakfast"}',0),
('meal_lunch','lunch','{"pt-PT": "Almoço", "pt-BR": "Almoço", "es-ES": "Almuerzo", "en-GB": "Lunch", "en-US": "Lunch"}',1),
('meal_snack','snack','{"pt-PT": "Lanche", "pt-BR": "Lanche", "es-ES": "Merienda", "en-GB": "Snack", "en-US": "Snack"}',2),
('meal_dinner','dinner','{"pt-PT": "Jantar", "pt-BR": "Jantar", "es-ES": "Cena", "en-GB": "Dinner", "en-US": "Dinner"}',3),
('meal_dessert','dessert','{"pt-PT": "Sobremesa", "pt-BR": "Sobremesa", "es-ES": "Postre", "en-GB": "Dessert", "en-US": "Dessert"}',4);
