import { asc } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { bookstore } from "@/lib/db/schema/libreria";

/** La librería es una sola: la crea la primera cuenta del panel que guarda sus ajustes. */
export async function getBookstore() {
  const [shop] = await db.select().from(bookstore).orderBy(asc(bookstore.createdAt)).limit(1);
  return shop ?? null;
}
