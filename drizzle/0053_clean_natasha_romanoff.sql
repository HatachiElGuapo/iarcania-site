CREATE TABLE "daily_income" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"origen" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prospect_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"meta_diaria" integer DEFAULT 10 NOT NULL,
	"premios" integer[] DEFAULT '{1,3,5,10}' NOT NULL,
	"minimo_ingreso" numeric(12, 2) DEFAULT 60000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prospect_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"zona" text,
	"negocio" text NOT NULL,
	"direccion_dueno" text,
	"hable" boolean DEFAULT false NOT NULL,
	"pregunto_molestia" boolean DEFAULT false NOT NULL,
	"ofrecio_servicio" boolean DEFAULT false NOT NULL,
	"resultado" text,
	"auditoria" boolean DEFAULT false NOT NULL,
	"proximo_paso" text,
	"proximo_paso_fecha" date,
	"notas" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prospect_visits_resultado_chk" CHECK ("prospect_visits"."resultado" IS NULL OR "prospect_visits"."resultado" IN ('si','seg','no'))
);
--> statement-breakpoint
ALTER TABLE "daily_income" ADD CONSTRAINT "daily_income_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_settings" ADD CONSTRAINT "prospect_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_visits" ADD CONSTRAINT "prospect_visits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_income_user_date_unique" ON "daily_income" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "prospect_visits_user_date_idx" ON "prospect_visits" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "prospect_visits_proximo_paso_idx" ON "prospect_visits" USING btree ("user_id","proximo_paso_fecha");