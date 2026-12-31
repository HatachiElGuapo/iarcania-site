import type { Metadata } from "next";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { braceletDesigns, braceletOrders } from "@/lib/db/schema/manillas";
import { manillasFonts } from "@/components/manillas/font";
import { storePath } from "@/lib/manillas/host";
import { workshopUserId } from "@/lib/manillas/session";
import { getBeads, getSellerShop, getShop } from "@/lib/manillas/shop";
import { SAMPLE_DESIGNS, STARTER_BEADS } from "@/lib/manillas/motifs";
import { GROUP_NAMES, NOTEBOOK_DESIGNS } from "@/lib/manillas/sketches";
import { Mesa } from "./mesa";
import { SKETCH_GROUP, type Kind, type Piece } from "./piece";
import { isPhotoOnly, type Pattern } from "@/lib/manillas/pattern";
import s from "@/app/manillas/manillas.module.css";

export const metadata: Metadata = { title: "Mesa de tejido" };

const kindOf = (name: string, pattern: Pattern): Kind =>
  pattern.earring ? "aretes" : GROUP_NAMES.has(name) ? "grupo" : "individual";

export default async function TejerPage({
  searchParams,
}: {
  searchParams: Promise<{ pieza?: string; completa?: string }>;
}) {
  const userId = workshopUserId(await auth());
  if (!userId) redirect("/login");
  const [shop, main] = await Promise.all([getSellerShop(userId), getShop()]);
  if (!shop) redirect("/dashboard/manillas");
  const isMain = main?.id === shop.id;
  const { pieza, completa } = await searchParams;

  const [beads, allDesigns, allOrders, saved] = await Promise.all([
    getBeads(userId),
    db
      .select()
      .from(braceletDesigns)
      .where(eq(braceletDesigns.userId, userId))
      .orderBy(asc(braceletDesigns.sortOrder), asc(braceletDesigns.createdAt)),
    db
      .select()
      .from(braceletOrders)
      .where(and(eq(braceletOrders.userId, userId), eq(braceletOrders.status, "en_produccion")))
      .orderBy(asc(braceletOrders.createdAt)),
    isMain ? db.select({ name: braceletDesigns.name }).from(braceletDesigns) : [],
  ]);

  // Una pieza que solo tiene foto no trae tejido para seguir.
  const designs = allDesigns.filter((d) => !isPhotoOnly(d.pattern));
  const orders = allOrders.filter((o) => !isPhotoOnly(o.pattern));

  // Los del cuaderno son de quien administra la tienda; se ven aunque no se
  // hayan guardado, salvo los que ya le pasó a otro vendedor.
  const own = new Set(saved.map((d) => d.name));
  const sketches = isMain ? NOTEBOOK_DESIGNS.filter((d) => !own.has(d.name)) : [];
  const codes = new Set(beads.map((b) => b.code));
  const missing = STARTER_BEADS.filter((b) => !codes.has(b.code));

  const pieces: Piece[] = [
    ...orders.map((o) => ({
      id: o.id,
      group: "Pedidos en producción",
      name: `#${o.number} ${o.designName}, ${o.customerName}`,
      theme: null,
      kind: kindOf(o.designName, o.pattern),
      pattern: o.pattern,
      wristCm: o.wristCm,
    })),
    ...designs.map((d) => ({
      id: d.id,
      group: "Tu catálogo",
      name: d.name,
      theme: d.theme,
      kind: kindOf(d.name, d.pattern),
      pattern: d.pattern,
      wristCm: null,
    })),
    ...sketches.map((d) => ({
      id: d.id,
      group: SKETCH_GROUP,
      name: d.name,
      theme: d.theme,
      kind: kindOf(d.name, d.pattern),
      pattern: d.pattern,
      wristCm: null,
    })),
    ...(shop.isOpen || !isMain ? [] : SAMPLE_DESIGNS).map((d) => ({
      id: d.id,
      group: "Muestras",
      name: d.name,
      theme: d.theme,
      kind: kindOf(d.name, d.pattern),
      pattern: d.pattern,
      wristCm: null,
    })),
  ];

  return (
    <div className={`${s.root} ${manillasFonts}`}>
      <Mesa
        store={storePath(shop)}
        full={completa === "1"}
        pieces={pieces}
        initialId={pieces.find((p) => p.id === pieza)?.id ?? pieces[0]?.id ?? null}
        beads={beads.map(({ code, name, hex, stock }) => ({ code, name, hex, stock }))}
        extraBeads={missing.map((b) => ({ ...b, stock: 0 }))}
      />
    </div>
  );
}
