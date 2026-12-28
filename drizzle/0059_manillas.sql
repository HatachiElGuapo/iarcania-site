CREATE TABLE "bracelet_beads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"hex" text NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "bracelet_beads_hex_chk" CHECK ("bracelet_beads"."hex" ~ '^#[0-9a-fA-F]{6}$')
);
--> statement-breakpoint
CREATE TABLE "bracelet_designs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"theme" text,
	"description" text,
	"price" numeric(12, 2),
	"photo" text,
	"pattern" jsonb NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bracelet_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" serial NOT NULL,
	"user_id" uuid NOT NULL,
	"design_id" uuid,
	"design_name" text NOT NULL,
	"pattern" jsonb NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"wrist_cm" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" numeric(12, 2),
	"notes" text,
	"status" text DEFAULT 'cotizado' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bracelet_orders_status_chk" CHECK ("bracelet_orders"."status" IN ('cotizado','confirmado','en_produccion','listo','entregado')),
	CONSTRAINT "bracelet_orders_quantity_chk" CHECK ("bracelet_orders"."quantity" BETWEEN 1 AND 50)
);
--> statement-breakpoint
CREATE TABLE "bracelet_shop" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"brand" text DEFAULT 'Manillas de chaquira' NOT NULL,
	"whatsapp" text,
	"is_open" boolean DEFAULT false NOT NULL,
	"base_price" numeric(12, 2),
	"bead_price" numeric(12, 2),
	"bead_cost" numeric(12, 2),
	"kit_cost" numeric(12, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bracelet_shop_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "bracelet_beads" ADD CONSTRAINT "bracelet_beads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bracelet_designs" ADD CONSTRAINT "bracelet_designs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bracelet_orders" ADD CONSTRAINT "bracelet_orders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bracelet_orders" ADD CONSTRAINT "bracelet_orders_design_id_bracelet_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."bracelet_designs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bracelet_shop" ADD CONSTRAINT "bracelet_shop_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bracelet_beads_user_code_uq" ON "bracelet_beads" USING btree ("user_id","code");--> statement-breakpoint
CREATE INDEX "bracelet_designs_user_idx" ON "bracelet_designs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bracelet_orders_user_idx" ON "bracelet_orders" USING btree ("user_id","created_at");