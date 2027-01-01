import { Badge, Button, Card, Input, MetricCard, Segmented } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BraceletCanvas } from "@/components/manillas/bracelet-canvas";
import type { braceletOrders, braceletShop } from "@/lib/db/schema/manillas";
import {
  CLIENT_STATUS,
  NEXT_LABEL,
  ORDER_FLOW,
  STATUS_LABEL,
  cop,
  isPhotoOnly,
  priceLabel,
  totalBeads,
  type OrderStatus,
  unitLabel,
} from "@/lib/manillas/pattern";
import type { HexByCode } from "@/lib/manillas/render";
import { trackPath } from "@/lib/manillas/host";
import s from "./taller.module.css";
import { ActionForm } from "./action-form";
import { advanceOrder, deleteOrder, setOrderPrice } from "./actions";

type Order = typeof braceletOrders.$inferSelect;

const TONE: Record<OrderStatus, "warm" | "success" | "neutral"> = {
  cotizado: "neutral",
  confirmado: "warm",
  en_produccion: "warm",
  listo: "success",
  entregado: "success",
};
const dateFmt = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

/** WhatsApp al cliente con el estado de su pedido y su enlace; quien vende lo revisa y lo envía. */
function notifyUrl(o: Order, origin: string) {
  const text = [
    `Hola, ${o.customerName}. Tu pedido #${o.number} (${o.designName}): ${CLIENT_STATUS[o.status as OrderStatus].title.toLowerCase()}.`,
    `Míralo aquí: ${origin}${trackPath(o.id)}`,
  ].join("\n");
  return `https://wa.me/${o.customerPhone}?text=${encodeURIComponent(text)}`;
}

export function Pedidos({
  orders,
  shop,
  hex,
  estado,
  origin,
  photos,
}: {
  orders: Order[];
  shop: typeof braceletShop.$inferSelect;
  hex: HexByCode;
  estado?: string;
  photos: ReadonlyMap<string, string | null>; // por diseño, para las piezas que solo tienen foto
  origin: string; // dirección pública de la tienda
}) {
  const active = orders.filter((o) => o.status !== "entregado");
  const delivered = orders.filter((o) => o.status === "entregado");
  const filter = ORDER_FLOW.find((st) => st === estado);
  const visible = filter ? orders.filter((o) => o.status === filter) : active;

  const income = delivered.reduce((sum, o) => sum + (o.unitPrice ?? 0) * o.quantity, 0);
  const { beadCost, kitCost } = shop;
  const material =
    beadCost == null || kitCost == null
      ? null
      : delivered.reduce(
          (sum, o) => sum + (totalBeads(o.pattern, o.wristCm) * beadCost + kitCost) * o.quantity,
          0,
        );
  const toPrice = active.filter((o) => o.unitPrice == null).length;

  return (
    <>
      <div className={`${s.kpis} grid grid-cols-2 lg:grid-cols-4`}>
        <MetricCard value={active.length} label="Pedidos activos" hint={toPrice ? `${toPrice} sin precio` : undefined} />
        <MetricCard value={cop(income)} label="Ventas entregadas" />
        <MetricCard
          value={material == null ? "—" : cop(material)}
          label="Costo de material"
          hint={material == null ? "pon tus costos en Ajustes" : undefined}
        />
        <MetricCard
          value={material == null ? "—" : cop(income - material)}
          label="Ganancia"
          hint="antes de mano de obra"
        />
      </div>
      <Card title="Pedidos" count={visible.length} flush>
        <div className="overflow-x-auto border-b border-line p-3">
          <Segmented
            className="whitespace-nowrap"
            options={[
              { label: "Activos", href: "/dashboard/manillas", active: !filter },
              ...ORDER_FLOW.map((st) => ({
                label: STATUS_LABEL[st],
                href: `/dashboard/manillas?estado=${st}`,
                active: filter === st,
              })),
            ]}
          />
        </div>
        {visible.length === 0 && (
          <p className="p-4 text-body text-ink-muted">
            {filter ? "No hay pedidos en este estado." : "Todavía no hay pedidos. Los de la tienda llegan aquí solos."}
          </p>
        )}
        {visible.map((o) => {
          const status = o.status as OrderStatus;
          return (
            <article key={o.id} className="flex flex-wrap gap-3 border-b border-line p-3.5 last:border-b-0">
              {!isPhotoOnly(o.pattern) ? (
                <BraceletCanvas pattern={o.pattern} hex={hex} wristCm={o.wristCm} className="h-[72px] w-[96px] shrink-0" />
              ) : photos.get(o.designId ?? "") ? (
                // eslint-disable-next-line @next/next/no-img-element -- ya viene achicada
                <img src={photos.get(o.designId ?? "")!} alt="" loading="lazy" className="h-[72px] w-[96px] shrink-0 rounded-ui-sm object-cover" />
              ) : null}
              <div className="min-w-[180px] flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-ink">#{o.number} {o.designName}</span>
                  <Badge tone={TONE[status]}>{STATUS_LABEL[status]}</Badge>
                </div>
                <p className="mt-1 text-body text-ink-muted">
                  {o.customerName} ·{" "}
                  <a
                    href={`https://wa.me/${o.customerPhone}`}
                    target="_blank"
                    rel="noopener"
                    className="focus-ring rounded-ui-sm text-accent-text hover:underline"
                  >
                    +{o.customerPhone}
                  </a>
                </p>
                <p className="text-meta text-ink-muted">
                  {o.quantity} {o.pattern.earring ? unitLabel(o.pattern, o.quantity) : `de ${o.wristCm} cm`} ·{" "}
                  {o.unitPrice == null ? priceLabel(null) : cop(o.unitPrice * o.quantity)} · {dateFmt.format(o.createdAt)}
                </p>
                {o.notes && <p className="mt-1 text-body text-ink [overflow-wrap:anywhere]">{o.notes}</p>}
              </div>
              <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto sm:max-w-[290px] xl:justify-end">
                {status !== "entregado" && (
                  <>
                    <ActionForm
                      action={setOrderPrice}
                      hidden={{ id: o.id }}
                      submitLabel="Precio"
                      className="flex items-center gap-1.5"
                    >
                      <Input
                        key={o.unitPrice ?? "sin"}
                        name="unitPrice"
                        inputMode="decimal"
                        defaultValue={o.unitPrice ?? ""}
                        placeholder="Por unidad"
                        aria-label={`Precio por unidad del pedido ${o.number}`}
                        className="w-[104px]"
                      />
                    </ActionForm>
                    <ActionForm
                      key={status}
                      action={advanceOrder}
                      hidden={{ id: o.id, status }}
                      submitLabel={NEXT_LABEL[status]!}
                      variant="primary"
                    />
                  </>
                )}
                {status === "en_produccion" && !isPhotoOnly(o.pattern) && (
                  <Button href={`/dashboard/manillas/tejer?pieza=${o.id}`} variant="secondary" size="sm">Tejer</Button>
                )}
                <a href={notifyUrl(o, origin)} target="_blank" rel="noopener" className="focus-ring rounded-ui-sm px-1 py-2.5 text-body text-accent-text hover:underline">
                  Avisarle
                </a>
                <ConfirmDialog
                  trigger={<Button variant="ghost" size="sm">Eliminar</Button>}
                  title={`¿Eliminar el pedido #${o.number}?`}
                  body="Se borra para siempre. Si ya estaba en producción, las cuentas no vuelven al inventario."
                  action={deleteOrder}
                  hidden={{ id: o.id }}
                />
              </div>
            </article>
          );
        })}
      </Card>
    </>
  );
}
