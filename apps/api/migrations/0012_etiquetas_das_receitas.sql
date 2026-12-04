CREATE TABLE "recipe_tag" (
	"key" text PRIMARY KEY NOT NULL,
	"names" text NOT NULL,
	"words" text DEFAULT '' NOT NULL,
	"builtin" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "recipe_tag" ("key", "names", "builtin", "position") VALUES
('lactose', '{"pt-PT": "Contém lactose", "pt-BR": "Contém lactose", "es-ES": "Contiene lactosa", "en-GB": "Contains lactose", "en-US": "Contains lactose"}', true, 0),
('gluten', '{"pt-PT": "Contém glúten", "pt-BR": "Contém glúten", "es-ES": "Contiene gluten", "en-GB": "Contains gluten", "en-US": "Contains gluten"}', true, 1),
('egg', '{"pt-PT": "Contém ovo", "pt-BR": "Contém ovo", "es-ES": "Contiene huevo", "en-GB": "Contains egg", "en-US": "Contains egg"}', true, 2),
('fish', '{"pt-PT": "Contém peixe", "pt-BR": "Contém peixe", "es-ES": "Contiene pescado", "en-GB": "Contains fish", "en-US": "Contains fish"}', true, 3),
('seafood', '{"pt-PT": "Contém marisco", "pt-BR": "Contém marisco", "es-ES": "Contiene marisco", "en-GB": "Contains shellfish", "en-US": "Contains shellfish"}', true, 4),
('nuts', '{"pt-PT": "Contém frutos de casca rija", "pt-BR": "Contém castanhas e nozes", "es-ES": "Contiene frutos secos", "en-GB": "Contains tree nuts", "en-US": "Contains tree nuts"}', true, 5),
('peanut', '{"pt-PT": "Contém amendoim", "pt-BR": "Contém amendoim", "es-ES": "Contiene cacahuete", "en-GB": "Contains peanut", "en-US": "Contains peanut"}', true, 6),
('soy', '{"pt-PT": "Contém soja", "pt-BR": "Contém soja", "es-ES": "Contiene soja", "en-GB": "Contains soy", "en-US": "Contains soy"}', true, 7),
('sesame', '{"pt-PT": "Contém sésamo", "pt-BR": "Contém gergelim", "es-ES": "Contiene sésamo", "en-GB": "Contains sesame", "en-US": "Contains sesame"}', true, 8),
('celery', '{"pt-PT": "Contém aipo", "pt-BR": "Contém aipo", "es-ES": "Contiene apio", "en-GB": "Contains celery", "en-US": "Contains celery"}', true, 9),
('mustard', '{"pt-PT": "Contém mostarda", "pt-BR": "Contém mostarda", "es-ES": "Contiene mostaza", "en-GB": "Contains mustard", "en-US": "Contains mustard"}', true, 10),
('meat', '{"pt-PT": "Contém carne", "pt-BR": "Contém carne", "es-ES": "Contiene carne", "en-GB": "Contains meat", "en-US": "Contains meat"}', true, 11),
('animal', '{"pt-PT": "Origem animal", "pt-BR": "Origem animal", "es-ES": "Origen animal", "en-GB": "Animal origin", "en-US": "Animal origin"}', true, 12);
