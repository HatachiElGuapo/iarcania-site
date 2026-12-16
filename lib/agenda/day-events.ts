// Arma la lista de eventos de un día — bloques de agenda, tareas
// agendadas/sin agendar, citas, hábitos (virtuales o materializados) y
// bloques de Plan — en un solo lugar. Usado por /dashboard/agenda (la
// grilla) y por /dashboard (Rutinas, como lista mezclada por hora): antes
// cada página tenía su propia copia de esta lógica y se desincronizaban.
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { agendaItems } from "@/lib/db/schema/agenda";
import { activities, activityLogs, activityDayAdds } from "@/lib/db/schema/habitos";
import { tasks, dailyFocus, taskTodaySkips } from "@/lib/db/schema/trabajo";
import { appointments } from "@/lib/db/schema/citas";
import { planChecks } from "@/lib/db/schema/plan";
import { CATS } from "@/lib/constants/cats";
import { catInfo } from "@/components/ui/category";
import { findPlanPersonForUser, loadPlanContextById, toPlanData } from "@/lib/plan/load";
import { resolvePlan } from "@/lib/plan/resolve";
import { kindInfo } from "@/lib/plan/kinds";
import { loadHabitTreesByBlock, type HabitNode } from "@/lib/plan/sub-habits";
import { getPlanExtrasByBlock, type PlanExtra } from "@/lib/plan/extras";
import { addDaysISO, todayISO } from "@/lib/date/bogota";
import { isScheduledOnDate } from "@/lib/habits/schedule";
import { isCounterDone } from "@/lib/habits/counter";
import { resolveHabitDisplayName } from "@/lib/habits/contact-rotation";

// Estado de la ocurrencia de HOY (ver docs/2026-12-10-estados-actividad.md):
// 'pending' (default) | 'done' | 'missed' (no lo hice, cuenta como fallo de
// racha/cumplimiento) | 'skipped' (lo salté, neutral — sale del conteo del
// día). `done` se mantiene como booleano derivado (`status === 'done'`)
// para no romper los componentes existentes que ya lo leen.
export type OccurrenceStatus = "pending" | "done" | "missed" | "skipped";

export type AgendaEvent = {
  key: string;
  kind: "block" | "habit" | "plan";
  refId: string; // agenda_items.id (block) | activities.id (habit) | plan_blocks.id (plan) — identifica ESTE horario
  itemType: string; // task | nota | cita | habito | habit | plan
  // El id de la cosa real detrás del bloque — tasks.id / appointments.id /
  // activities.id según itemType — para poder marcarla (distinto de refId,
  // que es el id del AGENDAMIENTO, no de la tarea/cita/hábito en sí). null
  // para nota y plan (plan se marca con refId + setCheck, no un itemId).
  itemId: string | null;
  start: number; // minutos desde 00:00
  duration: number;
  title: string;
  accent: string; // hex
  icon: string;
  badge: string;
  done: boolean;
  status: OccurrenceStatus;
  autoTime: boolean; // hábito sin hora fija
  editHref: string | null;
  // Árbol de hábitos de primer nivel enlazados al bloque (y sus hijos/
  // nietos) — TODOS, incluido el que comparte nombre con el bloque. Cada
  // uno se marca aparte con su propio toggle (toggleLogToday), independiente
  // del check del bloque principal.
  habitChecks?: HabitNode[];
  // "Extras de hoy" del bloque — tasks sueltas enlazadas vía
  // tasks.plan_block_id (ver lib/plan/extras.ts), solo para kind="plan".
  extras?: PlanExtra[];
  // plan_blocks.kind crudo (solo kind="plan") — para pintar el ícono de
  // línea por defecto (ver lib/icons/habit-icons.tsx, BlockIcon). `icon`
  // ya trae el emoji viejo para el resto de los kinds, sin tocar.
  planKind?: string | null;
  // Horario flexible (ej. Almuerzo, ver plan_blocks.flexible) — no vence a
  // su propia hora de fin, se muestra "cuando lo hagas" en vez de una hora
  // fija (day-event-row.tsx/mobile-day-row.tsx).
  flexible?: boolean;
  // true = al marcar ✗ este bloque hay que pedir motivo obligatorio antes
  // de guardar (ver plan_blocks.pide_motivo, MissedWithNoteDialog). Solo
  // kind="plan".
  pideMotivo?: boolean;
  // Valor actual de plan_blocks.marca_secundarios — para el interruptor
  // "Al completar, marcar sus secundarios" del menú ⋯ (block-menu.tsx).
  // Solo kind="plan".
  marcaSecundarios?: boolean;
  // plan_checks.note del día mostrado — motivo guardado al marcar ✗ (o
  // nota libre) para pintarlo debajo del bloque. Solo kind="plan".
  note?: string | null;
  // Override del final mostrado (ej. "24:00" en vez de "00:00" para un
  // bloque sin end que llega hasta la medianoche) — no cambia `duration`.
  endLabel?: string;
  // Solo bloques de Plan con cola: true = este texto es una proyección
  // (cursor+1, +2… — ver resolve.ts), no la posición real todavía. Pasa
  // al navegar a días futuros en Agenda.
  projected?: boolean;
  // Hábito contador (activities.target_value, ver lib/habits/counter.ts) —
  // solo para itemType="habit"/"habito" de primer nivel (virtual o
  // materializado). null/undefined en un hábito simple hecho/no-hecho; los
  // de un árbol de Plan ya traen lo mismo adentro de habitChecks.
  targetValue?: number | null;
  unit?: string | null;
  countSteps?: number[] | null;
  currentValue?: number;
};

const TYPE_META: Record<string, { icon: string; label: string; accent: string }> = {
  task: { icon: "✅", label: "Tarea", accent: "#8B5CF6" },
  cita: { icon: "📞", label: "Cita", accent: "#E8A33D" },
  nota: { icon: "📝", label: "Nota", accent: "#5DCAA5" },
  habito: { icon: "🔁", label: "Hábito", accent: CATS.habitos.color },
};

export const DAY_START = 0;
export const DAY_END = 24 * 60;
const HABIT_DURATION = 20;
const HABIT_FALLBACK_START = 6 * 60;
// Tarea con dueDate = hoy pero sin agendar como bloque real (agenda_items):
// antes solo aparecía en "Sin agendar", nunca en "Mi día"/Tu día — crearla
// con fecha (y a veces hora) se sentía como que no pasaba nada, porque la
// lista mezclada solo leía agenda_items, no tasks.due_date. Se pinta igual
// que un hábito sin materializar: a su hora si la puso, si no a un horario
// por defecto — DISTINTO al de los hábitos (mediodía en vez de la mañana)
// para que no se apilen en el mismo instante.
const TASK_DURATION = 30;
const TASK_FALLBACK_START = 12 * 60;

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export type DayEventsResult = {
  events: AgendaEvent[];
  agendaItemsRaw: (typeof agendaItems.$inferSelect)[];
  pendingTasks: { id: string; title: string; category: string | null }[];
  backlog: { id: string; title: string; category: string | null }[];
  citasPendientes: { id: string; title: string; datetime: Date }[];
  freeMinutes: number;
  totalScheduled: number;
  occupancy: { key: string; label: string; color: string; minutes: number }[];
};

// Bloques de Plan resueltos para UNA persona del plan (`personId`) en
// `date`, con sus árboles de sub-hábitos y extras — extraído de
// buildDayEvents para reusarlo también desde /dashboard/persona/[id]
// (ver app/dashboard/persona/[id]/page.tsx), que pinta el día de OTRA
// persona del plan (ej. Diana) con la misma lógica que "Tu día". Las
// actividades/tareas enlazadas (loadHabitTreesByBlock, getPlanExtrasByBlock)
// se filtran por `viewerUserId` a propósito: Diana no tiene cuenta propia,
// sus hábitos y tareas viven bajo el user_id de quien administra el plan.
export async function buildPlanBlockEvents(
  planCtx: Awaited<ReturnType<typeof loadPlanContextById>>,
  personId: string,
  date: string,
  viewerUserId: string,
): Promise<{ events: AgendaEvent[]; linkedActivityIds: Set<string> }> {
  const yesterday = addDaysISO(date, -1);
  // `today` real (no la `date` que se esté viendo) separa pasado de
  // proyección — ver comentario en resolve.ts. Si `date` es futura (se
  // navegó adelante en Agenda), sus items se ven proyectados
  // (cursor+1, +2…); si `date` es pasada, todo queda congelado en la
  // posición real (nada que proyectar hacia atrás).
  const resolvedRange = resolvePlan(toPlanData(planCtx), yesterday, date, todayISO());
  const todayResolved = resolvedRange.find((d) => d.date === date) ?? null;
  const before = resolvedRange.find((d) => d.date === yesterday) ?? null;
  const todaysBlocks = todayResolved?.blocksByPerson[personId] ?? [];
  // Bloque abierto (sin end_time) O que cruza medianoche con end_time
  // explícito menor al start_time (ej. Dormir 21:00–04:40) — ambos se
  // "cargan" en la vista de hoy.
  const carryBlocks = (before?.blocksByPerson[personId] ?? []).filter((b) => !b.endTime || b.endTime < b.startTime);

  // Árbol de hábitos por bloque (hasta 3 niveles) — uno resuelto para HOY
  // y otro para AYER (los bloques "carry" que cruzan medianoche necesitan
  // el estado de done de ayer, no el de hoy).
  const [habitTreesToday, habitTreesYesterday, extrasToday, extrasYesterday] = await Promise.all([
    loadHabitTreesByBlock(planCtx.plan.id, viewerUserId, date),
    loadHabitTreesByBlock(planCtx.plan.id, viewerUserId, yesterday),
    getPlanExtrasByBlock(viewerUserId, date),
    getPlanExtrasByBlock(viewerUserId, yesterday),
  ]);
  const linkedActivityIds = new Set(
    [...habitTreesToday.values()].flatMap((nodes) => nodes.map((n) => n.activityId)),
  );

  const planChecksRows = await db
    .select({ blockId: planChecks.blockId, date: planChecks.date, status: planChecks.status, note: planChecks.note })
    .from(planChecks)
    .where(and(eq(planChecks.planId, planCtx.plan.id), inArray(planChecks.date, [date, yesterday])));
  const planCheckByKey = new Map(planChecksRows.map((c) => [`${c.date}:${c.blockId}`, c.status]));
  const planNoteByKey = new Map(planChecksRows.map((c) => [`${c.date}:${c.blockId}`, c.note]));

  const firstBlockStart = todaysBlocks.length ? Math.min(...todaysBlocks.map((b) => toMinutes(b.startTime))) : DAY_END;

  const carryEvents: AgendaEvent[] = carryBlocks.map((b) => {
    const info = kindInfo(b.kind);
    // Abierto (sin end_time): se extiende hasta el primer bloque de hoy
    // (o 24:00 si no hay ninguno). Con end_time explícito que cruza
    // medianoche: termina a esa hora exacta, no en firstBlockStart.
    const endMinutes = b.endTime ? toMinutes(b.endTime) : firstBlockStart;
    return {
      key: `plan-carry-${b.blockId}`,
      kind: "plan",
      refId: b.blockId,
      itemType: "plan",
      itemId: null,
      start: 0,
      duration: Math.max(1, endMinutes),
      title: b.text,
      accent: info.color,
      icon: info.icon,
      badge: info.label,
      done: planCheckByKey.get(`${yesterday}:${b.blockId}`) === "done",
      status: (planCheckByKey.get(`${yesterday}:${b.blockId}`) as OccurrenceStatus | undefined) ?? "pending",
      autoTime: false,
      editHref: `/dashboard?date=${yesterday}`,
      // Árbol completo, principales Y secundarios — un secundario se
      // marca igual (✓/contador normal) estando acá o en el panel
      // "Secundarios" del dashboard, mismo activity_log de los dos
      // lados; solo cambia que HabitTreeDnd le pinta "· secundario" al
      // lado del nombre (ver node.isOptional ahí). Antes se filtraban
      // con splitPrincipalSecondary y un bloque con TODOS sus hábitos
      // secundarios (ej. "Leer", solo "Leer 5 hojas") se veía vacío.
      habitChecks: habitTreesYesterday.get(b.blockId) ?? [],
      extras: extrasYesterday.get(b.blockId) ?? [],
      planKind: b.kind,
      flexible: b.flexible,
      pideMotivo: b.pideMotivo,
      marcaSecundarios: b.marcaSecundarios,
      note: planNoteByKey.get(`${yesterday}:${b.blockId}`),
    };
  });

  const todayEvents: AgendaEvent[] = todaysBlocks.map((b) => {
    const info = kindInfo(b.kind);
    const start = toMinutes(b.startTime);
    const endMinutes = b.endTime ? toMinutes(b.endTime) : DAY_END;
    return {
      key: `plan-${b.blockId}`,
      kind: "plan",
      refId: b.blockId,
      itemType: "plan",
      itemId: null,
      start,
      duration: Math.max(1, endMinutes - start),
      title: b.text,
      accent: info.color,
      icon: info.icon,
      badge: info.label,
      done: planCheckByKey.get(`${date}:${b.blockId}`) === "done",
      status: (planCheckByKey.get(`${date}:${b.blockId}`) as OccurrenceStatus | undefined) ?? "pending",
      autoTime: false,
      editHref: `/dashboard?date=${date}`,
      // Ver comentario igual en carryEvents — árbol completo.
      habitChecks: habitTreesToday.get(b.blockId) ?? [],
      extras: extrasToday.get(b.blockId) ?? [],
      planKind: b.kind,
      endLabel: b.endTime ? undefined : "24:00",
      projected: b.isProjected,
      flexible: b.flexible,
      pideMotivo: b.pideMotivo,
      marcaSecundarios: b.marcaSecundarios,
      note: planNoteByKey.get(`${date}:${b.blockId}`),
    };
  });

  return { events: [...carryEvents, ...todayEvents], linkedActivityIds };
}

export async function buildDayEvents(userId: string, date: string): Promise<DayEventsResult> {
  const [blocks, allTasks, citas, dailyHabits, habitLogs, focusRows, dayAddRows] = await Promise.all([
    db
      .select()
      .from(agendaItems)
      .where(and(eq(agendaItems.userId, userId), eq(agendaItems.date, date)))
      .orderBy(agendaItems.blockTime),
    // Incluye completadas (no solo pendientes): un bloque de agenda de una
    // tarea ya marcada hecha necesita su título y su estado igual — si acá
    // se filtraran, blockEvents perdería el título (queda "(sin título)") y
    // el check de "hecho" nunca se vería en la lista.
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        category: tasks.category,
        status: tasks.status,
        dueDate: tasks.dueDate,
        timeDue: tasks.timeDue,
        timeEnd: tasks.timeEnd,
        planBlockId: tasks.planBlockId,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), ne(tasks.status, "archivada")))
      .orderBy(tasks.title),
    db
      .select({ id: appointments.id, title: appointments.title, datetime: appointments.datetime })
      .from(appointments)
      .where(and(eq(appointments.userId, userId), eq(appointments.status, "pendiente"))),
    db
      .select({
        id: activities.id,
        name: activities.name,
        horaSugerida: activities.horaSugerida,
        diasSemana: activities.diasSemana,
        targetValue: activities.targetValue,
        unit: activities.unit,
        countSteps: activities.countSteps,
        adHoc: activities.adHoc,
      })
      .from(activities)
      .where(
        and(
          eq(activities.userId, userId),
          eq(activities.isActive, true),
          eq(activities.frequency, "diaria"),
          isNull(activities.parentId),
          // weeklyTarget (hábito no diario, ver lib/db/schema/habitos.ts):
          // no es "pendiente de hoy" — no se le dibuja como item virtual de
          // Tu día, se marca desde la tarjeta de Hábitos cuando toque.
          isNull(activities.weeklyTarget),
        ),
      ),
    db
      .select({ activityId: activityLogs.activityId, value: activityLogs.value, status: activityLogs.status })
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, userId), eq(activityLogs.date, date))),
    // Las "3 acciones" de ESTE día (daily_focus, list_type='hoy') se ven
    // solo en TodayFocusList (page.tsx) — se excluyen de la lista general
    // de tasks acá y, por lo tanto, también de la grilla de Agenda (que
    // lee `events` de esta misma función), para que no salgan repetidas.
    db
      .select({ taskId: dailyFocus.taskId })
      .from(dailyFocus)
      .where(and(eq(dailyFocus.userId, userId), eq(dailyFocus.date, date), eq(dailyFocus.listType, "hoy"))),
    // Hábitos ad_hoc (ej. "Gym") agregados a ESTE día concreto — ver
    // activities.adHoc más arriba y "+ Agregar hábito de hoy" (HabitsCard).
    db
      .select({ activityId: activityDayAdds.activityId })
      .from(activityDayAdds)
      .where(and(eq(activityDayAdds.userId, userId), eq(activityDayAdds.date, date))),
  ]);
  const focusTaskIds = new Set(focusRows.map((f) => f.taskId));
  const addedTodayIds = new Set(dayAddRows.map((r) => r.activityId));

  const taskSkipRows = await db
    .select({ taskId: taskTodaySkips.taskId })
    .from(taskTodaySkips)
    .where(and(eq(taskTodaySkips.userId, userId), eq(taskTodaySkips.date, date)));
  const skippedTaskIds = new Set(taskSkipRows.map((r) => r.taskId));

  const doneHabitIds = new Set(habitLogs.filter((l) => l.status === "done").map((l) => l.activityId));
  const valueByHabit = new Map(habitLogs.map((l) => [l.activityId, l.value]));
  const habitStatusById = new Map(habitLogs.map((l) => [l.activityId, l.status as OccurrenceStatus]));

  // Estado de ocurrencia de un hábito simple hecho/no-hecho (sin meta): el
  // status guardado en activity_logs si hay fila, 'pending' si no.
  function habitOccurrenceStatus(activityId: string): OccurrenceStatus {
    return habitStatusById.get(activityId) ?? "pending";
  }
  // Un task.status solo conoce 'completada' — "Hoy no" (⏭) vive aparte en
  // task_today_skips, nunca toca tasks.status (ver docs/2026-12-10-estados-
  // actividad.md). No hay 'missed' para tareas, solo pending/done/skipped.
  function taskOccurrenceStatus(taskId: string, isDone: boolean): OccurrenceStatus {
    if (isDone) return "done";
    return skippedTaskIds.has(taskId) ? "skipped" : "pending";
  }

  // Bloques resueltos de Plan para la columna de este usuario (si tiene una
  // en algún plan). Un bloque puede tener uno o más hábitos enlazados
  // (plan_block_activities); esos hábitos NO se pintan aparte más abajo
  // (virtuales ni materializados). Un bloque con end null (ej. Dormir) sigue
  // hasta el primer bloque de HOY (o hasta las 24:00 si no hay ninguno) y
  // además aparece como "cola" de 00:00 al primer bloque de hoy si el
  // bloque abierto es el de AYER — dos tramos del mismo bloque, no uno
  // duplicado.
  const yesterday = addDaysISO(date, -1);
  const planPerson = await findPlanPersonForUser(userId);
  let planBlockEvents: AgendaEvent[] = [];
  let linkedActivityIds = new Set<string>();
  if (planPerson) {
    const planCtx = await loadPlanContextById(planPerson.planId);
    const built = await buildPlanBlockEvents(planCtx, planPerson.personId, date, userId);
    planBlockEvents = built.events;
    linkedActivityIds = built.linkedActivityIds;
  }

  const taskById = new Map(allTasks.map((t) => [t.id, t]));
  const citaTitleById = new Map(citas.map((c) => [c.id, c.title]));
  const habitNameById = new Map(dailyHabits.map((h) => [h.id, h.name]));
  const habitInfoById = new Map(dailyHabits.map((h) => [h.id, h]));
  const scheduledTaskIds = new Set(blocks.filter((b) => b.itemType === "task" && b.itemId).map((b) => b.itemId));
  const pendingTasks = allTasks.filter((t) => t.status !== "completada");
  const backlog = pendingTasks.filter((t) => !scheduledTaskIds.has(t.id));

  // Tareas con vencimiento HOY que todavía no tienen un bloque real — se
  // pintan igual que un hábito sin materializar (ver TASK_FALLBACK_START):
  // a su hora si la tiene, si no a un horario por defecto. Sin esto,
  // ponerle fecha (y hasta hora) a una tarea nueva no la hacía aparecer en
  // "Mi día" — solo quedaba en "Sin agendar".
  let taskCursor = TASK_FALLBACK_START;
  const dueTodayTasks = allTasks
    // Las "extras de hoy" de un bloque de Plan (plan_block_id) no van
    // sueltas acá — se pintan adentro de su bloque (ver planBlockEvents).
    // Las de daily_focus tampoco — se ven solo en "Hoy" (ver focusTaskIds).
    .filter((t) => t.dueDate === date && !scheduledTaskIds.has(t.id) && !t.planBlockId && !focusTaskIds.has(t.id))
    .map((t) => {
      const hasTime = !!t.timeDue && /^\d{1,2}:\d{2}$/.test(t.timeDue);
      const start = hasTime ? toMinutes(t.timeDue as string) : taskCursor;
      if (!hasTime) taskCursor += TASK_DURATION;
      const duration = hasTime && t.timeEnd ? Math.max(1, toMinutes(t.timeEnd) - toMinutes(t.timeDue as string)) : TASK_DURATION;
      return { ...t, start, duration, autoTime: !hasTime };
    });

  // Hábitos ya materializados como bloque real para este día: no se dibuja su
  // versión virtual. Los enlazados a un bloque de Plan tampoco — se pintan
  // ahí, no aparte.
  const overriddenHabitIds = new Set(
    blocks.filter((b) => b.itemType === "habito" && b.itemId).map((b) => b.itemId as string),
  );
  // exclude_from_agenda (n8n, "MCP Claude Hatachi") escribe una fila
  // item_type='excluido' acá para hábitos SUELTOS (no enlazados a un
  // bloque del Plan — esos usan plan_overrides.removed, ver
  // move_activity_for_day) — se usa para sacar el hábito de este día sin
  // desactivarlo. No se renderiza como bloque (ver blockEvents más abajo).
  const excludedHabitIds = new Set(
    blocks.filter((b) => b.itemType === "excluido" && b.itemId).map((b) => b.itemId as string),
  );

  let habitCursor = HABIT_FALLBACK_START;
  const virtualHabits = dailyHabits
    .filter(
      (h) =>
        !overriddenHabitIds.has(h.id) &&
        !linkedActivityIds.has(h.id) &&
        !excludedHabitIds.has(h.id) &&
        (!h.adHoc || addedTodayIds.has(h.id)) &&
        isScheduledOnDate(h.diasSemana, date),
    )
    .map((h) => {
      const hasTime = !!h.horaSugerida && /^\d{1,2}:\d{2}$/.test(h.horaSugerida);
      const start = hasTime ? toMinutes(h.horaSugerida as string) : habitCursor;
      if (!hasTime) habitCursor += HABIT_DURATION;
      const currentValue = valueByHabit.get(h.id) ?? 0;
      const status = habitStatusFor(h.id, h.targetValue, currentValue);
      return {
        id: h.id,
        name: resolveHabitDisplayName(h.name, date),
        start,
        autoTime: !hasTime,
        done: status === "done",
        status,
        targetValue: h.targetValue,
        unit: h.unit,
        countSteps: h.countSteps,
        currentValue,
      };
    });

  // Estado de ocurrencia de un hábito (virtual o materializado): con meta
  // (target_value), 'done' exige ADEMÁS llegar a la meta — un
  // status='done' con value < target es progreso parcial, no día
  // cumplido (ver lib/habits/counter.ts). missed/skipped explícitos
  // (escritos por las nuevas acciones ✗/⏭) valen igual con o sin meta.
  function habitStatusFor(activityId: string, targetValue: number | null, currentValue: number): OccurrenceStatus {
    const rowStatus = habitOccurrenceStatus(activityId);
    if (rowStatus !== "done") return rowStatus;
    if (targetValue != null) return isCounterDone(currentValue, targetValue) ? "done" : "pending";
    return "done";
  }

  // Un hábito "habito" materializado como bloque real puede tener meta
  // (target_value) igual que uno virtual — done depende de llegar a la
  // meta, no de la mera existencia del log (ver isCounterDone).
  function isHabitDone(activityId: string): boolean {
    const info = habitInfoById.get(activityId);
    return habitStatusFor(activityId, info?.targetValue ?? null, valueByHabit.get(activityId) ?? 0) === "done";
  }
  function habitStatusForBlock(activityId: string): OccurrenceStatus {
    const info = habitInfoById.get(activityId);
    return habitStatusFor(activityId, info?.targetValue ?? null, valueByHabit.get(activityId) ?? 0);
  }
  function habitCounterFields(activityId: string) {
    const info = habitInfoById.get(activityId);
    if (!info) return {};
    return {
      targetValue: info.targetValue,
      unit: info.unit,
      countSteps: info.countSteps,
      currentValue: valueByHabit.get(activityId) ?? 0,
    };
  }

  const blockEvents: AgendaEvent[] = blocks
    // La fila 'excluido' es una marca para esconder OTRO hábito (ver
    // excludedHabitIds arriba) — no es, ella misma, nada que mostrar.
    .filter((b) => b.itemType !== "excluido")
    .filter((b) => !(b.itemType === "habito" && b.itemId && linkedActivityIds.has(b.itemId)))
    .filter((b) => !(b.itemType === "task" && b.itemId && focusTaskIds.has(b.itemId)))
    .map((b) => {
      const meta = TYPE_META[b.itemType] ?? TYPE_META.nota;
      const title =
        b.itemType === "cita"
          ? citaTitleById.get(b.itemId ?? "") ?? b.notes ?? "(sin título)"
          : b.itemType === "task"
            ? taskById.get(b.itemId ?? "")?.title ?? b.notes ?? "(sin título)"
            : b.itemType === "habito"
              ? habitNameById.get(b.itemId ?? "") ?? b.notes ?? "Hábito"
              : b.notes ?? "(sin título)";
      return {
        key: `block-${b.id}`,
        kind: "block" as const,
        refId: b.id,
        itemType: b.itemType,
        itemId: b.itemId,
        start: toMinutes(b.blockTime),
        duration: b.duration,
        title,
        accent: meta.accent,
        icon: meta.icon,
        badge: meta.label,
        done:
          b.itemType === "habito" && b.itemId
            ? isHabitDone(b.itemId)
            : b.itemType === "task" && b.itemId
              ? taskById.get(b.itemId)?.status === "completada"
              : false,
        status:
          b.itemType === "habito" && b.itemId
            ? habitStatusForBlock(b.itemId)
            : b.itemType === "task" && b.itemId
              ? taskOccurrenceStatus(b.itemId, taskById.get(b.itemId)?.status === "completada")
              : "pending",
        autoTime: false,
        editHref: `/dashboard/agenda?date=${date}&edit=${b.id}`,
        ...(b.itemType === "habito" && b.itemId ? habitCounterFields(b.itemId) : {}),
      };
    });

  const habitEvents: AgendaEvent[] = virtualHabits.map((h) => ({
    key: `habit-${h.id}`,
    kind: "habit",
    refId: h.id,
    itemType: "habit",
    itemId: h.id,
    start: h.start,
    duration: HABIT_DURATION,
    title: h.name,
    accent: CATS.habitos.color,
    icon: "🔁",
    badge: h.autoTime ? "Hábito · sin hora" : "Hábito",
    done: h.done,
    status: h.status,
    autoTime: h.autoTime,
    editHref: null,
    targetValue: h.targetValue,
    unit: h.unit,
    countSteps: h.countSteps,
    currentValue: h.currentValue,
  }));

  const taskEvents: AgendaEvent[] = dueTodayTasks.map((t) => ({
    key: `task-${t.id}`,
    kind: "block",
    refId: t.id,
    itemType: "task",
    itemId: t.id,
    start: t.start,
    duration: t.duration,
    title: t.title,
    accent: t.category ? catInfo(t.category).color : TYPE_META.task.accent,
    icon: TYPE_META.task.icon,
    badge: t.autoTime ? "Tarea · sin hora" : "Tarea",
    done: t.status === "completada",
    status: taskOccurrenceStatus(t.id, t.status === "completada"),
    autoTime: t.autoTime,
    editHref: `/dashboard/agenda?date=${date}&pre=${t.id}#agregar-bloque`,
  }));

  const events = [...blockEvents, ...habitEvents, ...planBlockEvents, ...taskEvents];

  const habitMinutes = habitEvents.reduce((sum, h) => sum + h.duration, 0);
  const planMinutes = planBlockEvents.reduce((sum, b) => sum + b.duration, 0);
  const taskMinutes = taskEvents.reduce((sum, t) => sum + t.duration, 0);
  const totalScheduled = blocks.reduce((sum, b) => sum + b.duration, 0) + habitMinutes + planMinutes + taskMinutes;
  const freeMinutes = Math.max(0, DAY_END - DAY_START - totalScheduled);

  const occByKey = new Map<string, { label: string; color: string; minutes: number }>();
  const bump = (key: string, label: string, color: string, minutes: number) => {
    const ex = occByKey.get(key);
    if (ex) ex.minutes += minutes;
    else occByKey.set(key, { label, color, minutes });
  };
  for (const b of blocks) {
    if (b.itemType === "task") {
      const t = b.itemId ? taskById.get(b.itemId) : undefined;
      const c = t?.category ? catInfo(t.category) : null;
      bump(t?.category ?? "sin-categoria", c?.label ?? "Sin categoría", c?.color ?? "#5A5870", b.duration);
    } else if (b.itemType === "cita") {
      bump("cita", "Citas", TYPE_META.cita.accent, b.duration);
    } else if (b.itemType === "habito") {
      bump("habitos", "Hábitos", CATS.habitos.color, b.duration);
    } else {
      bump("nota", "Notas", TYPE_META.nota.accent, b.duration);
    }
  }
  if (habitMinutes > 0) bump("habitos", "Hábitos", CATS.habitos.color, habitMinutes);
  for (const p of planBlockEvents) bump(`plan-${p.badge}`, `Plan · ${p.badge}`, p.accent, p.duration);
  for (const t of dueTodayTasks) {
    const c = t.category ? catInfo(t.category) : null;
    bump(t.category ?? "sin-categoria", c?.label ?? "Sin categoría", c?.color ?? "#5A5870", t.duration);
  }
  const occupancy = [...occByKey.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.minutes - a.minutes);

  return {
    events,
    agendaItemsRaw: blocks,
    pendingTasks,
    backlog,
    citasPendientes: citas,
    freeMinutes,
    totalScheduled,
    occupancy,
  };
}
