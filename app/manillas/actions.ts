"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { and, count, eq, gte, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { braceletDesigns, braceletOrders } from "@/lib/db/schema/manillas";
import { notifySeller } from "@/lib/manillas/notify";
import { workshopUserId } from "@/lib/manillas/session";
import { getBeads, getSellerShop, getSellers, getShop, sellerLabel } from "@/lib/manillas/shop";
import { clientIp, publicOrigin, trackPath } from "@/lib/manillas/host";
import { SAMPLE_DESIGNS } from "@/lib/manillas/motifs";
import {
  MAX_QUANTITY,
  WRIST_SIZES,
  countBeads,
  customPrice,
  isRecolor,
  parsePattern,
  priceLabel,
  recolorName,
  whatsappNumber,
  type Pattern,
} from "@/lib/manillas/pattern";

// /manillas es pública: estas acciones las puede llamar cualquiera. Todo se
// valida acá y el precio SIEMPRE se calcula en el servidor.

export type OrderInput = {
  sellerId: string | null; // quién teje un diseño propio; si es de catálogo, manda el dueño del diseño
  designId: string | null; // el diseño de catálogo (o del que partió el propio)
  pattern: Pattern | null; // null = el de catálogo tal cual
  wristCm: number;
  quantity: number;
  name: string;
  phone: string;
  notes: string;
  website: string; // trampa para bots: el campo está oculto
};

export type OrderResult =
  | { ok: true; number: number; trackPath: string; message: string; whatsappUrl: string; seller: string; paymentInfo: string | null }
  | { ok: false; error: string };

const fail = (error: string): OrderResult => ({ ok: false, error });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Freno contra envíos en ráfaga. En memoria a propósito: es un solo proceso
// (standalone) y perder la cuenta en un reinicio no importa. El tope por hora
// de abajo sí sale de la base.
const WINDOW_MS = 10 * 60_000;
const PER_IP = 6;
const PER_HOUR = 60;
const NOTICES_PER_HOUR = 10; // si alguien manda pedidos en ráfaga, que no te llene el WhatsApp
const recent = new Map<string, number[]>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= PER_IP) return true;
  recent.set(ip, [...hits, now]);
  return false;
}

export async function createOrder(input: OrderInput): Promise<OrderResult> {
  if (typeof input !== "object" || input === null) return fail("Pedido no válido.");
  if (input.website) return fail("Pedido no válido.");

  const [main, session] = await Promise.all([getShop(), auth()]);
  if (!main) return fail("La tienda todavía no está disponible.");
  const viewerId = workshopUserId(session) ?? undefined;
  const sellers = await getSellers(viewerId);
  if (!main.isOpen && !sellers.some((x) => x.userId === viewerId)) return fail("La tienda está cerrada por ahora.");

  const name = String(input.name ?? "").trim().slice(0, 60);
  const phone = whatsappNumber(String(input.phone ?? "").slice(0, 30));
  const notes = String(input.notes ?? "").trim().slice(0, 300) || null;
  const { wristCm, quantity } = input;
  if (!name) return fail("Escribe tu nombre.");
  if (!phone) return fail("Revisa tu número de WhatsApp: deben ser 10 dígitos, o con indicativo si es de otro país.");
  if (!WRIST_SIZES.includes(wristCm)) return fail("Elige una talla de muñeca.");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    return fail(`La cantidad va de 1 a ${MAX_QUANTITY}.`);
  }

  // Las muestras solo se pueden pedir en la vista previa de quien administra.
  const sample = main.isOpen || viewerId !== main.userId ? undefined : SAMPLE_DESIGNS.find((d) => d.id === input.designId);
  const [saved] =
    typeof input.designId === "string" && UUID.test(input.designId)
      ? await db
          .select()
          .from(braceletDesigns)
          .where(
            and(
              eq(braceletDesigns.id, input.designId),
              inArray(braceletDesigns.userId, sellers.map((x) => x.userId)),
              eq(braceletDesigns.isPublished, true),
            ),
          )
          .limit(1)
      : [];
  const design = saved ?? sample;
  // El pedido (y su pago) es de quien vende la pieza.
  const shop = saved
    ? sellers.find((x) => x.userId === saved.userId)
    : sample
      ? main
      : sellers.find((x) => x.id === input.sellerId);
  if (!shop) return fail("Esa manilla ya no está en el catálogo.");
  const beads = await getBeads(shop.userId);

  let pattern: Pattern;
  let designName: string;
  let unitPrice: number | null;
  if (input.pattern) {
    const parsed = parsePattern(input.pattern, new Set(beads.map((b) => b.code)));
    if (!parsed) return fail("No pudimos leer tu diseño. Vuelve a abrir el diseñador.");
    pattern = parsed;
    const from = design?.pattern;
    // Cambiarle los colores a una figura lleva el mismo trabajo: mismo precio.
    const recolored = !!from && isRecolor(from, parsed);
    designName = recolored ? recolorName(design.name, from, parsed) : "Diseño propio";
    unitPrice = recolored ? design.price : customPrice(parsed, wristCm, shop);
  } else {
    if (!design) return fail("Esa manilla ya no está en el catálogo.");
    pattern = design.pattern;
    designName = design.name;
    unitPrice = design.price;
  }

  const h = await headers();
  const ip = clientIp(h);
  if (tooMany(ip)) return fail("Hiciste varios pedidos seguidos. Espera unos minutos e inténtalo de nuevo.");
  const [{ n }] = await db
    .select({ n: count() })
    .from(braceletOrders)
    .where(
      and(
        eq(braceletOrders.userId, shop.userId),
        gte(braceletOrders.createdAt, new Date(Date.now() - 3_600_000)),
      ),
    );
  if (n >= PER_HOUR) return fail("Hay muchos pedidos en este momento. Inténtalo más tarde.");

  const [order] = await db
    .insert(braceletOrders)
    .values({
      userId: shop.userId,
      designId: saved?.id ?? null,
      designName,
      pattern,
      customerName: name,
      customerPhone: phone,
      wristCm,
      quantity,
      unitPrice,
      notes,
    })
    .returning({ id: braceletOrders.id, number: braceletOrders.number });

  const nameOf = new Map(beads.map((b) => [b.code, b.name]));
  const message = [
    `Hola, soy ${name}. Hice el pedido #${order.number}:`,
    `${quantity} ${pattern.earring ? (quantity === 1 ? "par" : "pares") : ""} x ${designName}`.replace("  ", " "),
    ...(pattern.earring ? [] : [`Muñeca: ${wristCm} cm`]),
    `Colores: ${Object.keys(countBeads(pattern, wristCm)).map((c) => nameOf.get(c) ?? c).join(", ")}`,
    ...(notes ? [`Notas: ${notes}`] : []),
    `Total: ${unitPrice == null ? "por confirmar" : priceLabel(unitPrice * quantity)}`,
    `Cómo va: ${publicOrigin(h.get("host"))}${trackPath(order.id)}`,
  ].join("\n");

  if (n < NOTICES_PER_HOUR) {
    await notifySeller(
      shop.userId,
      [
        `Nuevo encargo #${order.number} en ${main.brand}`,
        `${name} quiere ${quantity} x ${designName}${pattern.earring ? "" : `, muñeca de ${wristCm} cm`}`,
        `Total: ${unitPrice == null ? "por confirmar" : priceLabel(unitPrice * quantity)}`,
        ...(notes ? [`Notas: ${notes}`] : []),
        `Escríbele: https://wa.me/${phone}`,
        `Ver el pedido: ${publicOrigin(h.get("host"))}/dashboard/manillas`,
      ].join("\n"),
    );
  }

  revalidatePath("/dashboard/manillas");
  return {
    ok: true,
    number: order.number,
    trackPath: trackPath(order.id),
    message,
    whatsappUrl: `https://wa.me/${shop.whatsapp ?? ""}?text=${encodeURIComponent(message)}`,
    seller: sellerLabel(shop),
    // Sin precio acordado todavía no hay nada que pagar.
    paymentInfo: unitPrice == null ? null : shop.paymentInfo,
  };
}

export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

/** Solo quien vende en la tienda: guarda en su catálogo lo que hay en el diseñador como manilla nueva, sin publicar. */
export async function saveDesign(input: {
  name: string;
  pattern: Pattern;
}): Promise<SaveResult> {
  const userId = workshopUserId(await auth());
  const shop = userId ? await getSellerShop(userId) : null;
  if (!shop) return { ok: false, error: "No autorizado." };
  const name = String(input?.name ?? "").trim().slice(0, 60);
  if (!name) return { ok: false, error: "Ponle un nombre." };
  const beads = await getBeads(shop.userId);
  const pattern = parsePattern(input?.pattern, new Set(beads.map((b) => b.code)));
  if (!pattern) return { ok: false, error: "No se pudo guardar: revisa que todos los colores estén en tu inventario." };
  const [row] = await db
    .insert(braceletDesigns)
    .values({ userId: shop.userId, name, pattern })
    .returning({ id: braceletDesigns.id });
  revalidatePath("/dashboard/manillas");
  return { ok: true, id: row.id };
}

/** Guarda en una manilla propia el tejido corregido. Los pedidos ya hechos conservan el suyo. */
export async function updateDesignPattern(input: { id: string; pattern: Pattern }): Promise<SaveResult> {
  const userId = workshopUserId(await auth());
  const shop = userId ? await getSellerShop(userId) : null;
  if (!shop) return { ok: false, error: "No autorizado." };
  const id = String(input?.id ?? "");
  if (!UUID.test(id)) return { ok: false, error: "No encontré ese diseño." };
  const beads = await getBeads(shop.userId);
  const pattern = parsePattern(input?.pattern, new Set(beads.map((b) => b.code)));
  if (!pattern) return { ok: false, error: "No se pudo guardar: revisa que todos los colores estén en tu inventario." };
  const [row] = await db
    .update(braceletDesigns)
    .set({ pattern })
    .where(and(eq(braceletDesigns.id, id), eq(braceletDesigns.userId, shop.userId)))
    .returning({ id: braceletDesigns.id });
  if (!row) return { ok: false, error: "No encontré ese diseño." };
  revalidatePath("/dashboard/manillas");
  return { ok: true, id };
}
