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

/** La tienda de esa dirección (`/manillas/<slug>`), o null si no hay. */
export async function getShopBySlug(slug: string) {
  const [shop] = await db.select().from(braceletShop).where(eq(braceletShop.slug, slug)).limit(1);
  return shop ?? null;
}

/** Las tiendas abiertas, para que quien compra escoja en cuál mirar. La de quien administra va primero. */
export async function getOpenShops() {
  return db.select().from(braceletShop).where(eq(braceletShop.isOpen, true)).orderBy(asc(braceletShop.createdAt));
}

export async function getShopById(id: string) {
  const [shop] = await db.select().from(braceletShop).where(eq(braceletShop.id, id)).limit(1);
  return shop ?? null;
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
