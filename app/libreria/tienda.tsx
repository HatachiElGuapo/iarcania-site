"use client";
/* eslint-disable @next/next/no-img-element -- fotos ya optimizadas en public/libreria */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { STATE_TEXT, bookState, cop, totalText, type Book } from "@/lib/libreria/books";
import { BOOKS_ORDER, bookUrl } from "@/lib/libreria/host";
import { shareLink } from "@/lib/manillas/share";
import s from "./libreria.module.css";

const BAG = "libreria_bolsa";
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
type Sent = { number: number; whatsappUrl: string | null };
type Side = "portada" | "atras" | "firma";

function Photo({ book, side = "portada", mini }: { book: Book; side?: Side; mini?: boolean }) {
  if (side === "portada" && book.noCover) {
    return (
      <span className={`${s.book} ${s.blank}`}>
        <b>{book.title}</b>
        <span>{book.author}</span>
        <i>Foto pendiente</i>
      </span>
    );
  }
  const alt = { portada: `Portada de ${book.title}`, atras: `${book.back} de ${book.title}`, firma: `Firma en ${book.title}` }[side];
  const file = side !== "portada" ? `${book.id}-${side}` : mini ? `${book.id}-mini` : book.id;
  return (
    <span className={`${s.book} ${side === "portada" ? "" : s.flip}`}>
      <img src={`/libreria/${file}.webp`} alt={mini ? "" : alt} width={640} height={984} loading={mini ? "lazy" : undefined} />
    </span>
  );
}

export function Tienda({
  books,
  startId,
  sold,
  about,
  isPreview,
}: {
  books: Book[];
  startId?: string; // el libro del enlace con que llegó
  sold: string[];
  about: string | null;
  isPreview: boolean;
}) {
  const [currentId, setCurrentId] = useState(startId ?? books[0].id);
  const [copied, setCopied] = useState(false);
  const [side, setSide] = useState<Side>("portada");
  const [query, setQuery] = useState("");
  const [bag, setBag] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const detail = useRef<HTMLElement>(null);

  // Se lee al montar: en el servidor no hay localStorage.
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(BAG) ?? "[]");
      if (Array.isArray(saved)) setBag(saved.filter((x) => typeof x === "string"));
    } catch {}
  }, []);

  function changeBag(ids: string[]) {
    setBag(ids);
    setError("");
    setSent(null);
    try {
      localStorage.setItem(BAG, JSON.stringify(ids));
    } catch {}
  }

  const state = (b: Book) => bookState(b, sold);
  const book = books.find((b) => b.id === currentId) ?? books[0];
  const bookNow = state(book);
  // Lo que se vendió mientras estaba en la bolsa ya no cuenta.
  const inBag = books.filter((b) => bag.includes(b.id) && state(b) === "venta");
  const pending = inBag.some((b) => b.price == null);

  async function order(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const res = await fetch(BOOKS_ORDER, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...f, ids: inBag.map((b) => b.id) }),
      });
      const r = (await res.json()) as ({ ok: true } & Sent) | { ok: false; error: string };
      if (r.ok) {
        changeBag([]);
        setSent(r);
      } else setError(r.error);
    } catch {
      setError("No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.");
    }
    setBusy(false);
  }

  const found = useMemo(() => {
    const q = plain(query.trim());
    const order = { venta: 0, vendido: 1, guardado: 2 };
    return books
      .filter((b) => plain(`${b.title} ${b.author} ${b.genre}`).includes(q))
      .sort((a, b) => order[bookState(a, sold)] - order[bookState(b, sold)]);
  }, [books, query, sold]);

  function open(id: string) {
    setCurrentId(id);
    setSide("portada");
    setCopied(false);
    history.replaceState(null, "", `?libro=${id}`); // por si copian la dirección de arriba
    detail.current?.scrollIntoView();
  }

  const sides: { id: Side; label: string }[] = [
    { id: "portada", label: "Portada" },
    ...(book.back ? [{ id: "atras" as const, label: book.back }] : []),
    ...(book.signed ? [{ id: "firma" as const, label: "Firma" }] : []),
  ];

  return (
    <>
      {isPreview && <p className={s.preview}>Está cerrada: solo tú la ves. <a href="/dashboard/libreria">Ajustes</a></p>}
      <header className={`${s.in} ${s.nav}`}>
        <b>Librería</b>
        <a href="#libros">Libros</a>
        <a href="#comprar">Cómo comprar</a>
        {about && <a href="#nosotros">La librería</a>}
        <button type="button" onClick={() => dialog.current?.showModal()}>Bolsa ({inBag.length})</button>
      </header>
      <main>
        <section className={s.detail} ref={detail}>
          <div className={s.stage}>
            <Photo key={book.id + side} book={book} side={side} />
            {sides.length > 1 && (
              <div className={s.bar} role="group" aria-label="Lado del libro">
                {sides.map((x) => (
                  <button key={x.id} type="button" aria-pressed={x.id === side} onClick={() => setSide(x.id)}>{x.label}</button>
                ))}
              </div>
            )}
          </div>
          <div className={s.text}>
            <h1>{book.title}</h1>
            <p>{book.author}</p>
            {book.summary && <p>{book.summary}</p>}
            {book.details && <p className={s.small}>{book.details}</p>}
            <div className={s.buy}>
              {bookNow === "venta" ? (
                <>
                  <span className={book.price == null ? s.note : s.price}>{book.price == null ? "Precio por confirmar" : cop(book.price)}</span>
                  <button
                    type="button"
                    className={s.go}
                    onClick={() => {
                      if (!bag.includes(book.id)) changeBag([...bag, book.id]);
                      dialog.current?.showModal();
                    }}
                  >
                    {bag.includes(book.id) ? "Ver en tu bolsa" : "Agregar a la bolsa"}
                  </button>
                </>
              ) : (
                <span className={s.note}>{STATE_TEXT[bookNow]}</span>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (!(await shareLink(bookUrl(location.host, book.id), book.title))) return;
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
              >
                {copied ? "Enlace copiado" : "Compartir"}
              </button>
            </div>
          </div>
        </section>

        <section className={`${s.in} ${s.section}`} id="libros">
          <div className={s.head}>
            <h2>Todos los libros</h2>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar título, autor o género"
              aria-label="Buscar título, autor o género"
            />
          </div>
          {found.map((b) => {
            const st = state(b);
            return (
              <button key={b.id} type="button" className={s.item} aria-pressed={b.id === book.id} onClick={() => open(b.id)}>
                <Photo book={b} mini />
                <span className={s.title}>{b.title}<small>{b.author}</small></span>
                <span className={s.genre}>{b.genre}</span>
                <span className={s.cost}>{st !== "venta" ? STATE_TEXT[st] : b.price == null ? "Por confirmar" : cop(b.price)}</span>
              </button>
            );
          })}
          {found.length === 0 && <p>No hay libros con esa palabra.</p>}
        </section>

        <section className={s.info}>
          <div className={s.in}>
            <div id="comprar">
              <h2>Cómo comprar</h2>
              <p>Agrega a la bolsa los libros que quieras. Hay un solo ejemplar de cada uno.</p>
              <p>Haz el pedido con tu nombre y tu WhatsApp. Por ahí acordamos el pago y la entrega.</p>
            </div>
            {about && (
              <div id="nosotros">
                <h2>La librería</h2>
                <p className={s.about}>{about}</p>
              </div>
            )}
          </div>
        </section>
      </main>
      <footer className={`${s.in} ${s.footer}`}>
        <span>Librería, Colombia</span>
        <a href="/libreria/entrar">Administrar</a>
      </footer>

      <dialog
        ref={dialog}
        className={s.bag}
        aria-label="Tu bolsa"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className={s.bagIn}>
          <div className={s.head}>
            <h2>Tu bolsa</h2>
            <button type="button" onClick={() => dialog.current?.close()}>Cerrar</button>
          </div>
          {sent ? (
            <>
              <p className={s.note} role="status">Pedido #{sent.number} recibido</p>
              <p>Te escribiremos por WhatsApp para acordar el pago y la entrega.</p>
              {sent.whatsappUrl && <a className={s.wa} target="_blank" rel="noopener" href={sent.whatsappUrl}>Escribir ahora por WhatsApp</a>}
            </>
          ) : inBag.length === 0 ? (
            <p>Todavía está vacía.</p>
          ) : (
            <>
              {inBag.map((b) => (
                <div key={b.id} className={s.row}>
                  <Photo book={b} mini />
                  <div>{b.title}<small>{b.price == null ? "Precio por confirmar" : cop(b.price)}</small></div>
                  <button type="button" aria-label={`Quitar ${b.title}`} onClick={() => changeBag(bag.filter((x) => x !== b.id))}>Quitar</button>
                </div>
              ))}
              <p className={pending ? s.note : s.price}>Total: {totalText(inBag)}</p>
              <form className={s.order} onSubmit={order}>
                <label>Tu nombre<input name="name" required maxLength={60} autoComplete="name" /></label>
                <label>Tu WhatsApp<input name="phone" type="tel" required maxLength={30} autoComplete="tel" /></label>
                <label>Notas (si quieres)<input name="notes" maxLength={300} /></label>
                <label className={s.trap} aria-hidden="true">Sitio web<input name="website" tabIndex={-1} autoComplete="off" /></label>
                {error && <p className={s.error} role="alert">{error}</p>}
                <button className={`${s.go} ${s.wide}`} disabled={busy}>{busy ? "Enviando…" : "Hacer el pedido"}</button>
                <p className={s.small}>Usamos tu nombre y tu número solo para este pedido.</p>
              </form>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
