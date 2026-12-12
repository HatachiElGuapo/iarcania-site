import { pgTable, uuid, text, boolean, integer, numeric, date, timestamp, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";

// Reemplaza la hoja de papel de visitas puerta a puerta — un negocio
// visitado por día. `resultado` null = todavía sin resultado (recién
// visitado o "Seg" sin cerrar aún).
export const prospectVisits = pgTable(
  "prospect_visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    zona: text("zona"),
    negocio: text("negocio").notNull(),
    direccionDueno: text("direccion_dueno"),
    hable: boolean("hable").notNull().default(false),
    preguntoMolestia: boolean("pregunto_molestia").notNull().default(false),
    ofreciServicio: boolean("ofrecio_servicio").notNull().default(false),
    // 'si' | 'seg' | 'no' — null = todavía sin resultado.
    resultado: text("resultado"),
    auditoria: boolean("auditoria").notNull().default(false),
    proximoPaso: text("proximo_paso"),
    proximoPasoFecha: date("proximo_paso_fecha"),
    notas: text("notas"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userDateIdx: index("prospect_visits_user_date_idx").on(t.userId, t.date),
    // "Seg" con próximo paso vencido — alimenta Pendientes del dashboard
    // (ver lib/prospeccion/pending.ts).
    proximoPasoIdx: index("prospect_visits_proximo_paso_idx").on(t.userId, t.proximoPasoFecha),
    resultadoCheck: check(
      "prospect_visits_resultado_chk",
      sql`${t.resultado} IS NULL OR ${t.resultado} IN ('si','seg','no')`,
    ),
  }),
);

// Reemplaza la hoja de papel de ingresos — una fila por día (si llegan
// varios pagos el mismo día, se suman a mano en `monto` al registrar;
// `origen` guarda de dónde vino el último/principal).
export const dailyIncome = pgTable(
  "daily_income",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    monto: numeric("monto", { precision: 12, scale: 2, mode: "number" }).notNull(),
    origen: text("origen"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userDateUnique: uniqueIndex("daily_income_user_date_unique").on(t.userId, t.date),
  }),
);

// Configuración de la meta diaria y los premios — una fila por usuario,
// editable desde la pantalla (valores por defecto si nunca se tocó).
export const prospectSettings = pgTable("prospect_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  metaDiaria: integer("meta_diaria").notNull().default(10),
  premios: integer("premios").array().notNull().default([1, 3, 5, 10]),
  minimoIngreso: numeric("minimo_ingreso", { precision: 12, scale: 2, mode: "number" }).notNull().default(60000),
});
