CREATE TABLE "exercise_equipment" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"names" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exercise_equipment_slug_unique" UNIQUE("slug")
);--> statement-breakpoint
INSERT INTO "exercise_equipment" ("id","slug","names","position") VALUES
('exeq_none','none','{"pt-PT": "Sem material", "pt-BR": "Sem material", "es-ES": "Sin material", "en-GB": "No equipment", "en-US": "No equipment"}',0),
('exeq_chair','chair','{"pt-PT": "Cadeira", "pt-BR": "Cadeira", "es-ES": "Silla", "en-GB": "Chair", "en-US": "Chair"}',1),
('exeq_broomstick','broomstick','{"pt-PT": "Cabo de vassoura", "pt-BR": "Cabo de vassoura", "es-ES": "Palo de escoba", "en-GB": "Broomstick", "en-US": "Broomstick"}',2),
('exeq_band','band','{"pt-PT": "Fita elástica", "pt-BR": "Faixa elástica", "es-ES": "Banda elástica", "en-GB": "Resistance band", "en-US": "Resistance band"}',3),
('exeq_ball','ball','{"pt-PT": "Bola de pilates", "pt-BR": "Bola de pilates", "es-ES": "Pelota de pilates", "en-GB": "Pilates ball", "en-US": "Pilates ball"}',4);
