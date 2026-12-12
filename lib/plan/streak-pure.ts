// Lógica PURA de la racha de Plan — separada de streak.ts porque ese
// archivo importa lib/db/client.ts (conexión real) para getStreakForPerson,
// y este módulo necesita poder probarse (lib/plan/streak.test.ts) y
// usarse desde el cliente sin arrastrar esa conexión — mismo motivo que
// lib/plan/secondary-bands.ts.
//
// La mecánica de racha/protectores en sí vive en lib/streak/shared.ts,
// compartida con los hábitos (lib/habitos/streak.ts) — este archivo solo
// resuelve "qué le pasó a Plan cada día" (DayState) a partir de los
// plan_checks reales, y se la pasa.
import type { ResolvedDay } from "./resolve";
import { todayISO } from "@/lib/date/bogota";
import {
  simulateStreak,
  excludeTodayInProgress as sharedExcludeTodayInProgress,
  type DayState,
  type StreakResult,
} from "@/lib/streak/shared";

export type { DayState, StreakResult } from "@/lib/streak/shared";
export { simulateStreak };

// Para cada día resuelto: 'none' si no tuvo ningún bloque is_minimum ese
// weekday, o si TODOS los que tuvo quedaron 'skipped' (saltar el único
// mínimo del día es tan neutral como no tener mínimos). Si queda algún
// mínimo relevante (no saltado), 'done' solo si TODOS esos quedaron en
// status='done'; si no, 'missed' — sin importar si fue por ausencia de
// plan_check o por un 'missed' explícito, ambos son el mismo fallo.
//
// `resolved` ya viene filtrado por resolvePlan (weekday === weekdayMon0 y
// createdAt <= fecha), así que acá nunca se mira "todos los bloques del
// plan", solo los que resolvePlan ya decidió que aplican ESE día.
// `statusByKey` se busca por `${fecha}:${blockId}` del bloque RESUELTO
// para ese día — un plan_check viejo colgado en un bloque de otro weekday
// nunca entra en esta llave.
export function deriveDayStates(
  resolved: ResolvedDay[],
  personId: string,
  statusByKey: Map<string, "done" | "missed" | "skipped">,
): DayState[] {
  return resolved.map((day) => {
    const minimums = (day.blocksByPerson[personId] ?? []).filter((b) => b.isMinimum);
    const relevant = minimums.filter((b) => statusByKey.get(`${day.date}:${b.blockId}`) !== "skipped");
    if (relevant.length === 0) return "none";
    const allDone = relevant.every((b) => statusByKey.get(`${day.date}:${b.blockId}`) === "done");
    return allDone ? "done" : "missed";
  });
}

// Wrapper de conveniencia sobre excludeTodayInProgress del módulo
// compartido — conserva la firma anterior (fecha, no boolean) para no
// tocar todos los call sites existentes.
export function excludeTodayInProgress(
  days: DayState[],
  uptoDate: string,
  today: string = todayISO(),
): DayState[] {
  return sharedExcludeTodayInProgress(days, uptoDate === today);
}
