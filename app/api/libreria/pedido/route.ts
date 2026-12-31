import { and, count, eq, gte } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { bookOrders } from "@/lib/db/schema/libreria";
import { BOOKS, bookState, orderMessage } from "@/lib/libreria/books";
import { BOOKS_HOST, BOOKS_PANEL } from "@/lib/libreria/host";
import { bookNotice } from "@/lib/libreria/notice";
import { bookstoreUserId } from "@/lib/libreria/session";
import { getBookstore } from "@/lib/libreria/shop";
import { clientIp } from "@/lib/manillas/host";
import { notifySeller } from "@/lib/manillas/notify";
import { whatsappNumber } from "@/lib/manillas/pattern";
import { throttle } from "@/lib/throttle";

// Pública: la puede llamar cualquiera. Los libros y los precios salen de
// books.json, nunca de lo que manda el navegador.
const tooMany = throttle(6, 10 * 60_000);
const PER_HOUR = 60;
const NOTICES_PER_HOUR = 10;

const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status });

export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return fail("Pedido no válido.", 415);
  const raw = await req.text();
  if (raw.length > 8000) return fail("Pedido no válido.", 413);
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw);
  } catch {
    return fail("Pedido no válido.");
  }
  // `website` es la trampa para bots: el campo está oculto.
  if (typeof input !== "object" || input === null || input.website || !Array.isArray(input.ids)) return fail("Pedido no válido.");

  const [shop, session] = await Promise.all([getBookstore(), auth()]);
  if (!shop || (!shop.isOpen && shop.userId !== bookstoreUserId(session))) return fail("La librería está cerrada por ahora.", 403);

  const ids: unknown[] = input.ids;
  const books = BOOKS.filter((b) => ids.includes(b.id) && bookState(b, shop.sold) === "venta").map(({ id, title, author, price }) => ({ id, title, author, price }));
  if (!books.length || books.length !== new Set(ids).size) return fail("Alguno de esos libros ya no está disponible. Recarga la página y revisa tu bolsa.", 409);
  const name = String(input.name ?? "").trim().slice(0, 60);
  const phone = whatsappNumber(String(input.phone ?? "").slice(0, 30));
  const notes = String(input.notes ?? "").trim().slice(0, 300) || null;
  if (!name) return fail("Escribe tu nombre.");
  if (!phone) return fail("Revisa tu número de WhatsApp: deben ser 10 dígitos, o con indicativo si es de otro país.");

  if (tooMany(clientIp(req.headers))) return fail("Hiciste varios pedidos seguidos. Espera unos minutos e inténtalo de nuevo.", 429);
  const [{ n }] = await db
    .select({ n: count() })
    .from(bookOrders)
    .where(and(eq(bookOrders.userId, shop.userId), gte(bookOrders.createdAt, new Date(Date.now() - 3_600_000))));
  if (n >= PER_HOUR) return fail("Hay muchos pedidos en este momento. Inténtalo más tarde.", 429);

  const [order] = await db
    .insert(bookOrders)
    .values({ userId: shop.userId, customerName: name, customerPhone: phone, notes, books })
    .returning({ number: bookOrders.number });

  if (n < NOTICES_PER_HOUR) {
    await notifySeller(shop.userId, bookNotice({ number: order.number, customer: name, phone, books, notes, url: `https://${BOOKS_HOST}${BOOKS_PANEL}` }));
  }
  const message = `Hola, soy ${name}. Hice el pedido #${order.number}.\n${orderMessage(books)}${notes ? `\nNotas: ${notes}` : ""}`;
  return Response.json({
    ok: true,
    number: order.number,
    whatsappUrl: shop.whatsapp && `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(message)}`,
  });
}
