// Tipos y helpers PUROS de los secundarios (franja horaria, agrupar,
// filtrar) — separados de lib/plan/secondary.ts porque ese archivo
// importa loadHabitTreesByBlock (DB real, lib/db/client.ts) y los
// componentes "use client" que necesitan estos helpers (day-event-row.tsx,
// mobile-day-row.tsx) no pueden arrastrar ese import al bundle del
// navegador — Next no puede resolver los módulos de Node que usa `postgres`
// (fs, perf_hooks) ahí. Solo tipos y funciones sin ningún import de DB.
import type { HabitNode } from "./sub-habits";

export type SecondaryBand = "manana" | "tarde" | "noche";

export type SecondaryEntry = {
  node: HabitNode;
  dueTime: string;
  blockId: string;
  blockText: string;
  blockStartTime: string;
};

// Mañana: antes de 12:00. Tarde: 12:00–18:00. Noche: después de 18:00.
export function bandOf(hhmm: string): SecondaryBand {
  const [h] = hhmm.split(":").map(Number);
  if (h < 12) return "manana";
  if (h < 18) return "tarde";
  return "noche";
}

export function groupSecondaryEntries(entries: SecondaryEntry[]): Record<SecondaryBand, SecondaryEntry[]> {
  const groups: Record<SecondaryBand, SecondaryEntry[]> = { manana: [], tarde: [], noche: [] };
  for (const e of entries) groups[bandOf(e.dueTime)].push(e);
  (Object.keys(groups) as SecondaryBand[]).forEach((k) => groups[k].sort((a, b) => a.dueTime.localeCompare(b.dueTime)));
  return groups;
}

// Para el bloque kind='secundarios' ("Secundarios pendientes"): solo
// Mañana/Tarde, y solo los que vencen ANTES de que el bloque termine — los
// de Noche (o los de Mañana/Tarde cuya hora cae después del fin del
// bloque) no se pueden cumplir todavía a esa hora, así que no entran acá;
// siguen apareciendo en la tarjeta "Secundarios" y en Pendientes cuando
// les llegue su hora. `groups` y el resultado siguen el mismo shape para
// poder reusar SecondaryModalContent/countTotals tal cual.
export function filterSecondaryGroupsForBlock(
  groups: Record<SecondaryBand, SecondaryEntry[]>,
  blockEndTime: string,
): Record<SecondaryBand, SecondaryEntry[]> {
  return {
    manana: groups.manana.filter((e) => e.dueTime < blockEndTime),
    tarde: groups.tarde.filter((e) => e.dueTime < blockEndTime),
    noche: [],
  };
}

// Bug visto en producción: los secundarios de ayer pueden colgar de
// CUALQUIER bloque (ej. "Filosofías de vida" bajo "Diario de sueños", no
// bajo "Secundarios pendientes") — antes, la tarjeta "Secundarios de
// ayer" solo se mostraba si el bloque "Secundarios pendientes" seguía sin
// marcar (`planPending`), así que en cuanto ese bloque se cerraba (a mano
// o por el auto-check), el acceso a TODOS los secundarios de ayer
// desaparecía con él, aunque siguieran sin revisar. Esto decide si hace
// falta un acceso de respaldo fuera de "Plan · sin marcar": solo cuando
// el bloque "Secundarios pendientes" de ayer YA NO aparece ahí (por eso
// `alreadyInPending`) pero siguen quedando secundarios sin revisar.
export function shouldShowOrphanYesterdaySecondarios(args: {
  blockId: string | null;
  alreadyInPending: boolean;
  total: number;
  reviewed: number;
}): boolean {
  return !args.alreadyInPending && !!args.blockId && args.total > 0 && args.reviewed < args.total;
}

// Las 4 funciones de abajo vivían en app/dashboard/secondary-section.tsx
// ("use client") — un Server Component (page.tsx) que las importaba de
// ahí tumbaba /dashboard en producción ("Attempted to call X from the
// server but X is on the client", digest 4248019229): cualquier export
// de un módulo "use client" se vuelve una referencia de cliente al
// cruzar a un Server Component, no solo los componentes JSX. Son puras
// (sin DB ni React) así que viven acá, junto al resto de helpers de
// secundarios, e importables desde ambos lados sin ese riesgo.

// Marca/desmarca `id` y toda su descendencia, y recalcula cada ancestro
// en el camino de vuelta (done = ya estaba done || todos sus hijos
// quedaron done) — mismo criterio que cascadeDoneLocal en
// habit-tree-dnd.tsx; se duplica acá (es chica) para no acoplar este
// archivo a ese.
function cascadeDoneLocal(nodes: HabitNode[], targetId: string, done: boolean): HabitNode[] {
  function setAll(n: HabitNode): HabitNode {
    return { ...n, done, children: n.children.map(setAll) };
  }
  function walk(list: HabitNode[]): { list: HabitNode[]; found: boolean } {
    let found = false;
    const next = list.map((n) => {
      if (n.activityId === targetId) {
        found = true;
        return setAll(n);
      }
      if (n.children.length > 0) {
        const res = walk(n.children);
        if (res.found) {
          found = true;
          // skipped sale del conteo, igual que en lib/plan/sub-habits.ts.
          const relevant = res.list.filter((c) => c.status !== "skipped");
          const allChildrenDone = relevant.length > 0 && relevant.every((c) => c.done);
          return { ...n, children: res.list, done: done ? n.done || allChildrenDone : allChildrenDone };
        }
      }
      return n;
    });
    return { list: next, found };
  }
  return walk(nodes).list;
}

export function cascadeDoneInGroups(
  groups: Record<SecondaryBand, SecondaryEntry[]>,
  activityId: string,
  done: boolean,
): Record<SecondaryBand, SecondaryEntry[]> {
  function updateEntries(entries: SecondaryEntry[]): SecondaryEntry[] {
    return entries.map((e) => ({ ...e, node: cascadeDoneLocal([e.node], activityId, done)[0] }));
  }
  return { manana: updateEntries(groups.manana), tarde: updateEntries(groups.tarde), noche: updateEntries(groups.noche) };
}

// Actualiza currentValue de `activityId` dentro del árbol (mismo patrón
// que updateNodeValue en habit-tree-dnd.tsx) — se usa junto con
// cascadeDoneInGroups cuando CounterControls cruza la meta: primero el
// valor, después el done.
function updateValueLocal(nodes: HabitNode[], targetId: string, value: number): HabitNode[] {
  return nodes.map((n) =>
    n.activityId === targetId
      ? { ...n, currentValue: value }
      : { ...n, children: updateValueLocal(n.children, targetId, value) },
  );
}

export function updateValueInGroups(
  groups: Record<SecondaryBand, SecondaryEntry[]>,
  activityId: string,
  value: number,
): Record<SecondaryBand, SecondaryEntry[]> {
  function updateEntries(entries: SecondaryEntry[]): SecondaryEntry[] {
    return entries.map((e) => ({ ...e, node: updateValueLocal([e.node], activityId, value)[0] }));
  }
  return { manana: updateEntries(groups.manana), tarde: updateEntries(groups.tarde), noche: updateEntries(groups.noche) };
}

export function countTotals(groups: Record<SecondaryBand, SecondaryEntry[]>) {
  const entries = [...groups.manana, ...groups.tarde, ...groups.noche];
  return { total: entries.length, done: entries.filter((e) => e.node.done).length };
}

// "Revisado" = tiene su propio ✓ (done) o ✗ (missed) — a diferencia de
// countTotals (que solo cuenta hecho), cuenta cualquier secundario ya
// tocado. Usado para decidir si falta alguno antes de ofrecer cerrar el
// bloque completo (PastSecondaryDropdown/PastSecondaryRow en
// secondary-section.tsx).
export function countReviewed(groups: Record<SecondaryBand, SecondaryEntry[]>) {
  const entries = [...groups.manana, ...groups.tarde, ...groups.noche];
  const reviewed = entries.filter((e) => e.node.done || e.node.status === "missed").length;
  const hasMissed = entries.some((e) => e.node.status === "missed");
  return { total: entries.length, reviewed, hasMissed };
}
