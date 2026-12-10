CREATE TABLE "vicio_eventos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"emociones" text[],
	"detonante" text,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vicio_eventos" ADD CONSTRAINT "vicio_eventos_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vicio_eventos" ADD CONSTRAINT "vicio_eventos_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vicio_eventos_activity_occurred_idx" ON "vicio_eventos" USING btree ("activity_id","occurred_at");--> statement-breakpoint
CREATE INDEX "vicio_eventos_user_idx" ON "vicio_eventos" USING btree ("user_id");