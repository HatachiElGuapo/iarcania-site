import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { BOOKS } from "@/lib/libreria/books";
import { bookstoreUserId } from "@/lib/libreria/session";
import { getBookstore } from "@/lib/libreria/shop";
import { Tienda } from "./tienda";
import s from "./libreria.module.css";

// Pública. Mientras esté cerrada solo la ve su dueño (vista previa en el panel).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getBookstore();
  return {
    title: "Librería",
    description: "Libros usados con foto real, estado y precio. Arma tu pedido y envíalo por WhatsApp.",
    robots: shop?.isOpen ? undefined : { index: false },
    manifest: null,
    appleWebApp: null,
  };
}

export default async function LibreriaPage() {
  const [shop, session] = await Promise.all([getBookstore(), auth()]);
  const isOwner = !!shop && shop.userId === bookstoreUserId(session);
  const visible = shop && (shop.isOpen || isOwner);
  return (
    <div className={s.root}>
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- solo esta página usa estas letras */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600&family=Instrument+Serif&display=swap" />
      {visible ? (
        <Tienda books={BOOKS} sold={shop.sold} whatsapp={shop.whatsapp} about={shop.about} isPreview={!shop.isOpen} />
      ) : (
        <main className={s.closed}>
          <h1>Muy pronto</h1>
          <p>Estamos ordenando los libros de esta librería.</p>
          <p className={s.small}><a href="/libreria/entrar">Administrar</a></p>
        </main>
      )}
    </div>
  );
}
