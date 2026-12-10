"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { activities, vicioEventos } from "@/lib/db/schema/habitos";
import { bogotaDayRangeUTC } from "@/lib/date/bogota";

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("No autenticado");
  return session.user.id;
}

function revalidateAll() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/habitos");
  revalidatePath("/dashboard/habitos/rachas");
}

export type VicioEvento = {
  id: string;
  occurredAt: Date;
  emociones: string[] | null;
  detonante: string | null;
  nota: string | null;
};

// Eventos de un vicio para UN día (rango real en UTC, no una comparación
// de columna date — occurred_at es timestamptz, ver bogotaDayRangeUTC).
export async function getVicioEventosForDate(activityId: string, date: string): Promise<VicioEvento[]> {
  const userId = await requireUserId();
  const { start, end } = bogotaDayRangeUTC(date);
  const rows = await db
    .select({
      id: vicioEventos.id,
      occurredAt: vicioEventos.occurredAt,
      emociones: vicioEventos.emociones,
      detonante: vicioEventos.detonante,
      nota: vicioEventos.nota,
    })
    .from(vicioEventos)
    .where(
      and(
        eq(vicioEventos.userId, userId),
        eq(vicioEventos.activityId, activityId),
        gte(vicioEventos.occurredAt, start),
        lt(vicioEventos.occurredAt, end),
      ),
    )
    .orderBy(asc(vicioEventos.occurredAt));
  return rows;
}

function parseOccurredAt(raw: string): Date {
  // <input type="datetime-local"> no lleva timezone — se interpreta como
  // hora de Bogotá, igual que el resto de la app (ver lib/date/bogota.ts).
  const d = new Date(`${raw}:00-05:00`);
  if (Number.isNaN(d.getTime())) throw new Error("Hora inválida");
  return d;
}

// Chips conocidos (VICIO_EMOCIONES) + "otra" como texto libre aparte —
// nunca se manda el literal "otra", se manda lo que la persona escribió.
function parseEmociones(formData: FormData): string[] | null {
  const checked = formData.getAll("emociones").map(String).filter(Boolean);
  const otra = String(formData.get("emocionOtra") || "").trim();
  const all = otra ? [...checked, otra] : checked;
  return all.length ? all : null;
}

// Crea un evento de recaída — todo opcional salvo activityId/occurredAt
// (que siempre llega, por defecto "ahora"). NUNCA toca el status del día
// en activity_logs — eso ya se marcó missed con el botón ✗ antes de que
// se le ofrezca este detalle (ver markHabitOccurrence en actions.ts).
export async function createVicioEvento(formData: FormData): Promise<{ id: string }> {
  const userId = await requireUserId();
  const activityId = String(formData.get("activityId") || "");
  const occurredAtRaw = String(formData.get("occurredAt") || "");
  if (!activityId || !occurredAtRaw) throw new Error("Faltan datos");

  const [activity] = await db
    .select({ id: activities.id })
    .from(activities)
    .where(and(eq(activities.id, activityId), eq(activities.userId, userId)));
  if (!activity) throw new Error("Hábito no encontrado");

  const detonante = String(formData.get("detonante") || "").trim() || null;
  const nota = String(formData.get("nota") || "").trim() || null;

  const [row] = await db
    .insert(vicioEventos)
    .values({
      userId,
      activityId,
      occurredAt: parseOccurredAt(occurredAtRaw),
      emociones: parseEmociones(formData),
      detonante,
      nota,
    })
    .returning({ id: vicioEventos.id });

  revalidateAll();
  return row;
}

export async function updateVicioEvento(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const occurredAtRaw = String(formData.get("occurredAt") || "");
  if (!id || !occurredAtRaw) throw new Error("Faltan datos");

  await db
    .update(vicioEventos)
    .set({
      occurredAt: parseOccurredAt(occurredAtRaw),
      emociones: parseEmociones(formData),
      detonante: String(formData.get("detonante") || "").trim() || null,
      nota: String(formData.get("nota") || "").trim() || null,
    })
    .where(and(eq(vicioEventos.id, id), eq(vicioEventos.userId, userId)));

  revalidateAll();
}

// Borrar el último evento de un día NO vuelve el día a pendiente — el
// estado diario (activity_logs) es independiente y solo cambia con los
// botones ✓/✗ (ver docs/2026-12-10-estados-actividad.md).
export async function deleteVicioEvento(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  if (!id) throw new Error("Faltan datos");

  await db.delete(vicioEventos).where(and(eq(vicioEventos.id, id), eq(vicioEventos.userId, userId)));

  revalidateAll();
}
