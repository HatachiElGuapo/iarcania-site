import { asc, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActionForm } from "@/app/dashboard/manillas/action-form";
import { Compartir } from "@/app/dashboard/manillas/compartir";
import { Badge, Button, Card, EmptyState, Input, Labeled, PageHeader, Textarea } from "@/components/ui";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { bookOrders } from "@/lib/db/schema/libreria";
import { BOOKS, bookState, cop, totalText } from "@/lib/libreria/books";
import { bookUrl } from "@/lib/libreria/host";
import { bookstoreUserId } from "@/lib/libreria/session";
import { getBookstore } from "@/lib/libreria/shop";
import { noticePhone } from "@/lib/manillas/notify";
import { saveBookstore, setBookOrderDone, setBookSold, setBookstoreOpen } from "./actions";

export default async function LibreriaPanelPage() {
  const userId = bookstoreUserId(await auth());
  if (!userId) redirect("/login");
  const shop = await getBookstore();
  if (shop && shop.userId !== userId) {
    return (
      <div className="p-4 pb-28 md:p-8">
        <PageHeader title="Librería" />
        <EmptyState icon="📚">La administra otra cuenta.</EmptyState>
      </div>
    );
  }
  const host = (await headers()).get("host");
  const sold = shop?.sold ?? [];
  const forSale = BOOKS.filter((b) => !b.keep);
  const left = forSale.filter((b) => bookState(b, sold) === "venta").length;

  const [orders, notice] = await Promise.all([
    db
      .select()
      .from(bookOrders)
      .where(eq(bookOrders.userId, userId))
      .orderBy(asc(bookOrders.isDone), desc(bookOrders.createdAt))
      .limit(100),
    noticePhone(userId),
  ]);

  return (
    <div className="p-4 pb-28 md:p-8">
      <PageHeader
        title="Librería"
        subtitle={`A la venta: ${left} · Vendidos: ${forSale.length - left}`}
        actions={
          shop && (
            <>
              <Badge tone={shop.isOpen ? "success" : "neutral"}>{shop.isOpen ? "Abierta" : "Cerrada"}</Badge>
              <Button href="/libreria" variant="secondary" size="sm">Ver librería</Button>
              <ActionForm
                action={setBookstoreOpen}
                hidden={{ open: shop.isOpen ? "0" : "1" }}
                submitLabel={shop.isOpen ? "Cerrar librería" : "Abrir al público"}
                variant={shop.isOpen ? "secondary" : "primary"}
              />
            </>
          )
        }
      />
      <div className="grid max-w-[640px] gap-4">
        {shop && (
          <Card title="Pedidos" count={orders.filter((o) => !o.isDone).length} flush>
            {orders.length === 0 && <p className="p-3.5 text-body text-ink-muted">Todavía no hay pedidos.</p>}
            {orders.map((o) => (
              <div key={o.id} className="grid gap-2 border-b border-line p-3.5 last:border-b-0">
                <p className="text-body text-ink [overflow-wrap:anywhere]">
                  #{o.number} · {o.customerName}{o.isDone && " · Terminado"}
                </p>
                <p className="text-meta text-ink-muted [overflow-wrap:anywhere]">
                  {o.createdAt.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short" })}
                  <br />
                  {o.books.map((b) => b.title).join(", ")}
                  <br />
                  Total: {totalText(o.books)}
                  {o.notes && <><br />Notas: {o.notes}</>}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button href={`https://wa.me/${o.customerPhone}`} variant="secondary" size="sm">Escribirle</Button>
                  <ActionForm action={setBookOrderDone} hidden={{ id: o.id, done: o.isDone ? "0" : "1" }} submitLabel={o.isDone ? "Volver a pendiente" : "Terminado"} />
                </div>
              </div>
            ))}
          </Card>
        )}
        <Card title="Ajustes">
          <ActionForm action={saveBookstore} submitLabel="Guardar ajustes" variant="primary" className="grid gap-3">
            <Labeled label="WhatsApp para pedidos">
              <Input name="whatsapp" type="tel" defaultValue={shop?.whatsapp ?? ""} placeholder="300 000 0000" className="w-full" />
            </Labeled>
            <p className="text-meta text-ink-muted">
              {notice
                ? `Cuando alguien pida libros, te llega un aviso al WhatsApp terminado en ${notice.slice(-4)}.`
                : "Tu cuenta no tiene un WhatsApp para avisos: revisa los pedidos aquí."}
            </p>
            <Labeled label="Sobre la librería">
              <Textarea name="about" defaultValue={shop?.about ?? ""} maxLength={600} rows={4} placeholder="Quién vende, desde qué ciudad y cómo entregas" className="w-full" />
            </Labeled>
            <p className="text-meta text-ink-muted">
              {shop ? "Sale al final de la página. Si lo dejas vacío, no aparece." : "Guarda para poder ver la librería. Queda cerrada hasta que la abras."}
            </p>
          </ActionForm>
        </Card>
        {shop && (
          <Card title="Libros a la venta" count={forSale.length} flush>
            {forSale.map((b) => {
              const isSold = sold.includes(b.id);
              return (
                <div key={b.id} className="flex flex-wrap items-center gap-3 border-b border-line p-3.5 last:border-b-0">
                  <div className="min-w-[140px] flex-1">
                    <p className="text-body text-ink [overflow-wrap:anywhere]">{b.title}</p>
                    <p className="text-meta text-ink-muted">{b.price == null ? "Precio por confirmar" : cop(b.price)}{isSold && " · Vendido"}</p>
                  </div>
                  <Compartir link={bookUrl(host, b.id)} name={b.title} visible={shop.isOpen} />
                  <ActionForm action={setBookSold} hidden={{ id: b.id, sold: isSold ? "0" : "1" }} submitLabel={isSold ? "Volver a vender" : "Marcar vendido"} />
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </div>
  );
}
