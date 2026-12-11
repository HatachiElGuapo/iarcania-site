import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { loadPlanContextForUser } from "@/lib/plan/load";
import { buildPlanBlockEvents } from "@/lib/agenda/day-events";
import { todayISO, addDaysISO } from "@/lib/date/bogota";
import { PageHeader, SectionHeader, Stepper, EmptyState } from "@/components/ui";
import { DayEventRow } from "../../day-event-row";
import { MobileDayRow } from "../../mobile-day-row";

function fmtDayShort(iso: string) {
  return new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function fmtDayLong(iso: string) {
  return new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

// El día de OTRA persona del plan (ej. Diana, que no tiene login propio) —
// misma estructura que "Tu día" (page.tsx), reusando buildPlanBlockEvents
// (lib/agenda/day-events.ts) y las filas DayEventRow/MobileDayRow. Solo
// bloques de Plan + sus sub-hábitos — sin las tarjetas de Hábitos/
// Secundarios/Pendientes/Acciones, que son vistas propias de quien está
// logueado. `requireOwnedBlock` (app/dashboard/plan/actions.ts) ya permite
// que el dueño del plan marque los bloques de cualquier persona, así que
// los mismos botones ✓/✗ de DayEventRow funcionan acá sin cambios.
export default async function PersonaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const session = await auth();
  if (!session) notFound();
  const userId = session.user!.id;
  const { id } = await params;
  const { date: dateParam } = await searchParams;

  const ctx = await loadPlanContextForUser(userId);
  if (!ctx) notFound();
  const person = ctx.people.find((p) => p.id === id);
  if (!person) notFound();

  const today = todayISO();
  const date = dateParam ?? today;
  const isToday = date === today;

  const { events } = await buildPlanBlockEvents(ctx, person.id, date, userId);
  const sorted = [...events].sort((a, b) => a.start - b.start);
  const isFuture = date > today;

  const stepper = (
    <Stepper
      prevHref={`/dashboard/persona/${id}?date=${addDaysISO(date, -1)}`}
      nextHref={`/dashboard/persona/${id}?date=${addDaysISO(date, 1)}`}
      label={isToday ? "Hoy" : fmtDayShort(date)}
      current={isToday}
    />
  );

  return (
    <div className="flex flex-col gap-6 p-4 pb-28 md:p-8 md:pb-8">
      <div className="hidden md:block">
        <PageHeader
          icon={<span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: person.color }} />}
          title={person.name}
          subtitle={fmtDayLong(date)}
          actions={stepper}
        />
      </div>
      <div className="md:hidden">
        <SectionHeader
          eyebrow={person.name}
          title={isToday ? "Hoy" : fmtDayShort(date)}
          action={stepper}
        />
      </div>

      {sorted.length === 0 ? (
        <EmptyState icon="🗺️">Nada agendado este día.</EmptyState>
      ) : (
        <>
          <div className="hidden flex-col gap-1.5 md:flex">
            {sorted.map((ev) => (
              <DayEventRow key={ev.key} ev={ev} date={date} readOnly={isFuture} confirmPersonName={person.name} />
            ))}
          </div>
          <div className="flex flex-col gap-1.5 md:hidden">
            {sorted.map((ev) => (
              <MobileDayRow key={ev.key} ev={ev} date={date} readOnly={isFuture} confirmPersonName={person.name} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
