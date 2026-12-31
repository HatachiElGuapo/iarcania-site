import type { Metadata } from "next";
import { manillasFonts } from "@/components/manillas/font";
import { auth } from "@/lib/auth";
import { workshopUserId } from "@/lib/manillas/session";
import { getBeads, getHiddenDesigns, getPublishedDesigns, getSellers, getShop, sellerLabel } from "@/lib/manillas/shop";
import { SAMPLE_DESIGNS } from "@/lib/manillas/motifs";
import { Tienda } from "./tienda";
import s from "./manillas.module.css";

// Pública: el middleware solo protege /dashboard. Mientras la tienda esté
// cerrada, solo quienes venden en ella la ven (vista previa); el resto ve un aviso.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getShop();
  return {
    title: shop?.isOpen ? shop.brand : "Manillas de chaquira",
    description: "Manillas de chaquira tejidas a mano, cuenta por cuenta. Elige una o diseña la tuya.",
    robots: shop?.isOpen ? undefined : { index: false },
    // La tienda no es la app: que "Agregar a inicio" no instale el dashboard.
    manifest: null,
    appleWebApp: null,
  };
}

export default async function ManillasPage() {
  const [shop, session] = await Promise.all([getShop(), auth()]);
  const viewerId = workshopUserId(session) ?? undefined;
  const sellers = shop ? await getSellers(viewerId) : [];
  const mine = sellers.find((x) => x.userId === viewerId);

  if (!shop || (!shop.isOpen && !mine)) {
    return (
      <main className={`${s.root} ${manillasFonts} ${s.closed}`}>
        <div>
          <h1>Muy pronto</h1>
          <p>Estamos tejiendo las primeras manillas de esta tienda.</p>
          <p><a className={s.accent} href="/manillas/entrar">Administrar</a></p>
        </div>
      </main>
    );
  }

  const stalls = await Promise.all(
    sellers.map(async (x) => {
      const [beads, designs] = await Promise.all([getBeads(x.userId), getPublishedDesigns(x.userId)]);
      return {
        seller: {
          id: x.id,
          name: sellerLabel(x),
          delivery: x.deliveryInfo,
          rule: { basePrice: x.basePrice, beadPrice: x.beadPrice },
          beads: beads.map(({ code, name, hex }) => ({ code, name, hex })),
        },
        designs: designs.map(({ id, name, theme, description, price, photo, pattern }) => ({
          id,
          sellerId: x.id,
          name,
          theme,
          description,
          price,
          photo,
          pattern,
        })),
      };
    }),
  );
  // Lo que aún no se publica solo lo ve su dueño, y solo en el diseñador.
  const hidden = mine ? await getHiddenDesigns(mine.userId) : [];
  return (
    <div className={`${s.root} ${manillasFonts}`}>
      <Tienda
        brand={shop.brand}
        sellers={stalls.map((x) => x.seller)}
        designs={stalls.flatMap((x) => x.designs)}
        samples={shop.isOpen || mine?.id !== shop.id ? [] : SAMPLE_DESIGNS.map((d) => ({ ...d, sellerId: shop.id }))}
        hidden={hidden.map(({ id, name, theme, description, price, photo, pattern }) => ({
          id, sellerId: mine!.id, name, theme, description, price, photo, pattern, hidden: true,
        }))}
        mySellerId={mine?.id ?? null}
        isHidden={!!mine && !mine.isOpen}
        isOpen={shop.isOpen}
      />
    </div>
  );
}
