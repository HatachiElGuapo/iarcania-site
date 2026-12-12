// Cálculos puros de Prospección — separados de page.tsx para poder
// probarlos sin montar la página. Sin acceso a base de datos acá.
import type { prospectVisits } from "@/lib/db/schema/prospeccion";

export type Visit = typeof prospectVisits.$inferSelect;

export type DayMetrics = {
  visitados: number; // hable=true
  pregunte: number; // pregunto_molestia=true
  ofreci: number; // ofrecio_servicio=true
  no: number; // resultado='no'
  total: number; // negocios registrados ese día
};

export function dayMetrics(visits: Visit[]): DayMetrics {
  return {
    visitados: visits.filter((v) => v.hable).length,
    pregunte: visits.filter((v) => v.preguntoMolestia).length,
    ofreci: visits.filter((v) => v.ofreciServicio).length,
    no: visits.filter((v) => v.resultado === "no").length,
    total: visits.length,
  };
}

// Último umbral de premio alcanzado (el mayor premio <= visitados) — null
// si no se alcanzó ninguno. `premios` no necesita venir ordenado.
export function premioAlcanzado(visitados: number, premios: number[]): number | null {
  const alcanzados = premios.filter((p) => visitados >= p);
  return alcanzados.length ? Math.max(...alcanzados) : null;
}

export type WeekDayTotals = DayMetrics & {
  date: string;
  zonas: string[];
  premio: number | null;
};

export function weekDayTotals(date: string, visits: Visit[], premios: number[]): WeekDayTotals {
  const metrics = dayMetrics(visits);
  const zonas = [...new Set(visits.map((v) => v.zona).filter((z): z is string => !!z))];
  return { ...metrics, date, zonas, premio: premioAlcanzado(metrics.visitados, premios) };
}

export type WeekTotals = {
  visitados: number;
  meta: number;
  meAtendieron: number;
  auditorias: number;
  citas: number; // resultado='si' CON próximo paso (queda pendiente una cita)
  cerrados: number; // resultado='si' SIN próximo paso (cerrado en el momento)
  ingresos: number;
  diasPorUmbral: Record<number, number>; // premio -> cuántos días lo alcanzaron
};

export function weekTotals(
  allVisits: Visit[],
  incomeTotal: number,
  metaDiaria: number,
  days: WeekDayTotals[],
  premios: number[],
): WeekTotals {
  const diasPorUmbral: Record<number, number> = {};
  for (const p of premios) diasPorUmbral[p] = days.filter((d) => d.visitados >= p).length;

  return {
    visitados: allVisits.filter((v) => v.hable).length,
    meta: metaDiaria * 7,
    meAtendieron: allVisits.filter((v) => v.hable).length,
    auditorias: allVisits.filter((v) => v.auditoria).length,
    citas: allVisits.filter((v) => v.resultado === "si" && !!v.proximoPasoFecha).length,
    cerrados: allVisits.filter((v) => v.resultado === "si" && !v.proximoPasoFecha).length,
    ingresos: incomeTotal,
    diasPorUmbral,
  };
}
