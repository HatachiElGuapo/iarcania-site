import { addDaysISO, mondayOfWeekISO } from "@/lib/date/bogota";
import { isScheduledOnDate } from "@/lib/habits/schedule";
import { simulateStreak, excludeTodayInProgress, type DayState, type StreakResult } from "@/lib/streak/shared";

export type { StreakResult } from "@/lib/streak/shared";

// Racha real de un hábito diario (o de un "vicio" reconvertido a sí/no,
// ver docs/2026-12-10-estados-actividad.md) — camina HACIA ADELANTE desde
// que el hábito existe (activities.createdAt) hasta hoy, vía
// lib/streak/shared.ts: mismo ❄️ gratis + 🛡️ protectores que la racha de
// Plan, pero propios de ESTE hábito (nunca se mezclan con los de otro
// hábito ni con los de Plan).
//
// diasSemana (ver lib/habits/schedule.ts): un día que no aplica es 'none'
// — no suma ni resta, ni afecta el ❄️/🛡️, igual que un día saltado.
// statusByDate viene de activity_logs.status para ese activityId — una
// fecha sin fila ahí es 'missed' (salvo que sea hoy, excluido más abajo
// por seguir en curso).
export function computeDailyStreak(
  statusByDate: Map<string, "done" | "missed" | "skipped">,
  startDateISO: string,
  todayISO: string,
  diasSemana?: number[] | null,
): StreakResult {
  if (startDateISO > todayISO) return { streak: 0, protectors: 0, best: 0 };

  const days: DayState[] = [];
  for (let cursor = startDateISO; cursor <= todayISO; cursor = addDaysISO(cursor, 1)) {
    if (!isScheduledOnDate(diasSemana, cursor)) {
      days.push("none");
      continue;
    }
    days.push(statusByDate.get(cursor) ?? "missed");
  }

  return simulateStreak(excludeTodayInProgress(days, true));
}

// Para un hábito no diario (activities.weeklyTarget, ver lib/db/schema/
// habitos.ts): cuántos días lleva marcados esta semana (lunes–domingo,
// Bogotá) y en cuántas semanas CONSECUTIVAS cumplió la meta — mismo
// criterio de "gracia" de siempre: si la semana actual todavía no llegó a
// la meta, no rompe la racha (todavía puede cumplirse, la semana no
// terminó), simplemente no cuenta y se sigue mirando hacia atrás desde la
// semana pasada. Sin ❄️/🛡️ — son conceptos de racha diaria, esta racha es
// semanal y queda fuera del alcance acordado para los protectores.
export function computeWeeklyStreak(
  logDates: string[],
  weeklyTarget: number,
  todayISO: string,
): { countThisWeek: number; streakWeeks: number } {
  const dates = new Set(logDates);
  function countInWeek(monday: string): number {
    let count = 0;
    for (let i = 0; i < 7; i++) if (dates.has(addDaysISO(monday, i))) count++;
    return count;
  }

  const thisMonday = mondayOfWeekISO(todayISO);
  const countThisWeek = countInWeek(thisMonday);

  let cursor = countThisWeek >= weeklyTarget ? thisMonday : addDaysISO(thisMonday, -7);
  let streakWeeks = 0;
  while (countInWeek(cursor) >= weeklyTarget) {
    streakWeeks++;
    cursor = addDaysISO(cursor, -7);
  }
  return { countThisWeek, streakWeeks };
}
