-- `reminders` ya existe en Postgres (creada a mano por fuera de Drizzle,
-- ver docs/agente-ceo-troubleshooting.md) — NO recrear la tabla ni sus
-- constraints existentes (pkey, check de status, fk de user_id, índice
-- reminders_due_idx), solo agregar la columna nueva.
ALTER TABLE "reminders" ADD COLUMN "activity_id" uuid;
--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE set null ON UPDATE no action;
