"use client";
/* eslint-disable @next/next/no-img-element -- fotos ya optimizadas en public/libreria */

import { useEffect, useMemo, useRef, useState } from "react";
import { bookState, cop, orderMessage, type Book } from "@/lib/libreria/books";
import s from "./libreria.module.css";

const BAG = "libreria_bolsa";
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const STATE_TEXT = { guardado: "No está a la venta", vendido: "Vendido" } as const;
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
  sold,
  whatsapp,
  about,
  isPreview,
}: {
  books: Book[];
  sold: string[];
  whatsapp: string | null;
  about: string | null;
  isPreview: boolean;
}) {
  const [currentId, setCurrentId] = useState(books[0].id);
  const [side, setSide] = useState<Side>("portada");
  const [query, setQuery] = useState("");
  const [bag, setBag] = useState<string[]>([]);
  const [copied, setCopied] = useState<"" | "si" | "no">("");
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
    setCopied("");
    try {
      localStorage.setItem(BAG, JSON.stringify(ids));
    } catch {}
  }

  const state = (b: Book) => bookState(b, sold);
  const book = books.find((b) => b.id === currentId) ?? books[0];
  const bookNow = state(book);
  // Lo que se vendió mientras estaba en la bolsa ya no cuenta.
  const inBag = books.filter((b) => bag.includes(b.id) && state(b) === "venta");
  const total = inBag.reduce((sum, b) => sum + (b.price ?? 0), 0);
  const pending = inBag.some((b) => b.price == null);
  const message = orderMessage(inBag);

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
              <p>La bolsa escribe el pedido y lo abre en WhatsApp. Ahí acordamos el pago y la entrega.</p>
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
          {inBag.length === 0 ? (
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
              <p className={pending ? s.note : s.price}>
                Total: {!pending ? cop(total) : total ? `${cop(total)} más lo que está por confirmar` : "por confirmar"}
              </p>
              {whatsapp ? (
                <a className={s.wa} target="_blank" rel="noopener" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`}>
                  Pedir por WhatsApp
                </a>
              ) : (
                <p className={s.small}>El botón de WhatsApp aparece cuando guardes tu número en Ajustes.</p>
              )}
              <button
                type="button"
                className={s.wide}
                onClick={() => {
                  if (!navigator.clipboard) return setCopied("no");
                  navigator.clipboard.writeText(message).then(() => setCopied("si"), () => setCopied("no"));
                }}
              >
                {copied === "si" ? "Pedido copiado" : copied === "no" ? "No se pudo copiar" : "Copiar pedido"}
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
