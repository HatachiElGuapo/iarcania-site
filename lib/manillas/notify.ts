import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { braceletNotices } from "@/lib/db/schema/manillas";

// Aviso por WhatsApp a quien vende, desde el número del Agente CEO. Dos caminos:
// - Cuenta del panel con `whatsapp_phone`: una fila en `reminders`, que envía el
//   flujo de n8n «Recordatorios en tiempo real». Esa columna no está en el
//   esquema de Drizzle: la maneja el agente.
// - Los demás vendedores: una fila en `bracelet_notices` con el WhatsApp de sus
//   Ajustes, que envía el flujo «Avisos a vendedores de manillas». Nunca
//   ponerles `whatsapp_phone`: con ese teléfono el Agente CEO reconoce a las personas.

/** El WhatsApp de la cuenta del panel, o null si no tiene. */
async function panelPhone(userId: string): Promise<string | null> {
  try {
    const rows = await db.execute<{ phone: string | null }>(
      sql`select whatsapp_phone as phone from "user" where id = ${userId}`,
    );
    return rows[0]?.phone?.trim() || null;
  } catch {
    return null; // una base sin esa columna (la local)
  }
}

/** A qué WhatsApp le llegan los avisos a esta persona, o null si no tiene. */
export const noticePhone = async (userId: string, shopWhatsapp: string | null = null) =>
  (await panelPhone(userId)) ?? shopWhatsapp;

/** Nunca lanza: si el aviso falla, el pedido ya quedó guardado en el taller. */
export async function notifySeller(userId: string, message: string, shopWhatsapp: string | null = null) {
  try {
    // Sin teléfono de cuenta no va a `reminders`: el flujo la reintentaría siempre y frenaría los demás recordatorios.
    if (await panelPhone(userId)) {
      await db.execute(sql`insert into reminders (user_id, message, remind_at) values (${userId}, ${message}, now())`);
    } else if (shopWhatsapp) {
      await db.insert(braceletNotices).values({ userId, phone: shopWhatsapp, message });
    }
  } catch (e) {
    console.error("No se pudo avisar del pedido", e);
  }
}
