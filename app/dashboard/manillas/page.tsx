import { asc, desc, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { braceletDesigns, braceletOrders, braceletShop } from "@/lib/db/schema/manillas";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Labeled,
  MetricCard,
  PageHeader,
  Segmented,
  Select,
  Textarea,
} from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BraceletCanvas } from "@/components/manillas/bracelet-canvas";
import { getBeads, getSellerShop, getShop, sellerLabel } from "@/lib/manillas/shop";
import { STARTER_BEADS } from "@/lib/manillas/motifs";
import { NOTEBOOK_DESIGNS } from "@/lib/manillas/sketches";
import {
  NEXT_LABEL,
  ORDER_FLOW,
  STATUS_LABEL,
  cop,
  priceLabel,
  totalBeads,
  type OrderStatus,
} from "@/lib/manillas/pattern";
import { manillasFonts } from "@/components/manillas/font";
import s from "./taller.module.css";
import { ActionForm } from "./action-form";
import { Invitar } from "./invitar";
import {
  addBead,
  addNotebookDesigns,
  advanceOrder,
  createShop,
  deleteDesign,
  deleteOrder,
  giveDesign,
  publishAll,
  removeSeller,
  setBeadStock,
  setOrderPrice,
  setShopOpen,
  updateDesign,
  updateShop,
} from "./actions";

const TONE: Record<OrderStatus, "warm" | "success" | "neutral"> = {
  cotizado: "neutral",
  confirmado: "warm",
  en_produccion: "warm",
  listo: "success",
  entregado: "success",
};
const LOW_STOCK = 400;
const dateFmt = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

export default async function ManillasTallerPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;
  const { estado } = await searchParams;
  const [main, shop] = await Promise.all([getShop(), getSellerShop(userId)]);

  if (!main || !shop) {
    return (
      <div className={`${s.root} ${manillasFonts} p-4 pb-28 md:p-8`}>
        <PageHeader title="Manillas" />
        {main ? (
          <EmptyState icon="📿">Tu cuenta no vende en esta tienda. Pídele un enlace de invitación a quien la administra.</EmptyState>
        ) : (
          <Card title="Crear la tienda">
            <p className="mb-3 max-w-prose text-body text-ink-muted">
              Empieza con la manilla de Ban y {STARTER_BEADS.length} colores de cuentas en cero, para que pongas tus cantidades. La
              tienda queda cerrada: solo tú la ves en /manillas hasta que la abras.
            </p>
            <ActionForm action={createShop} submitLabel="Crear mi tienda" variant="primary" />
          </Card>
        )}
      </div>
    );
  }

  const isMain = main.id === shop.id;
  const [beads, designs, orders, others, saved] = await Promise.all([
    getBeads(userId),
    db
      .select()
      .from(braceletDesigns)
      .where(eq(braceletDesigns.userId, userId))
      .orderBy(asc(braceletDesigns.sortOrder), asc(braceletDesigns.createdAt)),
    db
      .select()
      .from(braceletOrders)
      .where(eq(braceletOrders.userId, userId))
      .orderBy(desc(braceletOrders.createdAt)),
    // De los demás vendedores solo el nombre y si se ven: sus ventas son suyas.
    isMain
      ? db
          .select({ id: braceletShop.id, sellerName: braceletShop.sellerName, brand: braceletShop.brand, isOpen: braceletShop.isOpen })
          .from(braceletShop)
          .where(ne(braceletShop.id, main.id))
          .orderBy(asc(braceletShop.createdAt))
      : [],
    // De cualquier vendedor: los que ya pasaste a otra persona no vuelven a salir.
    isMain ? db.select({ name: braceletDesigns.name }).from(braceletDesigns) : [],
  ]);

  const hex = Object.fromEntries(beads.map((b) => [b.code, b.hex]));
  const savedNames = new Set(saved.map((d) => d.name));
  const fromNotebook = isMain ? NOTEBOOK_DESIGNS.filter((d) => !savedNames.has(d.name)).length : 0;
  const allPublished = designs.every((d) => d.isPublished);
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
    <div className={`${s.root} ${manillasFonts} p-4 pb-28 md:p-8`}>
      <PageHeader
        title="Manillas"
        subtitle={`Pedidos activos: ${active.length} · Manillas publicadas: ${designs.filter((d) => d.isPublished).length}`}
        actions={
          <>
            <Badge tone={shop.isOpen ? "success" : "neutral"}>{isMain ? (shop.isOpen ? "Abierta" : "Cerrada") : shop.isOpen ? "A la vista" : "Ocultas"}</Badge>
            <Button href="/dashboard/manillas/tejer" variant="secondary" size="sm">Mesa de tejido</Button>
            <Button href="/manillas" variant="secondary" size="sm">Ver tienda</Button>
            <ActionForm
              action={setShopOpen}
              hidden={{ open: shop.isOpen ? "0" : "1" }}
              submitLabel={isMain ? (shop.isOpen ? "Cerrar tienda" : "Abrir al público") : shop.isOpen ? "Ocultar mis piezas" : "Mostrar mis piezas"}
              variant={shop.isOpen ? "secondary" : "primary"}
            />
          </>
        }
      />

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

      <div className="grid gap-x-14 gap-y-10 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-10">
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
                  <BraceletCanvas pattern={o.pattern} hex={hex} wristCm={o.wristCm} className="h-[72px] w-[96px] shrink-0" />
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
                      {o.quantity} {o.pattern.earring ? (o.quantity === 1 ? "par" : "pares") : `de ${o.wristCm} cm`} ·{" "}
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
                    {status === "en_produccion" && (
                      <Button href={`/dashboard/manillas/tejer?pieza=${o.id}`} variant="secondary" size="sm">Tejer</Button>
                    )}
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

          <Card
            title="Catálogo"
            count={designs.length}
            action={<a href="/manillas#disena" className="focus-ring rounded-ui-sm hover:text-ink">Diseñar una nueva →</a>}
            flush
          >
            {designs.length === 0 && (
              <p className="p-4 text-body text-ink-muted">Diseña una manilla en la tienda y guárdala en el taller.</p>
            )}
            {(fromNotebook > 0 || designs.length > 1) && (
              <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3.5">
                {fromNotebook > 0 && (
                  <ActionForm action={addNotebookDesigns} submitLabel={`Traer los diseños de mi cuaderno (${fromNotebook})`} variant="primary" />
                )}
                {designs.length > 1 && (
                  <ActionForm
                    action={publishAll}
                    hidden={{ publish: allPublished ? "0" : "1" }}
                    submitLabel={allPublished ? "Quitar todos de la tienda" : "Publicar todos"}
                    variant={fromNotebook > 0 || allPublished ? "secondary" : "primary"}
                  />
                )}
              </div>
            )}
            {designs.map((d) => (
              <article key={d.id} className="flex flex-wrap gap-3 border-b border-line p-3.5 last:border-b-0">
                <BraceletCanvas pattern={d.pattern} hex={hex} className="h-[110px] w-[96px] shrink-0" />
                <div className="min-w-[220px] flex-1">
                  <ActionForm
                    action={updateDesign}
                    hidden={{ id: d.id }}
                    submitLabel="Guardar"
                    className="flex flex-wrap items-end gap-2.5"
                  >
                    <Labeled label="Nombre" className="min-w-[130px] flex-1">
                      <Input name="name" defaultValue={d.name} maxLength={60} required className="w-full" />
                    </Labeled>
                    <Labeled label="Precio">
                      <Input name="price" inputMode="decimal" defaultValue={d.price ?? ""} placeholder="Por confirmar" className="w-[120px]" />
                    </Labeled>
                    <Labeled label="Tema">
                      <Input name="theme" defaultValue={d.theme ?? ""} maxLength={30} className="w-[120px]" />
                    </Labeled>
                    <Labeled label="Descripción" className="basis-full">
                      <Input name="description" defaultValue={d.description ?? ""} maxLength={200} className="w-full" />
                    </Labeled>
                    <label className="mr-auto flex items-center gap-2 py-2 text-body text-ink-muted">
                      <input key={String(d.isPublished)} type="checkbox" name="isPublished" defaultChecked={d.isPublished} className="accent-accent" />
                      Publicada en la tienda
                    </label>
                  </ActionForm>
                </div>
                {others.length > 0 && (
                  <ActionForm action={giveDesign} hidden={{ id: d.id }} submitLabel="Pasar" className="flex items-start gap-1.5">
                    <Select name="sellerId" defaultValue="" required aria-label={`Pasar ${d.name} a`} className="w-[130px]">
                      <option value="" disabled>Es de…</option>
                      {others.map((o) => <option key={o.id} value={o.id}>{sellerLabel(o)}</option>)}
                    </Select>
                  </ActionForm>
                )}
                <ConfirmDialog
                  trigger={<Button variant="ghost" size="sm">Eliminar</Button>}
                  title={`¿Eliminar ${d.name}?`}
                  body="Se borra del catálogo para siempre. Los pedidos que ya la incluyen no cambian."
                  action={deleteDesign}
                  hidden={{ id: d.id }}
                />
              </article>
            ))}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-10">
          <Card title={isMain ? "Ajustes de la tienda" : "Tus ajustes"}>
            <ActionForm action={updateShop} submitLabel="Guardar ajustes" variant="primary" className="grid gap-3">
              {isMain && (
                <Labeled label="Nombre de la tienda">
                  <Input name="brand" defaultValue={shop.brand} maxLength={60} required className="w-full" />
                </Labeled>
              )}
              <Labeled label="Tu nombre en tus piezas">
                <Input name="sellerName" defaultValue={shop.sellerName ?? ""} maxLength={40} className="w-full" />
              </Labeled>
              <Labeled label="WhatsApp para pedidos">
                <Input name="whatsapp" type="tel" defaultValue={shop.whatsapp ?? ""} placeholder="300 000 0000" className="w-full" />
              </Labeled>
              <Labeled label="Cómo te pagan">
                <Textarea name="paymentInfo" defaultValue={shop.paymentInfo ?? ""} maxLength={200} rows={2} placeholder="Nequi, Daviplata o cuenta, y a nombre de quién" className="w-full" />
              </Labeled>
              <p className="text-meta text-ink-muted">
                Quien te compre lo ve al terminar su pedido, si la pieza tiene precio. El pago va directo a ti.
              </p>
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

          {isMain && (
            <Card title="Otros vendedores" count={others.length} flush>
              {others.map((o) => (
                <div key={o.id} className="flex items-center gap-2 border-b border-line px-3.5 py-2">
                  <span className="min-w-0 flex-1 truncate text-body text-ink">{sellerLabel(o)}</span>
                  <Badge tone={o.isOpen ? "success" : "neutral"}>{o.isOpen ? "A la vista" : "Ocultas"}</Badge>
                  <ConfirmDialog
                    trigger={<Button variant="ghost" size="sm">Quitar</Button>}
                    title={`¿Quitar a ${sellerLabel(o)} de la tienda?`}
                    body="Sus piezas dejan de salir. Sus diseños y pedidos quedan en su cuenta, pero para volver necesita otra invitación y poner de nuevo sus ajustes."
                    action={removeSeller}
                    hidden={{ id: o.id }}
                  />
                </div>
              ))}
              <Invitar />
            </Card>
          )}

          <Card title="Cuentas en inventario" count={beads.length} flush>
            {beads.map((b) => (
              <ActionForm
                key={b.id}
                action={setBeadStock}
                hidden={{ id: b.id }}
                submitLabel="Guardar"
                className="flex items-center gap-2 border-b border-line px-3.5 py-2"
              >
                <span aria-hidden className="h-5 w-5 shrink-0 rounded-ui border border-line-strong" style={{ background: b.hex }} />
                <span className="min-w-0 flex-1 truncate text-body text-ink">
                  {b.name}
                  {b.stock < LOW_STOCK && <span className="ml-1.5 text-meta text-danger">pocas</span>}
                </span>
                <Input
                  key={b.stock}
                  name="stock"
                  type="number"
                  min={0}
                  max={1000000}
                  defaultValue={b.stock}
                  aria-label={`Cuentas de color ${b.name}`}
                  className="w-[88px]"
                />
              </ActionForm>
            ))}
            <ActionForm action={addBead} submitLabel="Agregar" className="flex items-center gap-2 p-3.5">
              <input type="color" name="hex" defaultValue="#c0395b" aria-label="Color nuevo" className="focus-ring h-9 w-10 shrink-0 rounded-ui border border-line bg-canvas" />
              <Input name="name" placeholder="Color nuevo" maxLength={30} required className="min-w-0 flex-1" />
            </ActionForm>
          </Card>
        </div>
      </div>
    </div>
  );
}
