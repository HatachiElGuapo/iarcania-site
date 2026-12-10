import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { activities, activityLogs, activityQueueItems } from "@/lib/db/schema/habitos";
import { todayISO, weekdayMon0 } from "@/lib/date/bogota";
import { Segmented, EmptyState } from "@/components/ui";
import { currentWorkItem } from "@/lib/habitos/work-queue";
import { listScriptOptions, type ScriptOption } from "@/lib/scripts-picker";
import { listBookOptions, type BookOption } from "@/lib/books-picker";
import { HabitRow, MobileHabitRow } from "./habit-row";
import type { OccurrenceStatus } from "@/lib/agenda/day-events";

const FREQ_TABS: { id: string; label: string }[] = [
  { id: "diaria", label: "Diarios" },
  { id: "semanal", label: "Semanales" },
  { id: "mensual", label: "Mensuales" },
  { id: "unica", label: "Únicos" },
  { id: "recurrente", label: "Vicios" },
  { id: "trabajo", label: "Trabajo" },
];


export default async function HabitosPage({
  searchParams,
}: {
  searchParams: Promise<{ freq?: string }>;
}) {
  const session = await auth();
  const userId = session!.user.id;
  const { freq: freqParam } = await searchParams;
  const freq = FREQ_TABS.find((f) => f.id === freqParam)?.id ?? "diaria";
  const date = todayISO();
  const todayWeekday = weekdayMon0(date);

  const isTrabajo = freq === "trabajo";
  const [habits, todayLogs] = await Promise.all([
    db
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.userId, userId),
          eq(activities.isActive, true),
          eq(activities.frequency, freq),
          ...(isTrabajo ? [sql`${activities.diasSemana} @> ARRAY[${todayWeekday}]::integer[]`] : []),
        ),
      )
      .orderBy(asc(activities.category), asc(activities.horaSugerida), asc(activities.name)),
    db
      .select({ activityId: activityLogs.activityId, status: activityLogs.status })
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, userId), eq(activityLogs.date, date))),
  ]);

  const statusByHabit = new Map(todayLogs.map((l) => [l.activityId, l.status as OccurrenceStatus]));
  function statusFor(id: string): OccurrenceStatus {
    return statusByHabit.get(id) ?? "pending";
  }
  // skipped sale del denominador (neutral) — mismo criterio que el resto
  // del dashboard (ver docs/2026-12-10-estados-actividad.md).
  const countableHabits = habits.filter((h) => statusFor(h.id) !== "skipped");
  const doneCount = countableHabits.filter((h) => statusFor(h.id) === "done").length;
  const pct = countableHabits.length ? Math.round((doneCount / countableHabits.length) * 100) : 0;

  // "Trabajo": el item actual de la lista de cada hábito se calcula por
  // cuántas veces se marcó CUMPLIDO en total (no por calendario) — ver
  // currentWorkItem. totalDoneByHabit cuenta TODO el historial, no solo hoy.
  let itemsByHabit = new Map<string, (typeof activityQueueItems.$inferSelect)[]>();
  let totalDoneByHabit = new Map<string, number>();
  let scriptOptions: ScriptOption[] = [];
  let bookOptions: BookOption[] = [];
  if (isTrabajo && habits.length > 0) {
    const habitIds = habits.map((h) => h.id);
    const [items, totals, scriptOpts, bookOpts] = await Promise.all([
      db
        .select()
        .from(activityQueueItems)
        .where(inArray(activityQueueItems.activityId, habitIds))
        .orderBy(asc(activityQueueItems.position)),
      db
        .select({ activityId: activityLogs.activityId, total: sql<number>`count(*)` })
        .from(activityLogs)
        .where(and(eq(activityLogs.userId, userId), inArray(activityLogs.activityId, habitIds)))
        .groupBy(activityLogs.activityId),
      listScriptOptions(userId),
      listBookOptions(userId),
    ]);
    for (const it of items) {
      const list = itemsByHabit.get(it.activityId) ?? [];
      list.push(it);
      itemsByHabit.set(it.activityId, list);
    }
    totalDoneByHabit = new Map(totals.map((t) => [t.activityId, Number(t.total)]));
    scriptOptions = scriptOpts;
    bookOptions = bookOpts;
  }

  const byCategory = new Map<string, typeof habits>();
  for (const h of habits) {
    const key = h.category ?? "Sin categoría";
    const list = byCategory.get(key) ?? [];
    list.push(h);
    byCategory.set(key, list);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Segmented
          className="w-max"
          options={FREQ_TABS.map((f) => ({
            label: f.label,
            href: `/dashboard/habitos?freq=${f.id}`,
            active: freq === f.id,
          }))}
        />
      </div>

      {freq === "diaria" && habits.length > 0 && (
        <div className="rounded-ui-lg border border-line bg-surface p-3.5">
          <div className="mb-1 flex justify-between text-xs text-ink-muted">
            <span>Completados hoy</span>
            <span className="font-semibold text-accent-warm">
              {doneCount} / {countableHabits.length} · {pct}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent-warm" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {habits.length === 0 ? (
        <EmptyState icon="🔥">
          No tienes hábitos en esta frecuencia. Créalos desde la pestaña Gestión.
        </EmptyState>
      ) : (
        <>
          <div className="hidden flex-col gap-6 md:flex">
            {[...byCategory.entries()].map(([category, list]) => (
              <div key={category}>
                <h2 className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {category}
                </h2>
                <div className="flex flex-col gap-1.5">
                  {list.map((h) => (
                    <HabitRow
                      key={h.id}
                      h={h}
                      freq={freq}
                      date={date}
                      status={statusFor(h.id)}
                      workItem={
                        isTrabajo
                          ? currentWorkItem(itemsByHabit.get(h.id) ?? [], totalDoneByHabit.get(h.id) ?? 0)
                          : null
                      }
                      itemsTotal={itemsByHabit.get(h.id)?.length ?? 0}
                      totalDone={totalDoneByHabit.get(h.id) ?? 0}
                      scripts={scriptOptions}
                      books={bookOptions}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-5 md:hidden">
            {[...byCategory.entries()].map(([category, list]) => (
              <div key={category} className="flex flex-col gap-2">
                <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {category}
                </h2>
                <div className="flex flex-col gap-1.5">
                  {list.map((h) => (
                    <MobileHabitRow
                      key={h.id}
                      h={h}
                      freq={freq}
                      date={date}
                      status={statusFor(h.id)}
                      workItem={
                        isTrabajo
                          ? currentWorkItem(itemsByHabit.get(h.id) ?? [], totalDoneByHabit.get(h.id) ?? 0)
                          : null
                      }
                      itemsTotal={itemsByHabit.get(h.id)?.length ?? 0}
                      totalDone={totalDoneByHabit.get(h.id) ?? 0}
                      scripts={scriptOptions}
                      books={bookOptions}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
