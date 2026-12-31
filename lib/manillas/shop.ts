import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { braceletBeads, braceletDesigns, braceletShop } from "@/lib/db/schema/manillas";

/** La fila de quien administra /manillas: la primera que se creó. */
export async function getShop() {
  const [shop] = await db.select().from(braceletShop).orderBy(asc(braceletShop.createdAt)).limit(1);
  return shop ?? null;
}

/** La fila de esta persona como vendedora, o null si no vende en la tienda. */
export async function getSellerShop(userId: string) {
  const [shop] = await db.select().from(braceletShop).where(eq(braceletShop.userId, userId)).limit(1);
  return shop ?? null;
}

/** Los vendedores que `viewerId` puede ver: los que muestran sus piezas, y siempre los suyos. */
export async function getSellers(viewerId?: string) {
  const all = await db.select().from(braceletShop).orderBy(asc(braceletShop.createdAt));
  return all.filter((s) => s.isOpen || s.userId === viewerId);
}

export const sellerLabel = (s: { sellerName: string | null; brand: string }) => s.sellerName ?? s.brand;

export function getBeads(userId: string) {
  return db
    .select()
    .from(braceletBeads)
    .where(eq(braceletBeads.userId, userId))
    .orderBy(asc(braceletBeads.sortOrder), asc(braceletBeads.name));
}

export function getHiddenDesigns(userId: string) {
  return db
    .select()
    .from(braceletDesigns)
    .where(and(eq(braceletDesigns.userId, userId), eq(braceletDesigns.isPublished, false)))
    .orderBy(asc(braceletDesigns.sortOrder), asc(braceletDesigns.createdAt));
}

export function getPublishedDesigns(userId: string) {
  return db
    .select()
    .from(braceletDesigns)
    .where(and(eq(braceletDesigns.userId, userId), eq(braceletDesigns.isPublished, true)))
    .orderBy(asc(braceletDesigns.sortOrder), asc(braceletDesigns.createdAt));
}
