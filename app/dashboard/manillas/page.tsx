import { Fragment } from "react";
import { asc, desc, eq, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { braceletDesigns, braceletOrders, braceletShop } from "@/lib/db/schema/manillas";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { noticePhone } from "@/lib/manillas/notify";
import { workshopUserId } from "@/lib/manillas/session";
import { publicOrigin } from "@/lib/manillas/host";
import { getBeads, getSellerShop, getShop } from "@/lib/manillas/shop";
import { STARTER_BEADS } from "@/lib/manillas/motifs";
import { NOTEBOOK_DESIGNS } from "@/lib/manillas/sketches";
import { manillasFonts } from "@/components/manillas/font";
import s from "./taller.module.css";
import { ActionForm } from "./action-form";
import { Ajustes } from "./ajustes";
import { Catalogo } from "./catalogo";
import { Inventario } from "./inventario";
import { Pedidos } from "./pedidos";
import { Vendedores } from "./vendedores";
import { createShop, setShopOpen } from "./actions";

export default async function ManillasTallerPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string; estado?: string; q?: string }>;
}) {
  const userId = workshopUserId(await auth());
  if (!userId) redirect("/login");
  const { ver, estado, q } = await searchParams;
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
  const active = orders.filter((o) => o.status !== "entregado").length;
  const published = designs.filter((d) => d.isPublished).length;
  const tabs = [
    { id: "pedidos", label: active ? `Pedidos (${active})` : "Pedidos" },
    { id: "catalogo", label: "Catálogo" },
    { id: "inventario", label: "Inventario" },
    ...(isMain ? [{ id: "vendedores", label: "Vendedores" }] : []),
    { id: "ajustes", label: "Ajustes" },
  ];
  const tab = tabs.find((x) => x.id === ver)?.id ?? "pedidos";
  const missing = [
    ...(shop.whatsapp ? [] : [{ href: "/dashboard/manillas?ver=ajustes", text: "guardar tu WhatsApp para pedidos" }]),
    ...(published ? [] : [{ href: "/dashboard/manillas?ver=catalogo", text: "publicar al menos una pieza" }]),
  ];

  return (
    <div className={`${s.root} ${manillasFonts} p-4 pb-28 md:p-8`}>
      <PageHeader
        title="Manillas"
        subtitle={`Pedidos activos: ${active} · Piezas publicadas: ${published}`}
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

      <nav className={s.tabs} aria-label="Secciones del taller">
        {tabs.map((x) => (
          <a key={x.id} href={x.id === "pedidos" ? "/dashboard/manillas" : `/dashboard/manillas?ver=${x.id}`} aria-current={x.id === tab ? "page" : undefined}>
            {x.label}
          </a>
        ))}
      </nav>

      {!shop.isOpen && missing.length > 0 && (
        <p className={s.todo}>
          {isMain ? "Para abrir la tienda te falta " : "Para mostrar tus piezas te falta "}
          {missing.map((m, i) => (
            <Fragment key={m.href}>
              {i > 0 && " y "}
              <a href={m.href}>{m.text}</a>
            </Fragment>
          ))}
          .
        </p>
      )}

      {tab === "pedidos" && (
        <Pedidos orders={orders} shop={shop} hex={hex} estado={estado} origin={publicOrigin((await headers()).get("host"))} />
      )}
      {tab === "catalogo" && <Catalogo designs={designs} others={others} hex={hex} fromNotebook={fromNotebook} q={q} />}
      {tab === "inventario" && <div className="max-w-[560px]"><Inventario beads={beads} /></div>}
      {tab === "vendedores" && <div className="max-w-[640px]"><Vendedores others={others} /></div>}
      {tab === "ajustes" && <div className="max-w-[560px]"><Ajustes shop={shop} isMain={isMain} noticePhone={await noticePhone(userId, shop.whatsapp)} /></div>}
    </div>
  );
}
