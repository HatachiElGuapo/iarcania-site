"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gte, lte } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { prospectVisits, dailyIncome, prospectSettings } from "@/lib/db/schema/prospeccion";
import { addDaysISO } from "@/lib/date/bogota";

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("No autenticado");
  return session.user.id;
}

function revalidate() {
  revalidatePath("/dashboard/prospeccion");
  revalidatePath("/dashboard");
}

// Agregar varios negocios de golpe — se escriben la noche anterior, uno
// por línea en el textarea `negocios`. `zona` (opcional) se aplica a
// todos; una línea puede sobrescribirla con el formato "zona: negocio".
export async function createVisitsBulk(formData: FormData) {
  const userId = await requireUserId();
  const date = String(formData.get("date") || "");
  const defaultZona = String(formData.get("zona") || "").trim() || null;
  const raw = String(formData.get("negocios") || "");
  if (!date) throw new Error("Falta la fecha");

  const rows = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^([^:]{1,40}):\s*(.+)$/);
      if (match) return { zona: match[1].trim(), negocio: match[2].trim() };
      return { zona: defaultZona, negocio: line };
    });

  if (rows.length === 0) return;

  await db.insert(prospectVisits).values(
    rows.map((r) => ({ userId, date, zona: r.zona, negocio: r.negocio })),
  );
  revalidate();
}

export async function createVisit(formData: FormData) {
  const userId = await requireUserId();
  const date = String(formData.get("date") || "");
  const negocio = String(formData.get("negocio") || "").trim();
  const zona = String(formData.get("zona") || "").trim() || null;
  if (!date || !negocio) throw new Error("Faltan datos");

  await db.insert(prospectVisits).values({ userId, date, zona, negocio });
  revalidate();
}

// Toggle de una casilla booleana (hable/pregunto_molestia/ofrecio_servicio/
// auditoria) — un solo endpoint genérico para no repetir 4 Server Actions
// casi idénticas.
const TOGGLE_FIELDS = ["hable", "preguntoMolestia", "ofreciServicio", "auditoria"] as const;
type ToggleField = (typeof TOGGLE_FIELDS)[number];

export async function toggleVisitField(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const field = String(formData.get("field") || "") as ToggleField;
  const value = formData.get("value") === "true";
  if (!id || !TOGGLE_FIELDS.includes(field)) throw new Error("Faltan datos");

  await db
    .update(prospectVisits)
    .set({ [field]: value })
    .where(and(eq(prospectVisits.id, id), eq(prospectVisits.userId, userId)));
  revalidate();
}

// Resultado Sí/Seg/No — tocar el mismo activo lo vuelve a sin-resultado.
export async function setVisitResultado(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const resultado = String(formData.get("resultado") || "");
  if (!id) throw new Error("Falta el id");
  if (resultado && !["si", "seg", "no"].includes(resultado)) throw new Error("Resultado inválido");

  await db
    .update(prospectVisits)
    .set({ resultado: resultado || null })
    .where(and(eq(prospectVisits.id, id), eq(prospectVisits.userId, userId)));
  revalidate();
}

export async function updateVisitDetails(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  if (!id) throw new Error("Falta el id");

  const direccionDueno = String(formData.get("direccionDueno") || "").trim() || null;
  const proximoPaso = String(formData.get("proximoPaso") || "").trim() || null;
  const proximoPasoFecha = String(formData.get("proximoPasoFecha") || "").trim() || null;
  const notas = String(formData.get("notas") || "").trim() || null;

  await db
    .update(prospectVisits)
    .set({ direccionDueno, proximoPaso, proximoPasoFecha, notas })
    .where(and(eq(prospectVisits.id, id), eq(prospectVisits.userId, userId)));
  revalidate();
}

export async function deleteVisit(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  if (!id) throw new Error("Falta el id");

  await db.delete(prospectVisits).where(and(eq(prospectVisits.id, id), eq(prospectVisits.userId, userId)));
  revalidate();
}

// Ingreso del día — una fila por día, upsert por (user_id, date).
export async function setDailyIncome(formData: FormData) {
  const userId = await requireUserId();
  const date = String(formData.get("date") || "");
  const montoRaw = String(formData.get("monto") || "").trim();
  const origen = String(formData.get("origen") || "").trim() || null;
  if (!date) throw new Error("Falta la fecha");
  const monto = montoRaw ? Number(montoRaw) : 0;
  if (!Number.isFinite(monto) || monto < 0) throw new Error("Monto inválido");

  await db
    .insert(dailyIncome)
    .values({ userId, date, monto, origen })
    .onConflictDoUpdate({ target: [dailyIncome.userId, dailyIncome.date], set: { monto, origen } });
  revalidate();
}

export async function updateProspectSettings(formData: FormData) {
  const userId = await requireUserId();
  const metaDiaria = Number(formData.get("metaDiaria") || 10);
  const minimoIngreso = Number(formData.get("minimoIngreso") || 60000);
  const premiosRaw = String(formData.get("premios") || "");
  const premios = premiosRaw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!Number.isFinite(metaDiaria) || metaDiaria <= 0) throw new Error("Meta inválida");
  if (!Number.isFinite(minimoIngreso) || minimoIngreso < 0) throw new Error("Mínimo inválido");

  await db
    .insert(prospectSettings)
    .values({ userId, metaDiaria, minimoIngreso, premios: premios.length ? premios : [1, 3, 5, 10] })
    .onConflictDoUpdate({
      target: prospectSettings.userId,
      set: { metaDiaria, minimoIngreso, premios: premios.length ? premios : [1, 3, 5, 10] },
    });
  revalidate();
}

export async function getProspectSettings(userId: string) {
  const [row] = await db.select().from(prospectSettings).where(eq(prospectSettings.userId, userId));
  return row ?? { userId, metaDiaria: 10, premios: [1, 3, 5, 10], minimoIngreso: 60000 };
}

export async function getVisitsForDate(userId: string, date: string) {
  return db
    .select()
    .from(prospectVisits)
    .where(and(eq(prospectVisits.userId, userId), eq(prospectVisits.date, date)))
    .orderBy(prospectVisits.createdAt);
}

export async function getVisitsForRange(userId: string, from: string, to: string) {
  return db
    .select()
    .from(prospectVisits)
    .where(and(eq(prospectVisits.userId, userId), gte(prospectVisits.date, from), lte(prospectVisits.date, to)));
}

export async function getIncomeForRange(userId: string, from: string, to: string) {
  return db
    .select()
    .from(dailyIncome)
    .where(and(eq(dailyIncome.userId, userId), gte(dailyIncome.date, from), lte(dailyIncome.date, to)));
}

export async function getIncomeForDate(userId: string, date: string) {
  const [row] = await db.select().from(dailyIncome).where(and(eq(dailyIncome.userId, userId), eq(dailyIncome.date, date)));
  return row ?? null;
}

// Total de "no" acumulados hasta hoy, para la meta de 100 antes del
// 1 de enero de 2027 (ver page.tsx) — sin rango de fecha: cuenta todo el
// histórico, la meta no reinicia por semana/mes.
export async function countTotalNo(userId: string) {
  const rows = await db
    .select({ id: prospectVisits.id })
    .from(prospectVisits)
    .where(and(eq(prospectVisits.userId, userId), eq(prospectVisits.resultado, "no")));
  return rows.length;
}

// Guarda/crea un renglón del modo "Pasar del papel" — llamado directo
// (no por <form>) desde PapelGrid en cada blur/click, con el estado
// COMPLETO del renglón (no parches): sin `id`, inserta y devuelve el id
// nuevo para que el cliente siga editando ese mismo renglón; con `id`,
// actualiza. Sin revalidatePath a propósito — PapelGrid mantiene su
// propio estado local mientras se edita, no necesita que el server
// refresque la pantalla a cada tecla/clic (ver comentario en PapelGrid).
export type VisitRowInput = {
  id?: string;
  date: string;
  zona: string | null;
  negocio: string;
  direccionDueno: string | null;
  hable: boolean;
  preguntoMolestia: boolean;
  ofreciServicio: boolean;
  resultado: "si" | "seg" | "no" | null;
  auditoria: boolean;
  proximoPaso: string | null;
  proximoPasoFecha: string | null;
};

export async function saveVisitRow(input: VisitRowInput): Promise<{ id: string }> {
  const userId = await requireUserId();
  const { id, ...rest } = input;
  if (!rest.date || !rest.negocio.trim()) throw new Error("Faltan datos");

  if (id) {
    await db.update(prospectVisits).set(rest).where(and(eq(prospectVisits.id, id), eq(prospectVisits.userId, userId)));
    return { id };
  }
  const [row] = await db.insert(prospectVisits).values({ userId, ...rest }).returning({ id: prospectVisits.id });
  return { id: row.id };
}

export async function deleteVisitById(id: string): Promise<void> {
  const userId = await requireUserId();
  await db.delete(prospectVisits).where(and(eq(prospectVisits.id, id), eq(prospectVisits.userId, userId)));
}

// Aplica una zona a TODOS los renglones de un día — "zona del día" en el
// modo "Pasar del papel" es un concepto de pantalla, no una columna
// nueva: sobrescribe prospect_visits.zona de cada renglón de esa fecha.
export async function setDayZona(date: string, zona: string | null): Promise<void> {
  const userId = await requireUserId();
  await db
    .update(prospectVisits)
    .set({ zona })
    .where(and(eq(prospectVisits.userId, userId), eq(prospectVisits.date, date)));
}

export async function saveDailyIncomePlain(date: string, monto: number, origen: string | null): Promise<void> {
  const userId = await requireUserId();
  if (!date || !Number.isFinite(monto) || monto < 0) throw new Error("Datos inválidos");
  await db
    .insert(dailyIncome)
    .values({ userId, date, monto, origen })
    .onConflictDoUpdate({ target: [dailyIncome.userId, dailyIncome.date], set: { monto, origen } });
}

// Todo lo que necesita PapelGridModal para abrirse desde el sub-hábito
// del Plan (habit-tree-dnd.tsx) o la tarjeta de Tu día — un solo viaje en
// vez de enhebrar settings/visitas/ingreso como props por componentes que
// no tienen nada que ver con Prospección.
export async function getPapelGridBundle(date: string) {
  const userId = await requireUserId();
  const yesterday = addDaysISO(date, -1);
  const [visits, income, settings, totalNoAll, yesterdayVisits] = await Promise.all([
    getVisitsForDate(userId, date),
    getIncomeForDate(userId, date),
    getProspectSettings(userId),
    countTotalNo(userId),
    getVisitsForDate(userId, yesterday),
  ]);
  const totalNoBeforeToday = totalNoAll - visits.filter((v) => v.resultado === "no").length;
  const yesterdayVisitados = yesterdayVisits.filter((v) => v.hable).length;
  return {
    visits,
    income,
    totalNoBeforeToday,
    yesterdayVisitados,
    metaDiaria: settings.metaDiaria,
    premios: [...settings.premios].sort((a, b) => a - b),
    minimoIngreso: settings.minimoIngreso,
  };
}

// "Seg" con próximo paso vencido (<= hoy) — para Pendientes del dashboard
// principal (ver lib/prospeccion/pending.ts, que llama esto).
export async function getOverdueSeguimientos(userId: string, today: string) {
  return db
    .select()
    .from(prospectVisits)
    .where(
      and(
        eq(prospectVisits.userId, userId),
        eq(prospectVisits.resultado, "seg"),
        lte(prospectVisits.proximoPasoFecha, today),
      ),
    )
    .orderBy(prospectVisits.proximoPasoFecha);
}
