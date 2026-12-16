import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  date,
  timestamp,
  index,
  uniqueIndex,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";
import { activities } from "./habitos";
import { scripts } from "./guiones";
import { books } from "./libros";

// Vocabulario compartido por plan_blocks.kind (NOT NULL) y plan_events.kind
// (nullable — 3 eventos del seed, como el cumpleaños de Miguel, no traen
// categoría).
const PLAN_KINDS = [
  "ingresos",
  "juntos",
  "cuidado",
  "comida",
  "casa",
  "rutina",
  "descanso",
  "cita",
  "secundarios",
] as const;

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    ownerIdx: index("plans_owner_idx").on(t.ownerId),
  }),
);

// user_id nullable a propósito: Diana no tiene login todavía — más adelante
// permite que vea su propia columna cuando lo tenga.
export const planPeople = pgTable(
  "plan_people",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    // Notas de referencia libres (ej. "Umbral 60.000 diarios") — no las
    // consume el resolver, solo se muestran como contexto en /plan/semana.
    notes: text("notes").array(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => ({
    planIdx: index("plan_people_plan_idx").on(t.planId),
  }),
);

export const planPhases = pgTable(
  "plan_phases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    goal: text("goal"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => ({
    planDateIdx: index("plan_phases_plan_date_idx").on(t.planId, t.startDate),
  }),
);

// `global`=true → sus items van con phase_id null (ej. Void Stoic, la lista
// no se rehace por fase). `global`=false → un plan_queue_items por fase.
export const planQueues = pgTable(
  "plan_queues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    name: text("name").notNull(),
    cyclic: boolean("cyclic").notNull().default(false),
    global: boolean("global").notNull().default(false),
    fallback: text("fallback"),
  },
  (t) => ({
    planKeyIdx: uniqueIndex("plan_queues_plan_key_idx").on(t.planId, t.key),
  }),
);

export const planQueueItems = pgTable(
  "plan_queue_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    queueId: uuid("queue_id")
      .notNull()
      .references(() => planQueues.id, { onDelete: "cascade" }),
    // null si la cola es global (plan_queues.global = true)
    phaseId: uuid("phase_id").references(() => planPhases.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
    // Detalle libre del item — ideas, contexto, lo que haga falta.
    notes: text("notes"),
    // Guion o libro vinculado — para "llamarlos" desde el item de la cola,
    // ej. el item "Agua" de Void Stoic apuntando al guion ya escrito, o un
    // item basado en un libro de Libros.
    scriptId: uuid("script_id").references(() => scripts.id, { onDelete: "set null" }),
    bookId: uuid("book_id").references(() => books.id, { onDelete: "set null" }),
  },
  (t) => ({
    queuePhaseIdx: index("plan_queue_items_queue_phase_idx").on(t.queueId, t.phaseId, t.position),
  }),
);

// Posición actual de cada (cola, fase) — reemplaza el conteo histórico
// desde plan.start_date que tenía el resolver viejo. Solo avanza cuando se
// marca (hecho/saltado) una actividad de esa cola (ver setCheck en
// actions.ts), no por el paso de los días: si no se marca nada, el mismo
// item sigue tocando al día siguiente. Sin fila = posición 0 — no se
// hace backfill automático al migrar (no hay forma confiable de saber
// dónde estaba cada cola); /plan/fases trae "ir al item N" para corregirla
// a mano una vez.
export const planQueueCursors = pgTable(
  "plan_queue_cursors",
  {
    queueId: uuid("queue_id")
      .notNull()
      .references(() => planQueues.id, { onDelete: "cascade" }),
    // null si la cola es global (plan_queues.global = true) — mismo
    // agrupamiento que plan_queue_items.phase_id.
    phaseId: uuid("phase_id").references(() => planPhases.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (t) => ({
    // Postgres no trata dos NULL como iguales, así que un unique index
    // compuesto normal no evita dos filas globales (phase_id null) para
    // la misma cola — de ahí los dos índices parciales, mismo patrón que
    // sameGroup() en fases/actions.ts.
    phaseGroupUidx: uniqueIndex("plan_queue_cursors_phase_group_uidx")
      .on(t.queueId, t.phaseId)
      .where(sql`${t.phaseId} IS NOT NULL`),
    globalGroupUidx: uniqueIndex("plan_queue_cursors_global_group_uidx")
      .on(t.queueId)
      .where(sql`${t.phaseId} IS NULL`),
  }),
);

export const planBlocks = pgTable(
  "plan_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => planPeople.id, { onDelete: "cascade" }),
    // Índice que calcula weekdayMon0() (lib/date/bogota.ts) para la fecha,
    // 0=lunes…6=domingo — NO necesariamente el EXTRACT(DOW) nativo de
    // Postgres (que es 0=domingo). Todo el código que escribe esta columna
    // (scripts/seed-plan.ts, /dashboard/plan/semana, moveBlock en
    // actions.ts) usa ese mismo índice; el resolver (lib/plan/resolve.ts)
    // la compara contra weekdayMon0(fecha) tal cual.
    weekday: integer("weekday").notNull(),
    startTime: text("start_time").notNull(),
    // null = hasta dormir (bloque abierto)
    endTime: text("end_time"),
    text: text("text").notNull(),
    kind: text("kind").notNull(),
    tentative: boolean("tentative").notNull().default(false),
    isMinimum: boolean("is_minimum").notNull().default(false),
    // Horario flexible (ej. Almuerzo): no vence a su propia hora de fin —
    // solo cuenta como pendiente al cerrar la ventana de "Tu día"
    // (EVENING_START, ver lib/agenda/day-sections.ts) y se muestra "cuando
    // lo hagas" en vez de una hora fija (day-event-row.tsx/mobile-day-row.tsx).
    flexible: boolean("flexible").notNull().default(false),
    queueId: uuid("queue_id").references(() => planQueues.id, { onDelete: "set null" }),
    holidayText: text("holiday_text"),
    // false = retirado de la plantilla sin borrar la fila ni sus
    // plan_checks/plan_overrides (el schema no tenía forma de "esconder" un
    // bloque sin DELETE en cascada — ver loadPlanContextById, que ya filtra
    // por esta columna). El historial sigue intacto, solo deja de
    // resolverse para cualquier día.
    isActive: boolean("is_active").notNull().default(true),
    // Contenido persistente del bloque — distinto de plan_checks.note (la
    // nota de un día puntual). Este es un texto que se va afinando con el
    // tiempo, sin fecha — ej. el guion de un bloque de contenido, escrito
    // de a poco antes de dormir en vez de una tarea puntual del día.
    notes: text("notes"),
    // Guion vinculado — para "llamarlo" desde el bloque, ej. abrir el guion
    // del video que toca grabar en este bloque.
    scriptId: uuid("script_id").references(() => scripts.id, {
      onDelete: "set null",
    }),
    // Para que un bloque nuevo no aparezca "sin marcar" en fechas ANTERIORES
    // a su creación (resolvePlan lo ignora si la fecha resuelta < esta,
    // comparado por día) — default now() para los nuevos; las filas que ya
    // existían al agregar esta columna se retrotraen a mano (ver migración).
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Si true, marcar ✗ este bloque pide un motivo obligatorio (mín. 3
    // caracteres) antes de guardar — queda en plan_checks.note junto con
    // status='missed' (ver block-check.tsx, MissedWithNoteDialog). Pensado
    // para bloques donde fallar sin más no sirve de nada sin saber por qué
    // (ej. "Dormir") — default false, el resto sigue igual que siempre.
    pideMotivo: boolean("pide_motivo").notNull().default(false),
    // Si true, marcar HECHO este bloque también marca hechos sus hábitos
    // secundarios (activities.is_optional=true) colgados de ESTE bloque,
    // con su cascada normal a descendientes — ver cascadeBlockHabitsTx en
    // app/dashboard/plan/actions.ts. false (default) = comportamiento de
    // siempre (los secundarios se marcan uno por uno, nunca por marcar el
    // bloque). Nunca aplica si kind='secundarios' (esos YA son la
    // pantalla de marcar secundarios uno por uno; forzado en el código,
    // no acá, para no inventar una constraint cruzada con `kind`). Missed
    // nunca toca secundarios, con este flag en true o en false.
    marcaSecundarios: boolean("marca_secundarios").notNull().default(false),
  },
  (t) => ({
    planPersonWeekdayIdx: index("plan_blocks_person_weekday_idx").on(t.personId, t.weekday),
    weekdayCheck: check("plan_blocks_weekday_chk", sql`${t.weekday} BETWEEN 0 AND 6`),
    kindCheck: check("plan_blocks_kind_chk", sql`${t.kind} IN (${sql.raw(PLAN_KINDS.map((k) => `'${k}'`).join(","))})`),
  }),
);

export const planHolidays = pgTable(
  "plan_holidays",
  {
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.planId, t.date] }),
  }),
);

export const planEvents = pgTable(
  "plan_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    // null = evento compartido (ej. Nochebuena, Fin de año)
    personId: uuid("person_id").references(() => planPeople.id, { onDelete: "cascade" }),
    // Uno de date/monthDay va lleno — date para eventos de una sola fecha,
    // monthDay (1-31) para recurrentes cada mes (ej. tinte cada 2 meses,
    // el seed lo trata igual el día 20 de cada mes).
    date: date("date"),
    monthDay: integer("month_day"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    text: text("text").notNull(),
    // nullable: 3 eventos del seed (cumpleaños, Nochebuena, fin de año) no
    // traen categoría.
    kind: text("kind"),
  },
  (t) => ({
    planDateIdx: index("plan_events_plan_date_idx").on(t.planId, t.date),
    dateOrMonthDayCheck: check(
      "plan_events_date_or_month_day_chk",
      sql`${t.date} IS NOT NULL OR ${t.monthDay} IS NOT NULL`,
    ),
    kindCheck: check(
      "plan_events_kind_chk",
      sql`${t.kind} IS NULL OR ${t.kind} IN (${sql.raw(PLAN_KINDS.map((k) => `'${k}'`).join(","))})`,
    ),
  }),
);

// Une bloques de Plan con hábitos de Hábitos (activities) — N a N: un
// bloque puede tener varios hábitos (ej. "40/40/40" son dos) y un hábito
// puede repetirse en varios bloques (uno por weekday). Agenda pinta el
// bloque una sola vez, con un check por hábito enlazado, en vez de
// duplicar la tarjeta del hábito aparte. Cascade en ambos lados: si se
// borra el bloque o el hábito, solo desaparece el enlace, no la otra fila.
export const planBlockActivities = pgTable(
  "plan_block_activities",
  {
    blockId: uuid("block_id")
      .notNull()
      .references(() => planBlocks.id, { onDelete: "cascade" }),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.blockId, t.activityId] }),
    activityIdx: index("plan_block_activities_activity_idx").on(t.activityId),
  }),
);

// Cambia o quita un bloque para UN día concreto sin tocar la plantilla
// semanal. `text` null + removed=false = solo se tocó otra cosa (no aplica
// hoy, pero deja la fila lista); removed=true = el bloque no aparece ese
// día. `startTime` no nulo = se arrastró en Agenda ese día — `duration_
// minutes` guarda la duración original del bloque (null si el bloque es
// abierto, ej. Dormir, para que siga abierto en el nuevo horario).
//
// `deferred_queue_item`: distingue un removed "de verdad no quiero esto"
// (removeForDay — el item de la cola se sacrifica, el resolver sigue
// avanzando normal) de un removed por "Mover" (mañana/elegir fecha): ahí
// el item no se pierde, solo se oculta ESTA ocurrencia sin que el
// resolver la cuente como consumida, para que el mismo item aparezca
// entero en la fecha elegida. Solo tiene sentido con removed=true.
export const planOverrides = pgTable(
  "plan_overrides",
  {
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    blockId: uuid("block_id")
      .notNull()
      .references(() => planBlocks.id, { onDelete: "cascade" }),
    text: text("text"),
    removed: boolean("removed").notNull().default(false),
    deferredQueueItem: boolean("deferred_queue_item").notNull().default(false),
    startTime: text("start_time"),
    durationMinutes: integer("duration_minutes"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.date, t.blockId] }),
    planIdx: index("plan_overrides_plan_idx").on(t.planId),
  }),
);

// resolved_text guarda lo que decía el bloque (ya resuelto, plantilla +
// override) al momento de marcarlo — si luego se reordena la cola o se edita
// el bloque, el historial no cambia.
export const planChecks = pgTable(
  "plan_checks",
  {
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    blockId: uuid("block_id")
      .notNull()
      .references(() => planBlocks.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => planPeople.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    resolvedText: text("resolved_text").notNull(),
    note: text("note"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.date, t.blockId] }),
    planDateIdx: index("plan_checks_plan_date_idx").on(t.planId, t.date),
    personDateIdx: index("plan_checks_person_date_idx").on(t.personId, t.date),
    statusCheck: check("plan_checks_status_chk", sql`${t.status} IN ('done','missed','skipped')`),
  }),
);
