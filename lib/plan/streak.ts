// Racha de "días con todos los mínimos cumplidos" — calculada siempre desde
// plan_checks (sin tabla nueva): se simula día por día desde plans.start_date
// hasta la fecha pedida, usando el resolver + los checks reales de cada día.
// La mecánica de racha/protectores (simulateStreak) vive en
// lib/streak/shared.ts, compartida con lib/habitos/streak.ts — ver ese
// archivo para las reglas, y lib/plan/streak.test.ts para la prueba sin
// conexión real.
import { db } from "@/lib/db/client";
import { planChecks } from "@/lib/db/schema/plan";
import { and, eq, gte, lte } from "drizzle-orm";
import type { PlanContext } from "./load";
import { toPlanData } from "./load";
import { resolvePlan } from "./resolve";
import { deriveDayStates, excludeTodayInProgress } from "./streak-pure";
import { simulateStreak, type StreakResult } from "@/lib/streak/shared";

export type { DayState, StreakResult } from "@/lib/streak/shared";
export { simulateStreak, deriveDayStates, excludeTodayInProgress };

// Trae, para `personId`, el status real ('done'/'missed'/'skipped') de
// cada plan_check entre plan.startDate y `uptoDate` (incluida) — listo
// para pasarle a deriveDayStates/simulateStreak.
export async function getStreakForPerson(ctx: PlanContext, personId: string, uptoDate: string): Promise<StreakResult> {
  if (uptoDate < ctx.plan.startDate) return { streak: 0, protectors: 0, best: 0 };

  const planData = toPlanData(ctx);
  const resolved = resolvePlan(planData, ctx.plan.startDate, uptoDate, uptoDate);

  const checks = await db
    .select({ blockId: planChecks.blockId, date: planChecks.date, status: planChecks.status })
    .from(planChecks)
    .where(
      and(
        eq(planChecks.planId, ctx.plan.id),
        eq(planChecks.personId, personId),
        gte(planChecks.date, ctx.plan.startDate),
        lte(planChecks.date, uptoDate),
      ),
    );
  const statusByKey = new Map(
    checks.map((c) => [`${c.date}:${c.blockId}`, c.status as "done" | "missed" | "skipped"]),
  );

  const states = excludeTodayInProgress(deriveDayStates(resolved, personId, statusByKey), uptoDate);

  return simulateStreak(states);
}
