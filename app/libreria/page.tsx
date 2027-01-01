import type { Metadata } from "next";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { BOOKS, STATE_TEXT, bookState, cop } from "@/lib/libreria/books";
import { bookUrl, booksOrigin } from "@/lib/libreria/host";
import { bookstoreUserId } from "@/lib/libreria/session";
import { getBookstore } from "@/lib/libreria/shop";
import { Tienda } from "./tienda";
import s from "./libreria.module.css";

// Pública. Mientras esté cerrada solo la ve su dueño (vista previa en el panel).
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ libro?: string | string[] }> };

/** Con `?libro=` el enlace se ve en WhatsApp con la portada, el título y el precio. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [shop, { libro }, h] = await Promise.all([getBookstore(), searchParams, headers()]);
  const base: Metadata = {
    title: "Librería",
    description: "Libros usados con foto real, estado y precio. Haz tu pedido en la página.",
    robots: shop?.isOpen ? undefined : { index: false },
    manifest: null,
    appleWebApp: null,
  };
  const book = shop?.isOpen ? BOOKS.find((b) => b.id === libro) : undefined;
  if (!shop || !book) return base;
  const now = bookState(book, shop.sold);
  const cost = now !== "venta" ? STATE_TEXT[now] : book.price == null ? "Precio por confirmar" : cop(book.price);
  const host = h.get("host");
  const title = `${book.title}, de ${book.author}`;
  const description = [cost, book.summary].filter(Boolean).join(" · ");
  const images = book.noCover ? undefined : [{ url: `${booksOrigin(host)}/libreria/${book.id}-enlace.jpg`, width: 1200, height: 630, alt: `Portada de ${book.title}` }];
  return {
    ...base,
    title,
    description,
    openGraph: { type: "website", locale: "es_CO", siteName: "Librería", url: bookUrl(host, book.id), title, description, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function LibreriaPage({ searchParams }: Props) {
  const [shop, session, { libro }] = await Promise.all([getBookstore(), auth(), searchParams]);
  const isOwner = !!shop && shop.userId === bookstoreUserId(session);
  const visible = shop && (shop.isOpen || isOwner);
  return (
    <div className={s.root}>
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- solo esta página usa estas letras */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600&family=Instrument+Serif&display=swap" />
      {visible ? (
        <Tienda books={BOOKS} startId={BOOKS.find((b) => b.id === libro)?.id} sold={shop.sold} about={shop.about} isPreview={!shop.isOpen} />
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
