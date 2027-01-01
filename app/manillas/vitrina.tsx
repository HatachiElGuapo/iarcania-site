import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { manillasFonts } from "@/components/manillas/font";
import { auth } from "@/lib/auth";
import type { braceletDesigns, braceletShop } from "@/lib/db/schema/manillas";
import { publicOrigin, storePath } from "@/lib/manillas/host";
import { designPriceLabel } from "@/lib/manillas/pattern";
import { workshopUserId } from "@/lib/manillas/session";
import { findPiece, piecePath } from "@/lib/manillas/share";
import { getBeads, getHiddenDesigns, getOpenShops, getPublishedDesigns, sellerLabel } from "@/lib/manillas/shop";
import { SAMPLE_DESIGNS } from "@/lib/manillas/motifs";
import { Tienda } from "./tienda";
import s from "./manillas.module.css";

type Shop = typeof braceletShop.$inferSelect;

type Ref = string | string[] | undefined; // ?pieza=, tal como llega en la dirección

/** Con `?pieza=` el enlace se ve en WhatsApp con la foto, el nombre y el precio de esa pieza. */
export async function vitrinaMetadata(shop: Shop | null, ref?: Ref): Promise<Metadata> {
  const base: Metadata = {
    title: shop?.isOpen ? shop.brand : "Manillas de chaquira",
    description: "Manillas de chaquira tejidas a mano, cuenta por cuenta. Elige una o diseña la tuya.",
    robots: shop?.isOpen ? undefined : { index: false },
    // La tienda no es la app: que "Agregar a inicio" no instale el dashboard.
    manifest: null,
    appleWebApp: null,
  };
  if (!shop?.isOpen || typeof ref !== "string") return base;
  const d = findPiece(await getPublishedDesigns(shop.userId), ref);
  if (!d) return base;
  const origin = publicOrigin((await headers()).get("host"));
  const title = `${d.name} · ${shop.brand}`;
  const description = [designPriceLabel(d.price, d.pattern), d.description].filter(Boolean).join(" · ");
  const images = d.photo ? [{ url: origin + d.photo, alt: d.name }] : undefined;
  return {
    ...base,
    title,
    description,
    openGraph: { type: "website", locale: "es_CO", siteName: shop.brand, url: origin + piecePath(storePath(shop), d), title, description, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}

/** La página de una tienda. Mientras esté cerrada, solo la ve su dueño (vista previa); el resto ve un aviso. */
export async function Vitrina({ shop, piece }: { shop: Shop | null; piece?: Ref }) {
  const viewerId = workshopUserId(await auth());
  const isMine = !!shop && shop.userId === viewerId;

  if (!shop || (!shop.isOpen && !isMine)) {
    return (
      <main className={`${s.root} ${manillasFonts} ${s.closed}`}>
        <div>
          <h1>Muy pronto</h1>
          <p>Estamos tejiendo las primeras manillas de esta tienda.</p>
          <p><Link className={s.accent} href="/manillas/entrar">Administrar</Link></p>
        </div>
      </main>
    );
  }

  const [beads, published, hidden, open] = await Promise.all([
    getBeads(shop.userId),
    getPublishedDesigns(shop.userId),
    // Lo que aún no se publica solo lo ve su dueño, y solo en el diseñador.
    isMine ? getHiddenDesigns(shop.userId) : [],
    getOpenShops(),
  ]);
  const card = ({ id, name, theme, description, price, photo, pattern }: typeof braceletDesigns.$inferSelect) => ({
    id, sellerId: shop.id, name, theme, description, price, photo, pattern,
  });
  return (
    <div className={`${s.root} ${manillasFonts}`}>
      <Tienda
        brand={shop.brand}
        path={storePath(shop)}
        startId={typeof piece === "string" ? (findPiece(published, piece)?.id ?? null) : undefined}
        stores={open.map((x) => ({ href: storePath(x), name: sellerLabel(x), current: x.id === shop.id }))}
        seller={{
          id: shop.id,
          name: sellerLabel(shop),
          delivery: shop.deliveryInfo,
          rule: { basePrice: shop.basePrice, beadPrice: shop.beadPrice },
          beads: beads.map(({ code, name, hex }) => ({ code, name, hex })),
        }}
        designs={published.map(card)}
        samples={shop.isOpen || shop.slug ? [] : SAMPLE_DESIGNS.map((d) => ({ ...d, sellerId: shop.id }))}
        hidden={hidden.map((d) => ({ ...card(d), hidden: true }))}
        isMine={isMine}
        isOpen={shop.isOpen}
      />
    </div>
  );
}
