import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

// Aviso por WhatsApp a quien vende. Usa la fila de `reminders` que el flujo de
// n8n «Recordatorios en tiempo real» revisa cada minuto y envía desde el número
// del Agente CEO al `whatsapp_phone` de la cuenta. Esa columna no está en el
// esquema de Drizzle: la maneja el agente.

/** A qué WhatsApp le llegan los avisos a esta persona, o null si no tiene. */
export async function noticePhone(userId: string): Promise<string | null> {
  try {
    const rows = await db.execute<{ phone: string | null }>(
      sql`select whatsapp_phone as phone from "user" where id = ${userId}`,
    );
    return rows[0]?.phone?.trim() || null;
  } catch {
    return null; // una base sin esa columna (la local)
  }
}

/** Nunca lanza: si el aviso falla, el pedido ya quedó guardado en el taller. */
export async function notifySeller(userId: string, message: string) {
  try {
    // Sin teléfono no se crea la fila: el flujo la reintentaría siempre y frenaría los demás recordatorios.
    if (!(await noticePhone(userId))) return;
    await db.execute(sql`insert into reminders (user_id, message, remind_at) values (${userId}, ${message}, now())`);
  } catch (e) {
    console.error("No se pudo avisar del pedido", e);
  }
}
