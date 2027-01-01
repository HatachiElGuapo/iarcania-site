"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { SELLER_ROLE } from "@/lib/auth.config";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema/auth";
import {
  braceletBeads,
  braceletDesigns,
  braceletInvites,
  braceletPasswordResets,
  braceletPhotos,
  braceletOrders,
  braceletShop,
} from "@/lib/db/schema/manillas";
import { MAX_PHOTO_BYTES, isJpeg, photoPath } from "@/lib/manillas/piece-photo";
import { BAN_PATTERN } from "@/lib/manillas/ban";
import { STARTER_BEADS } from "@/lib/manillas/motifs";
import {
  countBeads,
  isPhotoOnly,
  nextStatus,
  parseMoney,
  photoOnlyPattern,
  whatsappNumber,
  type OrderStatus,
} from "@/lib/manillas/pattern";
import { hashInvite } from "@/lib/manillas/invites";
import { workshopUserId } from "@/lib/manillas/session";
import { getSellerShop, getShop, sellerLabel } from "@/lib/manillas/shop";
import { NOTEBOOK_DESIGNS } from "@/lib/manillas/sketches";

// `short` = faltan cuentas: la pantalla ofrece empezar de todas formas.
export type ActionResult = { ok: true; message?: string } | { ok: false; error: string; short?: boolean };

const fail = (error: string): ActionResult => ({ ok: false, error });
const text = (fd: FormData, key: string, max: number) => String(fd.get(key) ?? "").trim().slice(0, max);

async function requireUserId() {
  const userId = workshopUserId(await auth());
  if (!userId) throw new Error("No autenticado");
  return userId;
}

function refresh() {
  revalidatePath("/dashboard/manillas");
  revalidatePath("/manillas");
}

export async function createShop(): Promise<ActionResult> {
  const userId = await requireUserId();
  // /manillas es una sola: la primera persona que la crea es la dueña.
  if (await getShop()) return fail("La tienda ya existe.");
  await db.transaction(async (tx) => {
    await tx.insert(braceletShop).values({ userId });
    await tx
      .insert(braceletBeads)
      .values(STARTER_BEADS.map((b, i) => ({ ...b, userId, sortOrder: i })));
    await tx.insert(braceletDesigns).values({
      userId,
      name: "Ban",
      theme: "Anime",
      description: "De Nanatsu no Taizai.",
      price: 100000,
      photo: "/manillas/ban.jpg",
      pattern: BAN_PATTERN,
      isPublished: true,
    });
  });
  refresh();
  return { ok: true, message: "Tienda creada. Sigue cerrada hasta que la abras." };
}

export async function updateShop(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const shop = await getSellerShop(userId);
  if (!shop) return fail("No encontré tu tienda.");
  const brand = text(fd, "brand", 60);
  if (!brand) return fail("Ponle un nombre a la tienda.");
  const sellerName = text(fd, "sellerName", 40) || null;
  const paymentInfo = text(fd, "paymentInfo", 200) || null;
  const deliveryInfo = text(fd, "deliveryInfo", 300) || null;
  const rawPhone = text(fd, "whatsapp", 30);
  const whatsapp = rawPhone ? whatsappNumber(rawPhone) : null;
  if (rawPhone && !whatsapp) return fail("Ese WhatsApp no parece válido.");
  const basePrice = parseMoney(text(fd, "basePrice", 20));
  const beadPrice = parseMoney(text(fd, "beadPrice", 20));
  const beadCost = parseMoney(text(fd, "beadCost", 20));
  const kitCost = parseMoney(text(fd, "kitCost", 20));
  if (basePrice === undefined || beadPrice === undefined || beadCost === undefined || kitCost === undefined) {
    return fail("Revisa los valores en pesos.");
  }
  if (shop.isOpen && !whatsapp) return fail("Mientras tu tienda esté abierta hace falta un WhatsApp.");
  await db
    .update(braceletShop)
    .set({ brand, sellerName, whatsapp, paymentInfo, deliveryInfo, basePrice, beadPrice, beadCost, kitCost })
    .where(eq(braceletShop.userId, userId));
  refresh();
  return { ok: true, message: "Ajustes guardados." };
}

export async function setShopOpen(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const open = fd.get("open") === "1";
  const shop = await getSellerShop(userId);
  if (!shop) return fail("No encontré tu tienda.");
  if (open) {
    if (!shop.whatsapp) return fail("Antes de abrir, guarda tu WhatsApp para pedidos.");
    const [published] = await db
      .select({ id: braceletDesigns.id })
      .from(braceletDesigns)
      .where(and(eq(braceletDesigns.userId, userId), eq(braceletDesigns.isPublished, true)))
      .limit(1);
    if (!published) return fail("Antes de abrir, publica al menos una manilla.");
  }
  await db.update(braceletShop).set({ isOpen: open }).where(eq(braceletShop.userId, userId));
  refresh();
  return { ok: true, message: open ? "Tienda abierta al público." : "Tienda cerrada." };
}

/** Sube una pieza ya hecha: solo foto, nombre y precio. La foto llega achicada y en JPEG desde el navegador. */
export async function addPhotoDesign(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const shop = await getSellerShop(userId);
  if (!shop) return fail("No encontré tu tienda.");
  const name = text(fd, "name", 60);
  if (!name) return fail("Ponle un nombre.");
  const price = parseMoney(text(fd, "price", 20));
  if (price === undefined) return fail("Revisa el precio.");
  const file = fd.get("photo");
  if (!(file instanceof Blob) || !file.size) return fail("Escoge una foto.");
  if (file.size > MAX_PHOTO_BYTES) return fail("La foto pesa demasiado.");
  const data = Buffer.from(await file.arrayBuffer());
  if (!isJpeg(data)) return fail("Esa foto no se puede usar.");
  const isPublished = fd.get("isPublished") === "on";
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(braceletDesigns).values({
      id,
      userId,
      name,
      price,
      description: text(fd, "description", 200) || null,
      photo: photoPath(id, Date.now()),
      pattern: photoOnlyPattern(fd.get("kind") !== "manilla", fd.get("kind") === "arete"),
      isPublished,
    });
    await tx.insert(braceletPhotos).values({ designId: id, data });
  });
  refresh();
  if (!isPublished) return { ok: true, message: `${name} quedó guardada, sin publicar.` };
  return {
    ok: true,
    message: shop.isOpen ? `${name} ya está en tu tienda.` : `${name} quedó lista. Se verá cuando toques «Abrir al público».`,
  };
}

export async function updateDesign(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const id = text(fd, "id", 40);
  const name = text(fd, "name", 60);
  if (!name) return fail("El nombre es obligatorio.");
  const price = parseMoney(text(fd, "price", 20));
  if (price === undefined) return fail("Revisa el precio.");
  await db
    .update(braceletDesigns)
    .set({
      name,
      price,
      theme: text(fd, "theme", 30) || null,
      description: text(fd, "description", 200) || null,
      isPublished: fd.get("isPublished") === "on",
    })
    .where(and(eq(braceletDesigns.id, id), eq(braceletDesigns.userId, userId)));
  refresh();
  return { ok: true, message: "Manilla guardada." };
}

/** Publica todas tus piezas, o las quita todas de la tienda. */
export async function publishAll(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const isPublished = fd.get("publish") === "1";
  await db.update(braceletDesigns).set({ isPublished }).where(eq(braceletDesigns.userId, userId));
  refresh();
  return { ok: true, message: isPublished ? "Todas publicadas. Quita las que no quieras vender." : "Ya no hay piezas tuyas en la tienda." };
}

export async function removePhoto(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const id = text(fd, "id", 40);
  const [piece] = await db
    .select({ pattern: braceletDesigns.pattern })
    .from(braceletDesigns)
    .where(and(eq(braceletDesigns.id, id), eq(braceletDesigns.userId, userId)));
  if (piece && isPhotoOnly(piece.pattern)) return fail("Esta pieza solo tiene su foto: cámbiala o elimina la pieza.");
  const removed = await db.transaction(async (tx) => {
    const [design] = await tx
      .update(braceletDesigns)
      .set({ photo: null })
      .where(and(eq(braceletDesigns.id, id), eq(braceletDesigns.userId, userId)))
      .returning({ id: braceletDesigns.id });
    if (design) await tx.delete(braceletPhotos).where(eq(braceletPhotos.designId, design.id));
    return !!design;
  });
  if (!removed) return fail("No encontré esa pieza.");
  refresh();
  return { ok: true, message: "Foto quitada." };
}

export async function deleteDesign(fd: FormData) {
  const userId = await requireUserId();
  await db
    .delete(braceletDesigns)
    .where(and(eq(braceletDesigns.id, text(fd, "id", 40)), eq(braceletDesigns.userId, userId)));
  refresh();
}

export async function setBeadStock(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const stock = Number(text(fd, "stock", 10));
  if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) return fail("Revisa la cantidad.");
  await db
    .update(braceletBeads)
    .set({ stock })
    .where(and(eq(braceletBeads.id, text(fd, "id", 40)), eq(braceletBeads.userId, userId)));
  refresh();
  return { ok: true, message: "Inventario actualizado." };
}

export async function addBead(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const name = text(fd, "name", 30);
  const hex = text(fd, "hex", 7);
  const code = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!code) return fail("Ponle un nombre al color.");
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return fail("Elige un color.");
  const added = await db
    .insert(braceletBeads)
    .values({ userId, code, name, hex, sortOrder: 100 })
    .onConflictDoNothing()
    .returning({ id: braceletBeads.id });
  if (!added.length) return fail("Ya tienes un color con ese nombre.");
  refresh();
  return { ok: true, message: `Color ${name} agregado.` };
}

export async function advanceOrder(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const id = text(fd, "id", 40);
  const seen = text(fd, "status", 20) as OrderStatus;
  const force = fd.get("force") === "1";
  const next = nextStatus(seen);
  if (!next) return fail("Ese pedido ya está entregado.");

  const result = await db.transaction(async (tx): Promise<ActionResult> => {
    // El WHERE incluye el estado que se vio en pantalla: un doble clic no
    // avanza dos pasos ni descuenta las cuentas dos veces.
    const [order] = await tx
      .update(braceletOrders)
      .set({ status: next })
      .where(
        and(eq(braceletOrders.id, id), eq(braceletOrders.userId, userId), eq(braceletOrders.status, seen)),
      )
      .returning();
    if (!order) return fail("Ese pedido ya había cambiado.");
    if (next !== "en_produccion") return { ok: true };

    const need = Object.entries(countBeads(order.pattern, order.wristCm)).map(
      ([code, n]) => [code, n * order.quantity] as const,
    );
    const beads = await tx
      .select()
      .from(braceletBeads)
      .where(
        and(
          eq(braceletBeads.userId, userId),
          inArray(
            braceletBeads.code,
            need.map(([code]) => code),
          ),
        ),
      )
      .orderBy(braceletBeads.id)
      .for("update");
    const byCode = new Map(beads.map((b) => [b.code, b]));
    const missing = need.flatMap(([code, n]) => {
      const have = byCode.get(code)?.stock ?? 0;
      return have < n ? [`${(n - have).toLocaleString("es-CO")} de ${byCode.get(code)?.name ?? code}`] : [];
    });
    if (missing.length && !force) throw new ShortError(`Faltan cuentas: ${missing.join(", ")}.`);
    for (const [code, n] of need) {
      const bead = byCode.get(code);
      if (!bead) continue;
      await tx
        .update(braceletBeads)
        .set({ stock: sql`greatest(${braceletBeads.stock} - ${n}, 0)` })
        .where(eq(braceletBeads.id, bead.id));
    }
    return { ok: true, message: need.length ? "En producción. Descontamos las cuentas del inventario." : "En producción." };
  }).catch((e: unknown): ActionResult => {
    if (e instanceof ShortError) return { ok: false, error: e.message, short: true };
    throw e;
  });
  if (result.ok) refresh();
  return result;
}

// Se lanza (no se devuelve) para que la transacción deshaga el cambio de estado.
class ShortError extends Error {}

export async function setOrderPrice(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const unitPrice = parseMoney(text(fd, "unitPrice", 20));
  if (unitPrice === undefined) return fail("Revisa el precio.");
  await db
    .update(braceletOrders)
    .set({ unitPrice })
    .where(and(eq(braceletOrders.id, text(fd, "id", 40)), eq(braceletOrders.userId, userId)));
  refresh();
  return { ok: true, message: "Precio del pedido guardado." };
}

export async function deleteOrder(fd: FormData) {
  const userId = await requireUserId();
  await db
    .delete(braceletOrders)
    .where(and(eq(braceletOrders.id, text(fd, "id", 40)), eq(braceletOrders.userId, userId)));
  refresh();
}

/** Guarda los diseños del cuaderno, sin publicar, y agrega los colores que falten. */
export async function addNotebookDesigns(): Promise<ActionResult> {
  const userId = await requireUserId();
  if ((await getShop())?.userId !== userId) return fail("No autorizado.");
  await db.transaction(async (tx) => {
    const [beads, designs] = await Promise.all([
      tx.select({ code: braceletBeads.code }).from(braceletBeads).where(eq(braceletBeads.userId, userId)),
      // De cualquier vendedor: los que ya le pasaste a otra persona no se vuelven a guardar.
      tx.select({ name: braceletDesigns.name }).from(braceletDesigns),
    ]);
    const codes = new Set(beads.map((b) => b.code));
    const names = new Set(designs.map((d) => d.name));
    const newBeads = STARTER_BEADS.filter((b) => !codes.has(b.code));
    const newDesigns = NOTEBOOK_DESIGNS.filter((d) => !names.has(d.name));
    if (newBeads.length) {
      await tx
        .insert(braceletBeads)
        .values(newBeads.map((b, i) => ({ ...b, userId, sortOrder: beads.length + i })))
        .onConflictDoNothing();
    }
    if (newDesigns.length) {
      await tx
        .insert(braceletDesigns)
        // Todas comparten created_at: sin sortOrder saldrían en cualquier orden.
        .values(newDesigns.map(({ id: _id, ...d }, i) => ({ ...d, userId, sortOrder: designs.length + i })));
    }
  });
  refresh();
  revalidatePath("/dashboard/manillas/tejer");
  return { ok: true, message: "Listos en tu catálogo, sin publicar todavía." };
}

const INVITE_DAYS = 7;

/** Crea un enlace de un solo uso para que otra persona venda en la tienda con su propia cuenta. */
export async function inviteSeller(
  sellerName: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const userId = await requireUserId();
  if ((await getShop())?.userId !== userId) return { ok: false, error: "No autorizado." };
  const name = String(sellerName ?? "").trim().slice(0, 40);
  if (!name) return { ok: false, error: "Escribe el nombre de la persona." };
  const token = randomBytes(24).toString("base64url");
  await db.insert(braceletInvites).values({
    userId,
    sellerName: name,
    tokenHash: hashInvite(token),
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
  });
  return { ok: true, path: `/manillas/unirse/${token}` };
}

const RESET_HOURS = 24;

/** Enlace de un solo uso para que un vendedor ponga una contraseña nueva. Solo lo crea quien administra. */
export async function resetSellerPassword(
  sellerId: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const userId = await requireUserId();
  if ((await getShop())?.userId !== userId) return { ok: false, error: "No autorizado." };
  const [seller] = await db
    .select({ id: users.id, role: users.role })
    .from(braceletShop)
    .innerJoin(users, eq(users.id, braceletShop.userId))
    .where(eq(braceletShop.id, String(sellerId ?? "").slice(0, 40)))
    .limit(1);
  if (!seller) return { ok: false, error: "No encontré a ese vendedor." };
  // Una cuenta que también entra al panel no se toca desde la tienda.
  if (seller.role !== SELLER_ROLE) return { ok: false, error: "Esa cuenta también usa el panel: su contraseña no se cambia desde aquí." };
  const token = randomBytes(24).toString("base64url");
  await db.transaction(async (tx) => {
    await tx.delete(braceletPasswordResets).where(eq(braceletPasswordResets.userId, seller.id));
    await tx.insert(braceletPasswordResets).values({
      userId: seller.id,
      tokenHash: hashInvite(token),
      expiresAt: new Date(Date.now() + RESET_HOURS * 3_600_000),
    });
  });
  return { ok: true, path: `/manillas/clave/${token}` };
}

/** Pasa un diseño a otro vendedor, sin publicar. Lo hace quien administra, y solo con los suyos. */
export async function giveDesign(fd: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const sellerId = text(fd, "sellerId", 40);
  if ((await getShop())?.userId !== userId) return fail("No autorizado.");
  if (!sellerId) return fail("Elige a quién se lo pasas.");
  const [to] = await db.select().from(braceletShop).where(eq(braceletShop.id, sellerId)).limit(1);
  if (!to || to.userId === userId) return fail("No encontré a ese vendedor.");
  const moved = await db.transaction(async (tx) => {
    const [design] = await tx
      .update(braceletDesigns)
      .set({ userId: to.userId, isPublished: false })
      .where(and(eq(braceletDesigns.id, text(fd, "id", 40)), eq(braceletDesigns.userId, userId)))
      .returning();
    if (!design) return null;
    // Los colores que le falten entran a su inventario en cero.
    const colors = await tx
      .select()
      .from(braceletBeads)
      .where(and(eq(braceletBeads.userId, userId), inArray(braceletBeads.code, design.pattern.palette)));
    if (colors.length) {
      await tx
        .insert(braceletBeads)
        .values(colors.map(({ code, name, hex, sortOrder }) => ({ userId: to.userId, code, name, hex, sortOrder })))
        .onConflictDoNothing();
    }
    return design;
  });
  if (!moved) return fail("No encontré ese diseño.");
  refresh();
  return { ok: true, message: `${moved.name} ahora es de ${sellerLabel(to)}, sin publicar.` };
}

/** Saca a un vendedor de la tienda. Sus diseños y pedidos siguen en su cuenta. */
export async function removeSeller(fd: FormData) {
  const userId = await requireUserId();
  const main = await getShop();
  const id = text(fd, "id", 40);
  if (main?.userId !== userId || id === main.id) return;
  await db.delete(braceletShop).where(eq(braceletShop.id, id));
  refresh();
}
