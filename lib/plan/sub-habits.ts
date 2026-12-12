// Árbol de hábitos de un Plan, hasta 3 niveles: nivel 1 = lo enlazado en
// plan_block_activities (TODOS, incluido el que comparte nombre con el
// bloque — antes se ocultaba, ya no), nivel 2/3 = descubiertos subiendo
// activities.parent_id. Reemplaza la lógica duplicada que había en
// app/dashboard/plan/page.tsx y lib/agenda/day-events.ts.
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { activities, activityLogs } from "@/lib/db/schema/habitos";
import { planBlockActivities, planBlocks } from "@/lib/db/schema/plan";
import { isCounterDone } from "@/lib/habits/counter";
import { isScheduledOnDate } from "@/lib/habits/schedule";
import type { OccurrenceStatus } from "@/lib/agenda/day-events";

export type HabitNode = {
  activityId: string;
  name: string;
  isOptional: boolean;
  horaSugerida: string | null;
  icon: string | null;
  targetValue: number | null;
  unit: string | null;
  countSteps: number[] | null;
  weeklyTarget: number | null;
  diasSemana: number[] | null;
  // Pantalla propia en vez del checkbox normal (ej. "prospeccion_papel") —
  // ver habit-tree-dnd.tsx. null = comportamiento normal.
  specialAction: string | null;
  currentValue: number;
  done: boolean;
  // Status PROPIO del nodo (su propia fila de activity_logs, nunca el
  // cascadeado de sus hijos) — marcar ✗/⏭ en un hijo es independiente de
  // su padre/hermanos, y de ✗/⏭ nunca cuenta como "hecho" (ver `done`
  // más abajo, que sigue combinando esto con el done-por-hijos).
  status: OccurrenceStatus;
  children: HabitNode[];
};

type Row = {
  id: string;
  parentId: string | null;
  name: string;
  isOptional: boolean;
  sortOrder: number;
  horaSugerida: string | null;
  icon: string | null;
  targetValue: number | null;
  unit: string | null;
  countSteps: number[] | null;
  weeklyTarget: number | null;
  diasSemana: number[] | null;
  specialAction: string | null;
};

// sort_order ascendente, nombre como desempate — mismo criterio en los 3
// niveles.
function bySortOrder(a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
}

export async function loadHabitTreesByBlock(
  planId: string,
  userId: string,
  date: string,
): Promise<Map<string, HabitNode[]>> {
  const level1Rows = await db
    .select({
      blockId: planBlockActivities.blockId,
      id: activities.id,
      name: activities.name,
      isOptional: activities.isOptional,
      sortOrder: activities.sortOrder,
      horaSugerida: activities.horaSugerida,
      icon: activities.icon,
      targetValue: activities.targetValue,
      unit: activities.unit,
      countSteps: activities.countSteps,
      weeklyTarget: activities.weeklyTarget,
      specialAction: activities.specialAction,
      diasSemana: activities.diasSemana,
    })
    .from(planBlockActivities)
    .innerJoin(activities, eq(activities.id, planBlockActivities.activityId))
    .innerJoin(planBlocks, eq(planBlocks.id, planBlockActivities.blockId))
    .where(and(eq(planBlocks.planId, planId), eq(activities.isActive, true)));

  const level1Ids = level1Rows.map((r) => r.id);
  const level2Rows: Row[] = level1Ids.length
    ? await db
        .select({
          id: activities.id,
          parentId: activities.parentId,
          name: activities.name,
          isOptional: activities.isOptional,
          sortOrder: activities.sortOrder,
          horaSugerida: activities.horaSugerida,
          icon: activities.icon,
          targetValue: activities.targetValue,
          unit: activities.unit,
          countSteps: activities.countSteps,
          weeklyTarget: activities.weeklyTarget,
          specialAction: activities.specialAction,
          diasSemana: activities.diasSemana,
        })
        .from(activities)
        .where(and(inArray(activities.parentId, level1Ids), eq(activities.isActive, true)))
    : [];

  const level2Ids = level2Rows.map((r) => r.id);
  const level3Rows: Row[] = level2Ids.length
    ? await db
        .select({
          id: activities.id,
          parentId: activities.parentId,
          name: activities.name,
          isOptional: activities.isOptional,
          sortOrder: activities.sortOrder,
          horaSugerida: activities.horaSugerida,
          icon: activities.icon,
          targetValue: activities.targetValue,
          unit: activities.unit,
          countSteps: activities.countSteps,
          weeklyTarget: activities.weeklyTarget,
          specialAction: activities.specialAction,
          diasSemana: activities.diasSemana,
        })
        .from(activities)
        .where(and(inArray(activities.parentId, level2Ids), eq(activities.isActive, true)))
    : [];

  const allIds = [...level1Ids, ...level2Ids, ...level3Rows.map((r) => r.id)];
  const todayLogs = allIds.length
    ? await db
        .select({ activityId: activityLogs.activityId, value: activityLogs.value, status: activityLogs.status })
        .from(activityLogs)
        .where(and(eq(activityLogs.userId, userId), eq(activityLogs.date, date), inArray(activityLogs.activityId, allIds)))
    : [];
  const valueById = new Map(todayLogs.map((l) => [l.activityId, l.value]));
  // Un log 'missed'/'skipped' nunca es "hecho" para el árbol, sin importar
  // value/meta — status manda (ver docs/2026-12-10-estados-actividad.md).
  const statusById = new Map(todayLogs.map((l) => [l.activityId, l.status]));

  // activities.dias_semana: un hijo/nieto que no aplica HOY se saca del
  // árbol por completo — no se muestra y no cuenta para el done de su
  // padre (ver isScheduledOnDate). Se filtra ACÁ, antes de agrupar por
  // padre, para que ni aparezca en childrenByParent.
  const childrenByParent = new Map<string, Row[]>();
  for (const r of [...level2Rows, ...level3Rows]) {
    if (!r.parentId || !isScheduledOnDate(r.diasSemana, date)) continue;
    const list = childrenByParent.get(r.parentId) ?? [];
    list.push(r);
    childrenByParent.set(r.parentId, list);
  }
  for (const list of childrenByParent.values()) list.sort(bySortOrder);

  // done de un nodo = su propio log llega a la meta (o, sin meta, tiene
  // cualquier log ESE día), O (tiene hijos Y todos sus hijos done) — misma
  // regla en los 3 niveles. El checkbox de un padre siempre marca/desmarca
  // SU PROPIO log (toggleLogToday sobre su activityId) — nunca cascada
  // hacia los hijos; "también se puede marcar directo" es justamente ese
  // camino independiente del cómputo por hijos.
  function buildNode(r: Omit<Row, "parentId">): HabitNode {
    const childRows = childrenByParent.get(r.id) ?? [];
    const children = childRows.map(buildNode);
    const currentValue = valueById.get(r.id) ?? 0;
    const ownStatus = (statusById.get(r.id) as OccurrenceStatus | undefined) ?? "pending";
    const ownDone = ownStatus === "done" && isCounterDone(valueById.get(r.id), r.targetValue);
    // Un hijo 'skipped' sale del conteo (neutral) — no hace falta que
    // esté done para que el padre quede done por sus hijos, igual que un
    // día no programado. Si TODOS los hijos están saltados, no hay nada
    // de qué cascadear: el padre solo puede quedar done por su propio log.
    const relevantChildren = children.filter((c) => c.status !== "skipped");
    const done = ownDone || (relevantChildren.length > 0 && relevantChildren.every((c) => c.done));
    return {
      activityId: r.id,
      name: r.name,
      isOptional: r.isOptional,
      horaSugerida: r.horaSugerida,
      icon: r.icon,
      targetValue: r.targetValue,
      unit: r.unit,
      countSteps: r.countSteps,
      weeklyTarget: r.weeklyTarget,
      diasSemana: r.diasSemana,
      specialAction: r.specialAction,
      currentValue,
      done,
      status: ownStatus,
      children,
    };
  }

  const sortedLevel1Rows = [...level1Rows].filter((r) => isScheduledOnDate(r.diasSemana, date)).sort(bySortOrder);

  const byBlock = new Map<string, HabitNode[]>();
  for (const r of sortedLevel1Rows) {
    const list = byBlock.get(r.blockId) ?? [];
    list.push(buildNode(r));
    byBlock.set(r.blockId, list);
  }
  return byBlock;
}
