import { pgTable, uuid, text, boolean, timestamp, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";
import { activities } from "./habitos";

// Recordatorios por WhatsApp (Agente CEO / n8n) — tabla creada a mano en
// Postgres antes de este esquema (ver docs/agente-ceo-troubleshooting.md),
// declarada acá ahora para poder agregarle `activity_id` por migración sin
// que drizzle-kit intente recrearla entera. Un cron en n8n revisa
// `remind_at <= now()` con `status='pendiente'`, resuelve el teléfono por
// `user_id` y envía por Evolution API; `repeat_daily` reprograma sola al
// día siguiente en vez de quedar 'enviado'. Sin recurrencia semanal/mensual
// nativa — esos casos se pregeneran como filas sueltas (ver
// docs/2026-12-11-recordatorios-whatsapp-diana.md).
export const reminders = pgTable(
  "reminders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    message: text("message").notNull(),
    remindAt: timestamp("remind_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("pendiente"),
    repeatDaily: boolean("repeat_daily").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Qué hábito recuerda este mensaje — opcional, solo informativo (el
    // envío sigue sin depender de esto). set null: borrar el hábito no
    // debe borrar el historial de recordatorios, solo deja de apuntar a
    // nada.
    activityId: uuid("activity_id").references(() => activities.id, { onDelete: "set null" }),
  },
  (t) => ({
    dueIdx: index("reminders_due_idx").on(t.status, t.remindAt),
    statusCheck: check("reminders_status_chk", sql`${t.status} IN ('pendiente','enviado','cancelado')`),
  }),
);
