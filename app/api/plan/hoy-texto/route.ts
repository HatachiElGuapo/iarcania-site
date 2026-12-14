import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { plans, planPeople } from "@/lib/db/schema/plan";
import { loadPlanContextById, toPlanData } from "@/lib/plan/load";
import { resolvePlan } from "@/lib/plan/resolve";
import { loadHabitTreesByBlock } from "@/lib/plan/sub-habits";
import { splitPrincipalSecondary, getSecondaryHabitsForPerson } from "@/lib/plan/secondary";
import { todayISO } from "@/lib/date/bogota";

export const dynamic = "force-dynamic";

// Resumen diario del Plan para automatizaciones externas (n8n → WhatsApp,
// ver docs de la tarea) — a diferencia de todo lo demás en app/api/plan,
// NO usa sesión de NextAuth (n8n no tiene cookie de nadie): se protege con
// un token fijo en el header Authorization, comparado contra
// PLAN_SUMMARY_TOKEN (.env). Sin ese token configurado en el servidor, el
// endpoint queda cerrado (503) en vez de abierto por accidente.
//
// Reusa resolvePlan() tal cual — la misma resolución que ve el dashboard
// (colas con cursor, overrides, festivos, fases) — en vez de reimplementar
// esas reglas en SQL puro, que no puede replicarlas de forma confiable
// (ver scripts/migrations/ o el hilo de la tarea para el intento en SQL y
// por qué se descartó como fuente de verdad).
function checkAuth(req: Request): boolean {
  const expected = process.env.PLAN_SUMMARY_TOKEN;
  if (!expected) return false;
  const header = req.headers.get("authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "");
  return token === expected;
}

function diaYFechaBogota(dateISO: string): string {
  const label = new Date(`${dateISO}T12:00:00-05:00`).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export async function GET(req: Request) {
  if (!process.env.PLAN_SUMMARY_TOKEN) {
    return NextResponse.json({ error: "PLAN_SUMMARY_TOKEN no configurado en el servidor." }, { status: 503 });
  }
  if (!checkAuth(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const url = new URL(req.url);
  const personId = url.searchParams.get("personId") || process.env.PLAN_SUMMARY_PERSON_ID || "";
  if (!personId) {
    return NextResponse.json({ error: "Falta personId (query param o PLAN_SUMMARY_PERSON_ID)." }, { status: 400 });
  }

  const [person] = await db
    .select({ planId: planPeople.planId, name: planPeople.name })
    .from(planPeople)
    .where(eq(planPeople.id, personId))
    .limit(1);
  if (!person) {
    return NextResponse.json({ error: "personId no encontrado" }, { status: 404 });
  }
  const [plan] = await db.select({ ownerId: plans.ownerId }).from(plans).where(eq(plans.id, person.planId)).limit(1);
  if (!plan) {
    return NextResponse.json({ error: "Plan no encontrado" }, { status: 404 });
  }

  const ctx = await loadPlanContextById(person.planId);
  const today = todayISO();
  const planData = toPlanData(ctx);
  const [day] = resolvePlan(planData, today, today, today);
  const resolvedBlocks = (day?.blocksByPerson[personId] ?? [])
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const habitTreesByBlock = await loadHabitTreesByBlock(ctx.plan.id, plan.ownerId, today);

  const blocks = resolvedBlocks.map((b) => {
    const tree = habitTreesByBlock.get(b.blockId) ?? [];
    const { principal } = splitPrincipalSecondary(tree);
    return {
      startTime: b.startTime,
      endTime: b.endTime,
      text: b.text,
      habits: principal.map((n) => n.name),
    };
  });

  const secondaryEntries = await getSecondaryHabitsForPerson(ctx, plan.ownerId, personId, today);
  const secondaries = [...new Set(secondaryEntries.map((e) => e.node.name))];

  return NextResponse.json({
    date: today,
    dateLabel: diaYFechaBogota(today),
    personId,
    personName: person.name,
    blocks,
    secondaries,
  });
}
