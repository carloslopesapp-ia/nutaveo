CREATE TABLE "food_composition" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"per100g" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interest_item" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"price_minor" integer,
	"currency" text,
	"supermarket_id" text,
	"photo_key" text,
	"reading_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_reading" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"barcode" text,
	"detail" text,
	"is_drink" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"food_code" text,
	"per100g" text NOT NULL,
	"search_terms" text,
	"ingredients" text,
	"allergens" text DEFAULT '[]' NOT NULL,
	"additives" text DEFAULT '[]' NOT NULL,
	"nutri_score" text,
	"expiry_date" text,
	"expiry_kind" text,
	"model" text,
	"photo_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shopping_item" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"text" text NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"interest_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supermarket" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "interest_item" ADD CONSTRAINT "interest_item_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest_item" ADD CONSTRAINT "interest_item_supermarket_id_supermarket_id_fk" FOREIGN KEY ("supermarket_id") REFERENCES "public"."supermarket"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest_item" ADD CONSTRAINT "interest_item_reading_id_product_reading_id_fk" FOREIGN KEY ("reading_id") REFERENCES "public"."product_reading"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_reading" ADD CONSTRAINT "product_reading_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_item" ADD CONSTRAINT "shopping_item_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_item" ADD CONSTRAINT "shopping_item_interest_id_interest_item_id_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."interest_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supermarket" ADD CONSTRAINT "supermarket_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "food_composition_source_code_uq" ON "food_composition" USING btree ("source","code");--> statement-breakpoint
CREATE INDEX "food_composition_source_idx" ON "food_composition" USING btree ("source");--> statement-breakpoint
CREATE INDEX "interest_item_user_idx" ON "interest_item" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "product_reading_user_created_idx" ON "product_reading" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "shopping_item_user_idx" ON "shopping_item" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supermarket_user_name_uq" ON "supermarket" USING btree ("user_id","name_key");