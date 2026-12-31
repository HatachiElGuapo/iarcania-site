"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import type { ActionResult } from "@/app/dashboard/manillas/actions";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { bookOrders, bookstore } from "@/lib/db/schema/libreria";
import { BOOKS } from "@/lib/libreria/books";
import { bookstoreUserId } from "@/lib/libreria/session";
import { getBookstore } from "@/lib/libreria/shop";
import { whatsappNumber } from "@/lib/manillas/pattern";

const fail = (error: string): ActionResult => ({ ok: false, error });
const text = (fd: FormData, key: string, max: number) => String(fd.get(key) ?? "").trim().slice(0, max);

/** La librería de quien llama. Un vendedor de manillas también tiene sesión, pero esto no es suyo. */
async function own() {
  const userId = bookstoreUserId(await auth());
  if (!userId) throw new Error("No autorizado");
  const shop = await getBookstore();
  if (shop && shop.userId !== userId) throw new Error("No autorizado");
  return { userId, shop };
}

function refresh() {
  revalidatePath("/dashboard/libreria");
  revalidatePath("/libreria");
}

export async function saveBookstore(fd: FormData): Promise<ActionResult> {
  const { userId, shop } = await own();
  const rawPhone = text(fd, "whatsapp", 30);
  const whatsapp = rawPhone ? whatsappNumber(rawPhone) : null;
  if (rawPhone && !whatsapp) return fail("Ese WhatsApp no parece válido.");
  if (shop?.isOpen && !whatsapp) return fail("Mientras esté abierta hace falta un WhatsApp.");
  const values = { whatsapp, about: text(fd, "about", 600) || null };
  await db.insert(bookstore).values({ userId, ...values }).onConflictDoUpdate({ target: bookstore.userId, set: values });
  refresh();
  return { ok: true, message: "Ajustes guardados." };
}

export async function setBookstoreOpen(fd: FormData): Promise<ActionResult> {
  const { userId, shop } = await own();
  const isOpen = fd.get("open") === "1";
  if (isOpen && !shop?.whatsapp) return fail("Antes de abrir, guarda tu WhatsApp para pedidos.");
  await db.update(bookstore).set({ isOpen }).where(eq(bookstore.userId, userId));
  refresh();
  return { ok: true, message: isOpen ? "Librería abierta al público." : "Librería cerrada." };
}

export async function setBookSold(fd: FormData): Promise<ActionResult> {
  const { userId, shop } = await own();
  const id = text(fd, "id", 40);
  const book = BOOKS.find((b) => b.id === id && !b.keep);
  if (!shop || !book) return fail("No encontré ese libro.");
  const isSold = fd.get("sold") === "1";
  const others = shop.sold.filter((x) => x !== id);
  await db.update(bookstore).set({ sold: isSold ? [...others, id] : others }).where(eq(bookstore.userId, userId));
  refresh();
  return { ok: true, message: isSold ? `«${book.title}» quedó como vendido.` : `«${book.title}» vuelve a estar a la venta.` };
}

export async function setBookOrderDone(fd: FormData): Promise<ActionResult> {
  const { userId } = await own();
  const id = text(fd, "id", 36);
  if (!/^[0-9a-f-]{36}$/.test(id)) return fail("No encontré ese pedido.");
  const isDone = fd.get("done") === "1";
  await db.update(bookOrders).set({ isDone }).where(and(eq(bookOrders.id, id), eq(bookOrders.userId, userId)));
  refresh();
  return { ok: true, message: isDone ? "Pedido terminado." : "El pedido vuelve a estar pendiente." };
}
