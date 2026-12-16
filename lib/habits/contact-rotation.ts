import { diffDaysISO, mondayOfWeekISO, weekdayMon0 } from "@/lib/date/bogota";

// Dos secundarios de "contacto familiar" (ver lib/db/schema/habitos.ts,
// activities.is_optional=true — no cuentan en contra si no se hacen) cuyo
// texto visible rota según el día, en vez de vivir en una tabla aparte:
// son listas fijas y personales, mismo criterio que CATS/PLAN_KINDS.
const ANCHOR_MONDAY = "2024-01-01"; // cualquier lunes fijo, solo ancla la cuenta de semanas

function weeksSinceAnchor(dateISO: string): number {
  return Math.floor(diffDaysISO(ANCHOR_MONDAY, mondayOfWeekISO(dateISO)) / 7);
}

const LLAMAR_PEOPLE = ["Abuelos", "Tíos", "Amigos"];

// "Llamar a un familiar" (lunes a viernes, 10 min) — rotación continua día
// a día, sin reiniciarse cada semana: cuenta los días hábiles desde el
// ancla y avanza una persona por cada uno, sin saltos.
export function pickLlamarFamiliar(dateISO: string) {
  const weekday = weekdayMon0(dateISO); // 0=lunes…4=viernes
  const ordinal = weeksSinceAnchor(dateISO) * 5 + weekday;
  const name = LLAMAR_PEOPLE[((ordinal % LLAMAR_PEOPLE.length) + LLAMAR_PEOPLE.length) % LLAMAR_PEOPLE.length];
  return { name, label: `Llamar a ${name}`, minutes: 10 };
}

// "Estar con un familiar" (sábado y domingo, 30 min en persona) — Mamá y
// Jeisson se turnan el día: una semana Mamá es sábado y Jeisson domingo,
// la siguiente al revés.
export function pickEstarFamiliar(dateISO: string) {
  const isSunday = weekdayMon0(dateISO) === 6; // 5=sábado, 6=domingo
  const mamaIsSaturday = weeksSinceAnchor(dateISO) % 2 === 0;
  const name = isSunday ? (mamaIsSaturday ? "Jeisson" : "Mamá") : mamaIsSaturday ? "Mamá" : "Jeisson";
  return { name, label: `Tiempo con ${name}`, minutes: 30 };
}

// Nombre a mostrar para un hábito de hoy — los dos de contacto familiar
// cambian de texto según el día (ver arriba); el resto queda igual.
export function resolveHabitDisplayName(name: string, dateISO: string): string {
  if (name === "Llamar a un familiar") return pickLlamarFamiliar(dateISO).label;
  if (name === "Estar con un familiar") return pickEstarFamiliar(dateISO).label;
  return name;
}
