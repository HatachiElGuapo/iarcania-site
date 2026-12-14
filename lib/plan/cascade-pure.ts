// Lógica PURA de la cascada bloque↔hábitos (app/dashboard/plan/actions.ts)
// — separada para poder probarla sin tocar la base. Sin imports de DB.
import { isScheduledOnDate } from "@/lib/habits/schedule";

// Qué hijos de un nodo entran en la cascada al marcar/desmarcar el BLOQUE
// (cascadeBlockHabitsTx) o un hábito puntual (applyHabitToggle,
// collectDescendantIdsTx) — mismo filtro en ambos casos salvo
// `excludeOptional`: cortar en cualquier nodo is_optional=true (con todo su
// subárbol) es exclusivo de la cascada del BLOQUE, nunca de tocar un
// hábito directo. Mismo criterio que splitPrincipalSecondary
// (lib/plan/secondary.ts) — un secundario nunca se marca por cascada del
// bloque, solo uno por uno.
export function filterCascadeTargets<T extends { diasSemana: number[] | null; isOptional: boolean }>(
  items: T[],
  date: string,
  opts: { excludeOptional?: boolean } = {},
): T[] {
  return items.filter((c) => isScheduledOnDate(c.diasSemana, date) && !(opts.excludeOptional && c.isOptional));
}

// El auto-check de bloque (applyHabitToggle: "si todos los hijos del
// bloque quedaron done, marcarlo solo") nunca debe disparar para:
// - un bloque kind="secundarios" ("Secundarios pendientes") — ese SOLO se
//   cierra a mano, con la confirmación "¿Cerrar el bloque?" de
//   PastSecondaryDropdown; si sus hijos son todos secundarios, "todos
//   done" se cumple fácil y cerraba el bloque solo sin preguntar (bug
//   visto en producción).
// - un bloque de un día YA PASADO — `date` acá es el día del hábito que
//   se está tocando (puede ser ayer, ej. desde "Secundarios de ayer"),
//   nunca "hoy" a secas.
export function shouldSkipBlockAutoCheck(kind: string, date: string, today: string): boolean {
  return kind === "secundarios" || date < today;
}

// Si marcar HECHO (o desmarcar) este bloque debe incluir a sus
// secundarios en la cascada (plan_blocks.marca_secundarios) — ver
// cascadeBlockHabitsTx. Nunca true para kind='secundarios' ("Secundarios
// pendientes"): ese bloque es la propia pantalla de marcar secundarios
// uno por uno, forzarlo acá dejaría marcar TODOS los secundarios de la
// persona con un solo click del bloque, justo lo que splitPrincipalSecondary/
// excludeOptional existen para evitar.
export function shouldIncludeSecundariosInCascade(marcaSecundarios: boolean, kind: string): boolean {
  return marcaSecundarios && kind !== "secundarios";
}
