import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { manillasFonts } from "@/components/manillas/font";
import { BraceletCanvas } from "@/components/manillas/bracelet-canvas";
import { db } from "@/lib/db/client";
import { braceletDesigns, braceletOrders } from "@/lib/db/schema/manillas";
import { storePath } from "@/lib/manillas/host";
import { CLIENT_STATUS, ORDER_FLOW, cop, isPhotoOnly, priceLabel, type OrderStatus } from "@/lib/manillas/pattern";
import { getBeads, getSellerShop, sellerLabel } from "@/lib/manillas/shop";
import s from "../../manillas.module.css";

// Sin cuenta: quien tiene el enlace ve el pedido. Por eso no muestra el teléfono
// ni las notas, no se indexa y no manda su dirección a otros sitios.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Tu pedido",
  robots: { index: false },
  referrer: "no-referrer",
  manifest: null,
  appleWebApp: null,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [order] = UUID.test(id) ? await db.select().from(braceletOrders).where(eq(braceletOrders.id, id)).limit(1) : [];
  if (!order) {
    return (
      <main className={`${s.root} ${manillasFonts} ${s.closed}`}>
        <div>
          <h1>No encontramos este pedido</h1>
          <p>Revisa que el enlace esté completo, o escríbele a quien te lo vendió.</p>
          <p><Link className={s.accent} href="/manillas">Ver la tienda</Link></p>
        </div>
      </main>
    );
  }

  const onlyPhoto = isPhotoOnly(order.pattern);
  const [shop, beads, [design]] = await Promise.all([
    getSellerShop(order.userId),
    getBeads(order.userId),
    onlyPhoto && order.designId
      ? db.select({ photo: braceletDesigns.photo, isPublished: braceletDesigns.isPublished }).from(braceletDesigns).where(eq(braceletDesigns.id, order.designId)).limit(1)
      : [],
  ]);
  // Si la pieza ya no está a la vista, su foto tampoco se le muestra al cliente.
  const photo = design?.isPublished && shop?.isOpen ? design.photo : null;
  const at = ORDER_FLOW.indexOf(order.status as OrderStatus);
  const { pattern, quantity, unitPrice } = order;
  const units = pattern.earring ? (quantity === 1 ? "par" : "pares") : quantity === 1 ? "manilla" : "manillas";
  const text = encodeURIComponent(`Hola, te escribo por el pedido #${order.number} (${order.designName}).`);

  return (
    <main className={`${s.root} ${manillasFonts}`}>
      <div className={`${s.in} ${s.track}`}>
        <h1>Pedido #{order.number}</h1>
        <p className={s.sub}>Hola, {order.customerName}. Guarda este enlace para ver cómo va.</p>
        <ol className={s.steps}>
          {ORDER_FLOW.map((st, i) => (
            <li key={st} className={i <= at ? s.done : undefined} aria-current={i === at ? "step" : undefined}>
              <b>{CLIENT_STATUS[st].title}</b>
              {i === at && <p>{CLIENT_STATUS[st].text}</p>}
            </li>
          ))}
        </ol>
        <h2>{order.designName}</h2>
        {/* eslint-disable-next-line @next/next/no-img-element -- ya viene achicada */}
        {photo && <img src={photo} alt={`Foto de ${order.designName}`} />}
        {!onlyPhoto && <BraceletCanvas
          pattern={pattern}
          hex={Object.fromEntries(beads.map((b) => [b.code, b.hex]))}
          wristCm={order.wristCm}
          spin
          label={`${order.designName}; arrastra para girar`}
        />}
        <p>
          {quantity} {units}
          {!pattern.earring && `, para muñeca de ${order.wristCm} cm`}
        </p>
        <p className={unitPrice == null ? s.priceTbd : s.price}>{unitPrice == null ? priceLabel(null) : cop(unitPrice * quantity)}</p>
        {shop?.paymentInfo && unitPrice != null && order.status !== "entregado" && (
          <>
            <h3 className={s.pay}>Le pagas directamente a {sellerLabel(shop)}</h3>
            <pre>{shop.paymentInfo}</pre>
          </>
        )}
        <div className={`${s.bar} ${s.pay}`}>
          {shop?.whatsapp && (
            <a className={s.go} href={`https://wa.me/${shop.whatsapp}?text=${text}`} target="_blank" rel="noopener">
              Escribirle a {sellerLabel(shop)}
            </a>
          )}
          <a className={s.accent} href={storePath(shop)}>Ver la tienda</a>
        </div>
      </div>
    </main>
  );
}
