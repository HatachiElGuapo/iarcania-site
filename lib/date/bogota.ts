// Todas las fechas de negocio de la app son locales a Bogotá (Colombia, sin
// horario de verano, offset fijo -05:00) — el usuario y (hoy) el servidor de
// desarrollo están ahí, pero un contenedor Docker suele arrancar en UTC por
// defecto. `new Date().toISOString().slice(0,10)` para "hoy" es sensible a
// la timezone del *proceso Node*, no la de Bogotá — cerca de medianoche
// (Bogotá va 5h detrás de UTC) puede devolver el día equivocado. Usar
// siempre estos helpers en vez de construir fechas "a mano".
export const BOGOTA_OFFSET = "-05:00";
const TZ = "America/Bogota";

export function todayISO(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}

// "YYYY-MM-DD" en Bogotá de un Date arbitrario (no necesariamente "ahora") —
// mismo criterio de timezone que todayISO(), para columnas timestamp que
// hay que comparar contra las fechas "YYYY-MM-DD" del resto de la app (ej.
// plan_blocks.created_at en resolvePlan).
export function dateToISOBogota(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}

// Límites [inicio, fin) de un día de Bogotá en UTC real — para comparar
// contra columnas timestamptz (ej. vicio_eventos.occurred_at) que no se
// pueden truncar a fecha sin arriesgar un off-by-one cerca de medianoche.
export function bogotaDayRangeUTC(dateISO: string): { start: Date; end: Date } {
  return {
    start: new Date(`${dateISO}T00:00:00${BOGOTA_OFFSET}`),
    end: new Date(`${addDaysISO(dateISO, 1)}T00:00:00${BOGOTA_OFFSET}`),
  };
}

// Un Date arbitrario (ej. vicio_eventos.occurred_at) en formato compatible
// con <input type="datetime-local">, en hora de Bogotá.
export function dateToDatetimeLocalBogota(d: Date): string {
  return d
    .toLocaleString("en-CA", {
      timeZone: TZ,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
    .replace(", ", "T");
}

// "Ahora" en Bogotá, mismo formato — valor por defecto editable del
// campo "hora" al registrar un evento de vicio.
export function nowForDatetimeLocal(): string {
  return dateToDatetimeLocalBogota(new Date());
}

export function nowHHMM(): string {
  return new Date().toLocaleTimeString("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// Suma/resta días a una fecha "YYYY-MM-DD" sin pasar por interpretación de
// timezone del proceso — usa mediodía + offset fijo para evitar cualquier
// riesgo de cruce de medianoche, y aritmética UTC pura para el resto.
export function addDaysISO(dateISO: string, delta: number): string {
  const d = new Date(`${dateISO}T12:00:00${BOGOTA_OFFSET}`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

// Días completos entre dos fechas "YYYY-MM-DD" (b - a), mismo ancla de
// mediodía + offset fijo que el resto del archivo.
export function diffDaysISO(a: string, b: string): number {
  const da = new Date(`${a}T12:00:00${BOGOTA_OFFSET}`);
  const db = new Date(`${b}T12:00:00${BOGOTA_OFFSET}`);
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

// Día de la semana de una fecha "YYYY-MM-DD", 0 = lunes … 6 = domingo (el
// orden que usa Plan) — distinto de Date#getUTCDay(), donde 0 = domingo.
export function weekdayMon0(dateISO: string): number {
  const jsDay = new Date(`${dateISO}T12:00:00${BOGOTA_OFFSET}`).getUTCDay();
  return (jsDay + 6) % 7;
}

// Lunes de la semana (lunes–domingo) que contiene `dateISO`, Bogotá.
export function mondayOfWeekISO(dateISO: string): string {
  return addDaysISO(dateISO, -weekdayMon0(dateISO));
}

// Primer y último día del mes actual (Bogotá), sin arrastrar Date local.
export function currentMonthRangeISO(): { from: string; to: string } {
  return monthRangeISO();
}

// "YYYY-MM" del mes actual (Bogotá).
export function currentYM(): string {
  return todayISO().slice(0, 7);
}

// Primer y último día de un mes "YYYY-MM" (Bogotá); sin argumento usa el mes
// actual. Base de los selectores de mes (Gastos/Facturas/Presupuesto), igual
// criterio de timezone fija que el resto del archivo.
export function monthRangeISO(ym?: string): { from: string; to: string; ym: string } {
  const [y, m] = (ym ?? currentYM()).split("-").map(Number);
  const from = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const to = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { from, to, ym: `${y}-${String(m).padStart(2, "0")}` };
}

// Mes anterior/siguiente a partir de "YYYY-MM".
export function shiftMonthISO(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const MONTH_NAMES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// Etiqueta legible de un "YYYY-MM", ej. "diciembre 2026".
export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}
