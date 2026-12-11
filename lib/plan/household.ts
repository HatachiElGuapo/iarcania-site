// Otras personas del plan del usuario (ej. Diana, que no tiene login propio)
// — usado por el sidebar, /dashboard/mas y /dashboard/persona/[id] para
// saber qué entradas de menú mostrar y validar el [id] de la ruta. Vacío si
// el usuario no tiene plan o está solo en él (ver NavLinks/MasPage: sin
// personas, no aparece ninguna entrada).
import { loadPlanContextForUser, findPlanPersonForUser } from "./load";

export type HouseholdPerson = { id: string; name: string; color: string };

export async function getHouseholdPeople(userId: string): Promise<HouseholdPerson[]> {
  const ctx = await loadPlanContextForUser(userId);
  if (!ctx) return [];
  const own = await findPlanPersonForUser(userId);
  return ctx.people.filter((p) => p.id !== own?.personId).map((p) => ({ id: p.id, name: p.name, color: p.color }));
}
