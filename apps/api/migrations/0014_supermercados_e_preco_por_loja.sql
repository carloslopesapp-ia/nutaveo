CREATE TABLE "price_store" (
	"id" text PRIMARY KEY NOT NULL,
	"country" text NOT NULL,
	"name" text NOT NULL,
	"domain" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "cost_supermarket" text;--> statement-breakpoint
CREATE UNIQUE INDEX "price_store_country_domain_idx" ON "price_store" USING btree ("country","domain");
--> statement-breakpoint
INSERT INTO "price_store" ("id", "country", "name", "domain", "position") VALUES
('sup_seed_01', 'PT', 'Continente', 'continente.pt', 0),
('sup_seed_02', 'PT', 'Pingo Doce', 'pingodoce.pt', 1),
('sup_seed_03', 'PT', 'Auchan', 'auchan.pt', 2),
('sup_seed_04', 'PT', 'Lidl', 'lidl.pt', 3),
('sup_seed_05', 'PT', 'Mercadona', 'mercadona.pt', 4),
('sup_seed_06', 'ES', 'Mercadona', 'mercadona.es', 0),
('sup_seed_07', 'ES', 'Carrefour', 'carrefour.es', 1),
('sup_seed_08', 'ES', 'Dia', 'dia.es', 2),
('sup_seed_09', 'ES', 'Alcampo', 'alcampo.es', 3),
('sup_seed_10', 'BR', 'Pão de Açúcar', 'paodeacucar.com', 0),
('sup_seed_11', 'BR', 'Carrefour', 'mercado.carrefour.com.br', 1),
('sup_seed_12', 'BR', 'Assaí', 'assai.com.br', 2),
('sup_seed_13', 'GB', 'Tesco', 'tesco.com', 0),
('sup_seed_14', 'GB', 'Sainsbury''s', 'sainsburys.co.uk', 1),
('sup_seed_15', 'GB', 'Asda', 'asda.com', 2),
('sup_seed_16', 'GB', 'Morrisons', 'morrisons.com', 3),
('sup_seed_17', 'US', 'Walmart', 'walmart.com', 0),
('sup_seed_18', 'US', 'Kroger', 'kroger.com', 1),
('sup_seed_19', 'US', 'Target', 'target.com', 2);
