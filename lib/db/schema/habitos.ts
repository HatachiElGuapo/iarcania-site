import {
  pgTable,
  uuid,
  text,
  numeric,
  boolean,
  integer,
  smallint,
  date,
  timestamp,
  index,
  uniqueIndex,
  primaryKey,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";
import { scripts } from "./guiones";
import { books } from "./libros";

// Núcleo limpio del sistema de hábitos del original — decisión explícita
// del usuario de dejar fuera lo que el propio os.js dejó a medias
// (habit_strikes/reset de racha nunca implementado, modo crisis, el
// compuesto "20/20/20", y ~30 comportamientos hardcodeados por ID de
// hábito específico). Ver NOTES.md.
export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category"),
    // 'diaria' | 'semanal' | 'mensual' | 'unica' | 'recurrente' | 'trabajo'
    frequency: text("frequency").notNull().default("diaria"),
    // Qué días de la semana aplica este hábito — null o vacío = todos los
    // días. 0=lunes…6=domingo, el índice que calcula weekdayMon0() (lib/
    // date/bogota.ts), NUNCA comparado contra plan_blocks.weekday (ver
    // lib/habits/schedule.ts, isScheduledOnDate). Antes solo se usaba para
    // frequency='trabajo' (qué días corre la cola); ahora filtra en qué
    // días aparece/cuenta cualquier hábito.
    diasSemana: integer("dias_semana").array(),
    horaSugerida: text("hora_sugerida"),
    // Nombre de ícono lucide-react (ej. "Sun", "BedDouble") — null = usa
    // el default por plan_blocks.kind (nivel 1) o el genérico de subhábito
    // (ver lib/icons/habit-icons.tsx). Nunca emoji, siempre el nombre del
    // componente para poder resolverlo en el cliente sin guardar JSX.
    icon: text("icon"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    // Árbol de hábitos anidados (hasta 3 niveles): null = de primer nivel,
    // enlazado directo en plan_block_activities. Un hijo nunca se enlaza
    // ahí — se descubre subiendo esta cadena. Cascada: borrar el padre
    // borra toda su descendencia.
    parentId: uuid("parent_id").references((): AnyPgColumn => activities.id, { onDelete: "cascade" }),
    // Secundario — no hace falta que esté done para que el bloque que lo
    // enlaza quede "done" solo con los PRINCIPALES (ver
    // app/dashboard/plan/actions.ts, applyHabitToggle/applyBlockCheck); si
    // además TODOS los de primer nivel —incluidos los secundarios— quedan
    // done, el bloque también se marca done por esa otra vía.
    isOptional: boolean("is_optional").notNull().default(false),
    // Hábito "contador": meta del día (ej. 1000), su unidad (ej. "saltos")
    // y los pasos de los botones grandes +N (ej. {100,200}) — null en los
    // demás hábitos, que siguen siendo un simple hecho/no-hecho. El valor
    // de HOY vive en activity_logs.value (ya existente), comparado contra
    // esta meta para decidir "done" (ver lib/habits/counter.ts).
    targetValue: numeric("target_value", { precision: 10, scale: 2, mode: "number" }),
    unit: text("unit"),
    countSteps: integer("count_steps").array(),
    // Contenido persistente del hábito — distinto de activity_logs.notes
    // (la nota de un día puntual, "qué hiciste hoy"). Este es un texto que
    // se va afinando con el tiempo, sin fecha — ej. el guion de la rutina
    // de la mañana, escrito de a poco antes de dormir.
    notes: text("notes"),
    // Guion vinculado — para "llamarlo" desde el hábito, ej. abrir el guion
    // antes de un bloque de rutina.
    scriptId: uuid("script_id").references(() => scripts.id, {
      onDelete: "set null",
    }),
    // Recordatorio al completar: si esta activity tiene reminder_activity_id
    // Y ese destino no está done hoy, marcar esta activity como hecha abre
    // un modal con reminder_text y un botón para marcar el destino también
    // (ver applyHabitToggle). set null (no cascade) — borrar el destino no
    // debe borrar la activity que lo recuerda, solo deja de recordar nada.
    reminderActivityId: uuid("reminder_activity_id").references((): AnyPgColumn => activities.id, {
      onDelete: "set null",
    }),
    reminderText: text("reminder_text"),
    // Hábito no diario: cuántas veces por semana (lunes–domingo, Bogotá)
    // hace falta marcarlo para cumplir la semana — null = diario (el
    // comportamiento de siempre). Con esto puesto, no se le calcula racha
    // diaria ni se le exige todos los días (ver computeWeeklyStreak en
    // lib/habitos/streak.ts): se muestra "x/N esta semana" y la racha es
    // en semanas consecutivas que cumplieron la meta.
    weeklyTarget: smallint("weekly_target"),
    // Sub-hábito con una pantalla propia en vez del checkbox normal — ej.
    // "Pasar contactos del día" abre el modo "Pasar del papel" de
    // Prospección en vez de un simple ✓ (ver habit-tree-dnd.tsx). null =
    // comportamiento normal. Un solo flag genérico en vez de 30
    // comportamientos hardcodeados por nombre/id (ver NOTES.md) — el CHECK
    // se amplía si hace falta otro caso, nunca un campo nuevo por caso.
    specialAction: text("special_action"),
    // true = NO aparece solo ningún día (aunque frequency='diaria' y sin
    // dias_semana) — hace falta agregarlo a mano ese día concreto desde
    // "+ Agregar hábito de hoy" (HabitsCard), que inserta en
    // activity_day_adds. El día que se agrega cuenta como un hábito
    // normal (racha, conteo); los días que no se agrega no existe (no
    // cuenta en contra de nada). Pensado para "Gym": recurrente, pero sin
    // un patrón fijo de días.
    adHoc: boolean("ad_hoc").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    userIdx: index("activities_user_idx").on(t.userId),
    parentIdx: index("activities_parent_idx").on(t.parentId),
    reminderActivityIdx: index("activities_reminder_activity_idx").on(t.reminderActivityId),
    specialActionCheck: check(
      "activities_special_action_chk",
      sql`${t.specialAction} IS NULL OR ${t.specialAction} IN ('prospeccion_papel')`,
    ),
    frequencyCheck: check(
      "activities_frequency_chk",
      sql`${t.frequency} IN ('diaria','semanal','mensual','unica','recurrente','trabajo')`,
    ),
  }),
);

// Marca que un hábito activities.ad_hoc=true aplica ESTE día concreto —
// sin esta fila, un ad_hoc no aparece en ningún lado (ver buildDayEvents/
// page.tsx). Insertada/borrada desde "+ Agregar hábito de hoy"
// (HabitsCard) — agregar dos veces el mismo día no duplica nada (pk
// compuesta), y borrar la fila (no marcarlo "missed") es lo que lo saca
// del día sin afectar rachas futuras.
export const activityDayAdds = pgTable(
  "activity_day_adds",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.activityId, t.date] }),
    userDateIdx: index("activity_day_adds_user_date_idx").on(t.userId, t.date),
  }),
);

// Lista de una actividad "trabajo" (ej. "Contactar negocios" → un item por
// negocio a contactar; "Void Stoic: edición y guion" → un item por video).
// A diferencia de las colas de Plan, la posición NO avanza por calendario:
// avanza según cuántas veces se marcó hecha la actividad en activity_logs
// (item actual = count(activity_logs) % cantidad de items). Si un día no
// se cumple, el mismo item sigue esperando al día siguiente — no se pierde
// el turno ni hay que esperar a que la cola dé toda la vuelta. Pedido
// explícito, después de ver que las colas de Plan sí avanzan por
// calendario pase lo que pase.
export const activityQueueItems = pgTable(
  "activity_queue_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
    notes: text("notes"),
    scriptId: uuid("script_id").references(() => scripts.id, { onDelete: "set null" }),
    bookId: uuid("book_id").references(() => books.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    activityIdx: index("activity_queue_items_activity_idx").on(t.activityId, t.position),
  }),
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    value: numeric("value", { precision: 10, scale: 2, mode: "number" })
      .notNull()
      .default(1),
    // 'done' (hecho — para hábitos con meta, solo es día cumplido si además
    // value >= target_value, ver lib/habits/counter.ts), 'missed' (no lo
    // hice — cuenta como fallo de racha) o 'skipped' (lo salté — neutral,
    // excluido del día). Default 'done' porque toda fila que ya existía
    // antes de esta columna representaba un hecho real.
    status: text("status").notNull().default("done"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    activityDateIdx: index("activity_logs_activity_date_idx").on(
      t.activityId,
      t.date,
    ),
    userDateIdx: index("activity_logs_user_date_idx").on(t.userId, t.date),
    activityDateUnique: uniqueIndex("activity_logs_activity_date_unique").on(
      t.activityId,
      t.date,
    ),
    statusCheck: check(
      "activity_logs_status_chk",
      sql`${t.status} IN ('done','missed','skipped')`,
    ),
  }),
);

// Detalle opcional de una recaída de un "vicio" (frequency='recurrente')
// — NO es lo que decide el estado del día (eso sigue siendo la fila única
// de activity_logs, ✓/✗ como cualquier hábito y lo único que lee la
// racha). Un día puede tener 0, 1 o varios eventos; borrar todos los
// eventos de un día NO vuelve el día a pendiente — el estado diario solo
// cambia con los botones ✓/✗ (ver docs/2026-12-10-estados-actividad.md).
export const vicioEventos = pgTable(
  "vicio_eventos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    emociones: text("emociones").array(),
    detonante: text("detonante"),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    activityOccurredIdx: index("vicio_eventos_activity_occurred_idx").on(
      t.activityId,
      t.occurredAt,
    ),
    userIdx: index("vicio_eventos_user_idx").on(t.userId),
  }),
);
