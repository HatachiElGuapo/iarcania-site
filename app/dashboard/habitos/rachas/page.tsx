import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { activities, activityLogs } from "@/lib/db/schema/habitos";
import { todayISO, addDaysISO, currentMonthRangeISO, BOGOTA_OFFSET } from "@/lib/date/bogota";
import { computeDailyStreak, computeWeeklyStreak } from "@/lib/habitos/streak";
import { Table, TableHead, TableRow, EmptyState, cx, ListCard } from "@/components/ui";

function currentWeekRange(today: string) {
  const dow = new Date(`${today}T12:00:00${BOGOTA_OFFSET}`).getDay();
  const monday = addDaysISO(today, dow === 0 ? -6 : -(dow - 1));
  const sunday = addDaysISO(monday, 6);
  return { from: monday, to: sunday };
}

const COLS = "minmax(0,1fr) 110px 130px";

function frequencyLabel(h: { frequency: string; weeklyTarget: number | null }): string {
  return h.weeklyTarget != null ? `${h.weeklyTarget}x/semana` : h.frequency;
}

export default async function RachasPage() {
  const session = await auth();
  const userId = session!.user.id;
  const today = todayISO();

  const habits = await db
    .select()
    .from(activities)
    .where(and(eq(activities.userId, userId), eq(activities.isActive, true)))
    .orderBy(asc(activities.frequency), asc(activities.name));

  // weeklyTarget (ver lib/db/schema/habitos.ts): un hábito "diaria" con esto
  // puesto no es diario de verdad — se le calcula racha en semanas, no en
  // días (computeWeeklyStreak), así que necesita el mismo historial
  // completo que un diario pero se excluye de dailyIds para no calcularle
  // también una racha diaria sin sentido.
  const dailyIds = habits.filter((h) => h.frequency === "diaria" && h.weeklyTarget == null).map((h) => h.id);
  const weeklyTargetIds = habits.filter((h) => h.weeklyTarget != null).map((h) => h.id);
  const weeklyIds = habits.filter((h) => h.frequency === "semanal").map((h) => h.id);
  const monthlyIds = habits.filter((h) => h.frequency === "mensual").map((h) => h.id);

  const week = currentWeekRange(today);
  const month = currentMonthRangeISO();

  const [dailyLogs, weeklyLogs, monthlyLogs] = await Promise.all([
    dailyIds.length || weeklyTargetIds.length
      ? db
          .select({ activityId: activityLogs.activityId, date: activityLogs.date, status: activityLogs.status })
          .from(activityLogs)
          .where(
            and(eq(activityLogs.userId, userId), inArray(activityLogs.activityId, [...dailyIds, ...weeklyTargetIds])),
          )
      : Promise.resolve([]),
    weeklyIds.length
      ? db
          .select({ activityId: activityLogs.activityId })
          .from(activityLogs)
          .where(
            and(
              eq(activityLogs.userId, userId),
              inArray(activityLogs.activityId, weeklyIds),
              gte(activityLogs.date, week.from),
              lte(activityLogs.date, week.to),
            ),
          )
      : Promise.resolve([]),
    monthlyIds.length
      ? db
          .select({ activityId: activityLogs.activityId })
          .from(activityLogs)
          .where(
            and(
              eq(activityLogs.userId, userId),
              inArray(activityLogs.activityId, monthlyIds),
              gte(activityLogs.date, month.from),
              lte(activityLogs.date, month.to),
            ),
          )
      : Promise.resolve([]),
  ]);

  const datesByActivity = new Map<string, string[]>();
  const statusByActivity = new Map<string, Map<string, "done" | "missed" | "skipped">>();
  for (const log of dailyLogs) {
    const list = datesByActivity.get(log.activityId) ?? [];
    list.push(log.date);
    datesByActivity.set(log.activityId, list);
    if (!statusByActivity.has(log.activityId)) statusByActivity.set(log.activityId, new Map());
    statusByActivity.get(log.activityId)!.set(log.date, log.status as "done" | "missed" | "skipped");
  }
  const createdAtByActivity = new Map(habits.map((h) => [h.id, h.createdAt.toISOString().slice(0, 10)]));
  const doneThisWeek = new Set(weeklyLogs.map((l) => l.activityId));
  const doneThisMonth = new Set(monthlyLogs.map((l) => l.activityId));

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink-dim">
        Semana actual {week.from} → {week.to} · Mes actual {month.from} → {month.to}
      </p>

      {habits.length === 0 ? (
        <EmptyState icon="🔥">Sin hábitos activos. Las rachas aparecen cuando empiezas a marcar.</EmptyState>
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHead cols={COLS}>
                <span>Hábito</span>
                <span>Frecuencia</span>
                <span className="text-right">Racha</span>
              </TableHead>
              {habits.map((h) => {
                const { indicator, tone } = streakIndicator(
                  h,
                  today,
                  datesByActivity,
                  statusByActivity,
                  createdAtByActivity,
                  doneThisWeek,
                  doneThisMonth,
                );
                return (
                  <TableRow key={h.id} cols={COLS}>
                    <span className="truncate text-ink">{h.name}</span>
                    <span className="text-meta text-ink-muted">{frequencyLabel(h)}</span>
                    <span className={cx("text-right text-sm font-semibold", tone)}>{indicator}</span>
                  </TableRow>
                );
              })}
            </Table>
          </div>
          <div className="flex flex-col gap-1.5 md:hidden">
            {habits.map((h) => {
              const { indicator, tone } = streakIndicator(
                h,
                today,
                datesByActivity,
                statusByActivity,
                createdAtByActivity,
                doneThisWeek,
                doneThisMonth,
              );
              return (
                <ListCard key={h.id}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] text-ink">{h.name}</div>
                    <div className="mt-0.5 text-[11px] text-ink-dim">{frequencyLabel(h)}</div>
                  </div>
                  <span className={cx("shrink-0 text-[14px] font-semibold", tone)}>{indicator}</span>
                </ListCard>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function streakIndicator(
  h: { id: string; frequency: string; weeklyTarget: number | null; diasSemana: number[] | null },
  today: string,
  datesByActivity: Map<string, string[]>,
  statusByActivity: Map<string, Map<string, "done" | "missed" | "skipped">>,
  createdAtByActivity: Map<string, string>,
  doneThisWeek: Set<string>,
  doneThisMonth: Set<string>,
): { indicator: string; tone: string } {
  if (h.weeklyTarget != null) {
    const { countThisWeek, streakWeeks } = computeWeeklyStreak(datesByActivity.get(h.id) ?? [], h.weeklyTarget, today);
    const base = `${countThisWeek}/${h.weeklyTarget} esta semana`;
    return streakWeeks > 0
      ? { indicator: `${base} · 🔥 ${streakWeeks} sem.`, tone: "text-accent-warm" }
      : { indicator: base, tone: "text-ink-dim" };
  }
  if (h.frequency === "diaria") {
    // diasSemana (ver lib/habits/schedule.ts): los días que no aplican no
    // rompen ni cuentan la racha. Propios ❄️/🛡️ de ESTE hábito (lib/streak/
    // shared.ts), nunca mezclados con los de otro hábito ni con Plan.
    const { streak, protectors } = computeDailyStreak(
      statusByActivity.get(h.id) ?? new Map(),
      createdAtByActivity.get(h.id) ?? today,
      today,
      h.diasSemana,
    );
    if (streak === 0) return { indicator: "—", tone: "text-ink-dim" };
    const shield = protectors > 0 ? ` · 🛡️ ${protectors}` : "";
    return { indicator: `🔥 ${streak} día${streak === 1 ? "" : "s"}${shield}`, tone: "text-accent-warm" };
  }
  if (h.frequency === "semanal") {
    const ok = doneThisWeek.has(h.id);
    return ok ? { indicator: "✓ esta semana", tone: "text-success" } : { indicator: "—", tone: "text-ink-dim" };
  }
  if (h.frequency === "mensual") {
    const ok = doneThisMonth.has(h.id);
    return ok ? { indicator: "✓ este mes", tone: "text-success" } : { indicator: "—", tone: "text-ink-dim" };
  }
  return { indicator: "∞", tone: "text-ink-dim" };
}
