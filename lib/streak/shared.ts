// Racha compartida por hábitos (lib/habitos/streak.ts, incluidos los
// "vicios" sí/no) y por Plan (lib/plan/streak-pure.ts) — misma mecánica de
// protectores para los dos, pero cada racha mantiene su propio estado
// (streak/protectors/best): fallar un hábito nunca toca la racha ni los
// protectores de otro hábito, ni la del Plan.
//
// Reglas (confirmadas con el usuario, estilo Duolingo):
//  - 'done' hace avanzar la racha y recarga el "día de gracia" (❄️ gratis).
//  - El primer día fallado ('missed') desde la última recarga (un 'done',
//    o el arranque de la simulación) es gratis: no rompe la racha, no
//    suma, pero sí reinicia el contador de días buenos consecutivos
//    (goodRun) — el ❄️ es automático, nunca gasta protector.
//  - Cada fallo consecutivo ADICIONAL (2do, 3ro...) gasta 1 protector si
//    hay disponible (máx. 2 acumulados); sin protector, la racha se rompe
//    a 0 — y el ❄️ gratis vuelve a estar disponible desde ahí.
//  - 'skipped' y 'none' (día que no aplica — sin mínimos ese weekday, o
//    fuera de los días programados del hábito) son neutrales: no suman,
//    no cuentan como fallo, y NO cortan la secuencia de fallos
//    consecutivos (fallo-saltado-fallo = 2 fallos seguidos a todos los
//    efectos del ❄️/🛡️, igual que fallo-fallo).
//  - Cada 3 días buenos consecutivos otorga 1 protector (tope 2). Un
//    fallo (incluso el gratis) reinicia goodRun a 0; uno saltado no lo
//    reinicia ni lo suma.
export type DayState = "done" | "missed" | "skipped" | "none";

export type StreakResult = { streak: number; protectors: number; best: number };

export function simulateStreak(days: DayState[]): StreakResult {
  let streak = 0;
  let protectors = 0;
  let goodRun = 0;
  let best = 0;
  let freezeAvailable = true;

  for (const day of days) {
    if (day === "none" || day === "skipped") continue;

    if (day === "done") {
      streak++;
      if (streak > best) best = streak;
      goodRun++;
      freezeAvailable = true;
      if (goodRun >= 3) {
        protectors = Math.min(2, protectors + 1);
        goodRun = 0;
      }
      continue;
    }

    // day === "missed"
    goodRun = 0;
    if (freezeAvailable) {
      freezeAvailable = false;
    } else if (protectors > 0) {
      protectors--;
    } else {
      streak = 0;
      freezeAvailable = true;
    }
  }

  return { streak, protectors, best };
}

// El último día, si es HOY de verdad y todavía no se resolvió, no cuenta
// como fallo — sigue en curso, puede cumplirse más tarde. Se aplica ANTES
// de simulateStreak: convierte el último elemento a 'none' si corresponde,
// sin tocar nada más de la secuencia (a diferencia de un fallo real, este
// no consume el ❄️ gratis ni pide protector).
export function excludeTodayInProgress(days: DayState[], isLastDayToday: boolean): DayState[] {
  if (days.length === 0 || !isLastDayToday) return days;
  const last = days[days.length - 1];
  if (last !== "missed") return days;
  return [...days.slice(0, -1), "none"];
}
