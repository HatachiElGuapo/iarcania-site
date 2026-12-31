import { Card, Input, Labeled, Textarea } from "@/components/ui";
import type { braceletShop } from "@/lib/db/schema/manillas";
import { ActionForm } from "./action-form";
import { updateShop } from "./actions";

export function Ajustes({ shop, link, noticePhone }: { shop: typeof braceletShop.$inferSelect; link: string; noticePhone: string | null }) {
  return (
    <Card title="Ajustes de tu tienda">
      <ActionForm action={updateShop} submitLabel="Guardar ajustes" variant="primary" className="grid gap-3">
        <p className="text-body text-ink-muted [overflow-wrap:anywhere]">
          Tu página: <a href={link} className="focus-ring rounded-ui-sm text-accent-text hover:underline">{link}</a>
        </p>
        <Labeled label="Nombre de la tienda">
          <Input name="brand" defaultValue={shop.brand} maxLength={60} required className="w-full" />
        </Labeled>
        <Labeled label="Tu nombre en tus piezas">
          <Input name="sellerName" defaultValue={shop.sellerName ?? ""} maxLength={40} className="w-full" />
        </Labeled>
        <Labeled label="WhatsApp para pedidos">
          <Input name="whatsapp" type="tel" defaultValue={shop.whatsapp ?? ""} placeholder="300 000 0000" className="w-full" />
        </Labeled>
        <p className="text-meta text-ink-muted">
          {noticePhone
            ? `Cuando alguien te encargue algo, te llega un aviso al WhatsApp terminado en ${noticePhone.slice(-4)}.`
            : "Guarda tu WhatsApp y te llega un aviso cuando alguien te encargue algo."}
        </p>
        <Labeled label="Cómo te pagan">
          <Textarea name="paymentInfo" defaultValue={shop.paymentInfo ?? ""} maxLength={200} rows={2} placeholder="Nequi, Daviplata o cuenta, y a nombre de quién" className="w-full" />
        </Labeled>
        <p className="text-meta text-ink-muted">
          Quien te compre lo ve al terminar su pedido, si la pieza tiene precio. El pago va directo a ti.
        </p>
        <Labeled label="Entrega y tiempo">
          <Textarea name="deliveryInfo" defaultValue={shop.deliveryInfo ?? ""} maxLength={300} rows={3} placeholder="Desde qué ciudad, cómo es el envío y cuánto te demoras" className="w-full" />
        </Labeled>
        <p className="text-meta text-ink-muted">Se ve en cada pieza tuya y antes de encargar.</p>
        <p className="text-meta text-ink-muted">
          Precio de un diseño propio: base más un valor por cada cuenta. Si los dejas vacíos, dice «Precio por confirmar».
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Labeled label="Precio base">
            <Input name="basePrice" inputMode="decimal" defaultValue={shop.basePrice ?? ""} className="w-full" />
          </Labeled>
          <Labeled label="Precio por cuenta">
            <Input name="beadPrice" inputMode="decimal" defaultValue={shop.beadPrice ?? ""} className="w-full" />
          </Labeled>
        </div>
        <p className="text-meta text-ink-muted">Tus costos, para calcular la ganancia. Solo los ves tú.</p>
        <div className="grid grid-cols-2 gap-2">
          <Labeled label="Costo por cuenta">
            <Input name="beadCost" inputMode="decimal" defaultValue={shop.beadCost ?? ""} className="w-full" />
          </Labeled>
          <Labeled label="Hilo y empaque">
            <Input name="kitCost" inputMode="decimal" defaultValue={shop.kitCost ?? ""} className="w-full" />
          </Labeled>
        </div>
      </ActionForm>
    </Card>
  );
}
