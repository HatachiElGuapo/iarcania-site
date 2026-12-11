import type { ResolvedEvent } from "@/lib/plan/resolve";

// "Eventos del día" (plan_events — cumpleaños, etc., ver scripts/seed-
// plan.ts) — solo se mostraba en la vista de día de /dashboard/plan.
export function PlanDayEventsCard({
  events,
  people,
}: {
  events: ResolvedEvent[];
  people: { id: string; name: string }[];
}) {
  if (events.length === 0) return null;
  const nameById = new Map(people.map((p) => [p.id, p.name]));

  return (
    <div className="flex flex-col gap-1.5 rounded-ui-lg border border-accent-warm/25 bg-accent-warm/[0.04] px-3.5 py-3">
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-accent-warm">Eventos del día</div>
      {events.map((e) => (
        <div key={e.eventId} className="flex items-center gap-2 text-[13px]">
          {e.startTime && <span className="tabular-nums text-ink-dim">{e.startTime}</span>}
          <span className="text-ink">{e.text}</span>
          {e.personId && nameById.get(e.personId) && <span className="text-ink-dim">· {nameById.get(e.personId)}</span>}
        </div>
      ))}
    </div>
  );
}
