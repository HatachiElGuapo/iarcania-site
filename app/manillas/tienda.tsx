"use client";

import Image from "next/image";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { BraceletCanvas } from "@/components/manillas/bracelet-canvas";
import {
  MAX_QUANTITY,
  ROW_OPTIONS,
  WRIST_SIZES,
  countBeads,
  customPrice,
  designPriceLabel,
  isRecolor,
  parsePattern,
  priceLabel,
  recolorName,
  totalBeads,
  type BeadColor,
  type Pattern,
  type PriceRule,
} from "@/lib/manillas/pattern";
import { MOTIF_NAMES, blankFigure, colorways, makeMotif } from "@/lib/manillas/motifs";
import { createOrder, saveDesign, type OrderResult } from "./actions";
import { WristSelect, stallOf, type Asking, type Design, type Draft, type Seller, type Stall } from "./comun";
import { Disenador } from "./disenador";
import s from "./manillas.module.css";

const isSample = (d: Design) => d.id.startsWith("muestra-");

const DRAFT_KEY = "manillas_borrador";

function readDraft(stalls: Stall[]): Draft | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    const stall = stallOf(stalls, raw?.sellerId);
    const pattern = parsePattern(raw?.pattern, stall.codes);
    if (!pattern || !WRIST_SIZES.includes(raw.wristCm)) return null;
    return { pattern, wristCm: raw.wristCm, designId: typeof raw.designId === "string" ? raw.designId : null, sellerId: stall.id };
  } catch {
    return null;
  }
}

export function Tienda({
  brand,
  sellers,
  designs: published,
  samples,
  hidden,
  mySellerId,
  isHidden,
  isOpen,
}: {
  brand: string;
  sellers: Seller[];
  designs: Design[];
  samples: Design[];
  hidden: Design[];
  mySellerId: string | null;
  isHidden: boolean;
  isOpen: boolean;
}) {
  const stalls = useMemo<Stall[]>(
    () =>
      sellers.map((x) => ({
        ...x,
        hex: Object.fromEntries(x.beads.map((b) => [b.code, b.hex])),
        codes: new Set(x.beads.map((b) => b.code)),
      })),
    [sellers],
  );
  const isSeller = mySellerId != null;
  const designs = useMemo(() => [...published, ...samples], [published, samples]);
  const editable = useMemo(() => [...published, ...hidden], [published, hidden]);
  const [view, setView] = useState<"catalogo" | "disenador">("catalogo");
  const [draft, setDraft] = useState<Draft>(() => ({
    pattern: makeMotif("Rombos", 9),
    wristCm: 16,
    designId: null,
    sellerId: stalls[0].id,
  }));
  const [asking, setAsking] = useState<Asking | null>(null);

  // El borrador y la pestaña (#disena) se leen después de montar, para no
  // desajustar la hidratación.
  useEffect(() => {
    const saved = readDraft(stalls);
    if (saved) setDraft(saved);
    const sync = () => setView(location.hash === "#disena" ? "disenador" : "catalogo");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [stalls]);

  function changeDraft(next: Draft) {
    setDraft(next);
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
    } catch {
      // sin almacenamiento (modo privado): el borrador vive solo en la página
    }
  }

  return (
    <>
      {isSeller && (!isOpen || isHidden) && (
        <p className={s.preview}>
          {isOpen
            ? "Tus piezas están ocultas: aquí solo las ves tú."
            : "Vista previa: la tienda está cerrada y solo la ven quienes venden en ella."} <a href="/dashboard/manillas">Ir al taller</a>
        </p>
      )}
      <header className={s.header}>
        <div className={s.in}>
          <b>{brand}</b>
          <a href="#catalogo" aria-current={view === "catalogo" ? "page" : undefined}>Catálogo</a>
          <a href="#disena" aria-current={view === "disenador" ? "page" : undefined}>Diseña la tuya</a>
          {isSeller && <a href="/dashboard/manillas">Taller</a>}
        </div>
      </header>
      <main>
        {view === "catalogo" ? (
          <Catalogo
            designs={designs}
            stalls={stalls}
            onAsk={setAsking}
            onEdit={(d, pattern, wristCm) => {
              changeDraft({ pattern, wristCm, designId: d.id, sellerId: d.sellerId });
              location.hash = "disena";
              window.scrollTo(0, 0);
            }}
          />
        ) : (
          <Disenador
            draft={draft}
            onChange={changeDraft}
            designs={editable}
            stalls={stalls}
            mySellerId={mySellerId}
            onAsk={setAsking}
          />
        )}
      </main>
      <footer className={s.footer}>
        <div className={s.in}><a className={s.accent} href="/manillas/entrar">Administrar</a><br />Tejidas a mano, por encargo. Precios en pesos colombianos.
          {samples.length > 0 && " Las manillas marcadas «Muestra» son inventadas y no salen al abrir la tienda."}</div>
      </footer>
      {asking && <Pedido asking={asking} delivery={stallOf(stalls, asking.sellerId).delivery} onClose={() => setAsking(null)} />}
    </>
  );
}

function Catalogo({
  designs,
  stalls,
  onAsk,
  onEdit,
}: {
  designs: Design[];
  stalls: Stall[];
  onAsk: (a: Asking) => void;
  onEdit: (d: Design, pattern: Pattern, wristCm: number) => void;
}) {
  const [id, setId] = useState(designs[0]?.id);
  const [combo, setCombo] = useState(0);
  const [photo, setPhoto] = useState(false);
  const [moving, setMoving] = useState(true);
  const [theme, setTheme] = useState<string | null>(null);
  const [sellerId, setSellerId] = useState<string | null>(null);
  const [kind, setKind] = useState<"manillas" | "aretes" | null>(null);
  const [wristCm, setWristCm] = useState(16);
  const design = designs.find((d) => d.id === id) ?? designs[0];
  const { hex, codes, name: sellerName, delivery } = stallOf(stalls, design?.sellerId ?? "");
  const combos = useMemo(() => (design ? colorways(design.pattern, codes) : []), [design, codes]);
  const several = stalls.length > 1;
  const themes = [...new Set(designs.flatMap((d) => (d.theme ? [d.theme] : [])))];
  const bothKinds = new Set(designs.map((d) => !!d.pattern.earring)).size > 1;
  const visible = designs.filter(
    (d) =>
      (!theme || d.theme === theme) &&
      (!sellerId || d.sellerId === sellerId) &&
      (!kind || (kind === "aretes") === !!d.pattern.earring),
  );

  if (!design) {
    return (
      <div className={`${s.in} ${s.empty}`}>
        <h1>El catálogo está por llegar</h1>
        <p>Mientras tanto, puedes diseñar tu propia manilla y pedir que la tejamos.</p>
        <a className={s.go} href="#disena">Diseñar mi manilla</a>
      </div>
    );
  }

  const p = combos[combo] ?? design.pattern;

  return (
    <div className={s.stageBg}>
      <div className={s.in}>
        {photo && design.photo ? (
          <Image src={design.photo} alt={`Foto de la manilla ${design.name}`} width={425} height={1400} unoptimized={design.photo.includes("?")} className={s.photo} />
        ) : (
          <BraceletCanvas
            pattern={p}
            hex={hex}
            wristCm={wristCm}
            spin
            moving={moving}
            onGrab={() => setMoving(false)}
            label={`${p.earring ? "" : "Manilla "}${design.name}; arrastra para girar`}
            className={`${s.big} ${p.repeats ? "" : s.figure}`}
          />
        )}
        <div className={s.detail}>
          <div>
            <h1>{design.name}</h1>
            {several && <p className={s.sub}>La teje y la vende <span className={s.accent}>{sellerName}</span>.</p>}
            {design.description && <p className={s.sub}>{design.description}</p>}
            {!p.repeats && (
              <p className={s.sub}>
                {p.rows} cuentas de ancho por {p.length} de largo, {totalBeads(p, wristCm).toLocaleString("es-CO")} en
                total{p.earring && " para el par"}, y {p.palette.length} colores.
              </p>
            )}
            {combos.length > 1 && (
              <div className={s.swatches} role="group" aria-label="Combinación de colores">
                {combos.map((c, i) => {
                  const used = [...new Set(c.palette)];
                  const slice = 100 / used.length;
                  const stops = used.map((code, j) => `${hex[code]} ${j * slice}% ${(j + 1) * slice}%`);
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={i === combo}
                      aria-label={used.join(", ")}
                      style={{ background: `conic-gradient(${stops.join(", ")})` }}
                      onClick={() => setCombo(i)}
                    />
                  );
                })}
              </div>
            )}
            <div className={s.bar}>
              {design.photo && (
                <>
                  <button type="button" aria-pressed={!photo} onClick={() => setPhoto(false)}>Tejido</button>
                  <button type="button" aria-pressed={photo} onClick={() => setPhoto(true)}>Foto real</button>
                </>
              )}
              {!(photo && design.photo) && (
                <button type="button" onClick={() => setMoving(!moving)}>{moving ? "Dejar quieta" : "Girar sola"}</button>
              )}
            </div>
            {delivery && <p className={`${s.sub} ${s.delivery}`}>{delivery}</p>}
          </div>
          <div className={s.buy}>
            <span className={design.price == null ? s.priceTbd : s.price}>{designPriceLabel(design.price, design.pattern)}</span>
            {!p.earring && <label>Muñeca<WristSelect value={wristCm} onChange={setWristCm} /></label>}
            <button
              type="button"
              className={s.go}
              onClick={() => onAsk({
                  name: combo ? recolorName(design.name, design.pattern, p) : design.name,
                  sellerId: design.sellerId,
                  seller: several ? sellerName : null,
                  price: design.price,
                  priceText: designPriceLabel(design.price, design.pattern),
                  designId: design.id,
                  pattern: combo ? p : null,
                  wristCm,
                  earring: !!p.earring,
                })}
            >
              Encargar
            </button>
            <button type="button" onClick={() => onEdit(design, p, wristCm)}>Cambiar el diseño</button>
          </div>
        </div>
        {designs.length > 1 && (
          <section className={s.catalog}>
            <div className={s.top}>
              <h2>Catálogo</h2>
              {several && (
                <div className={s.bar} role="group" aria-label="Filtrar por vendedor">
                  {[null, ...stalls].map((x) => (
                    <button key={x?.id ?? "todos"} type="button" aria-pressed={sellerId === (x?.id ?? null)} onClick={() => setSellerId(x?.id ?? null)}>
                      {x ? x.name : "De todos"}
                    </button>
                  ))}
                </div>
              )}
              {bothKinds && (
                <div className={s.bar} role="group" aria-label="Filtrar por tipo">
                  {([[null, "Todo"], ["manillas", "Manillas"], ["aretes", "Aretes"]] as const).map(([k, text]) => (
                    <button key={text} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                      {text}
                    </button>
                  ))}
                </div>
              )}
              {themes.length > 1 && (
                <div className={s.bar} role="group" aria-label="Filtrar por tema">
                  {[null, ...themes].map((t) => (
                    <button key={t ?? "todos"} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>
                      {t ?? "Todos"}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className={s.grid}>
              {visible.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={d.id === design.id}
                    onClick={() => {
                      setId(d.id);
                      setPhoto(false);
                      setCombo(0);
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    <BraceletCanvas pattern={d.pattern} hex={stallOf(stalls, d.sellerId).hex} />
                    <h3>{d.name}</h3>
                    <span>{designPriceLabel(d.price, d.pattern)}{isSample(d) && " · Muestra"}</span>
                    {several && <span>{stallOf(stalls, d.sellerId).name}</span>}
                  </button>
                ))}
            </div>
            {visible.length === 0 && <p className={s.sub}>No hay piezas de este tipo en ese tema.</p>}
          </section>
        )}
      </div>
    </div>
  );
}

function Pedido({ asking, delivery, onClose }: { asking: Asking; delivery: string | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [wristCm, setWristCm] = useState(asking.wristCm);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OrderResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog ref={ref} className={s.dialog} onClose={onClose} aria-label="Encargar manilla">
      {result?.ok ? (
        <>
          <h2>Pedido #{result.number} recibido</h2>
          <p className={s.sub}>Envíaselo a {result.seller} por WhatsApp para acordar el pago y la entrega.</p>
          {result.paymentInfo && (
            <>
              <h3 className={s.pay}>Le pagas directamente a {result.seller}</h3>
              <pre>{result.paymentInfo}</pre>
            </>
          )}
          <pre>{result.message}</pre>
          <p className={s.sub}>
            <a className={s.accent} href={result.trackPath} target="_blank" rel="noopener">Ver cómo va mi pedido</a>. Guarda ese
            enlace: es solo tuyo y también va en el mensaje.
          </p>
          <div className={s.bar}>
            <a className={s.go} href={result.whatsappUrl} target="_blank" rel="noopener">Abrir WhatsApp</a>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(result.message).then(() => setCopied(true), () => {})}
            >
              {copied ? "Copiado" : "Copiar"}
            </button>
            <button type="button" onClick={() => ref.current?.close()}>Cerrar</button>
          </div>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              setResult(
                await createOrder({
                  designId: asking.designId,
                  sellerId: asking.sellerId,
                  pattern: asking.pattern,
                  wristCm,
                  quantity: Number(f.get("quantity")),
                  name: String(f.get("name")),
                  phone: String(f.get("phone")),
                  notes: String(f.get("notes")),
                  website: String(f.get("website")),
                }),
              );
            } catch {
              setResult({ ok: false, error: "No se pudo enviar. Revisa tu conexión e inténtalo de nuevo." });
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>{asking.name}</h2>
          <p className={s.sub}>{asking.price == null ? asking.priceText : `${asking.priceText} por ${asking.earring ? "par" : "unidad"}`}</p>
          {asking.seller && <p className={s.sub}>Le compras a {asking.seller}.</p>}
          {delivery && <p className={`${s.sub} ${s.delivery}`}>{delivery}</p>}
          <label>Nombre<input name="name" required maxLength={60} autoComplete="name" /></label>
          <label>Tu WhatsApp<input name="phone" type="tel" required maxLength={30} autoComplete="tel" /></label>
          <div className={s.two}>
            {asking.earring ? null : asking.pattern ? (
              <label>Muñeca<input value={`${wristCm} cm`} readOnly /></label>
            ) : (
              <label>Muñeca<WristSelect value={wristCm} onChange={setWristCm} /></label>
            )}
            <label>
              Cantidad
              <input name="quantity" type="number" min={1} max={MAX_QUANTITY} defaultValue={1} required />
            </label>
          </div>
          <label>Notas<textarea name="notes" maxLength={300} rows={2} /></label>
          <label className={s.trap} aria-hidden="true">
            Sitio web<input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <p className={s.note}>Usamos tu nombre y tu número solo para este pedido.</p>
          {result && !result.ok && <p className={s.error} role="alert">{result.error}</p>}
          <div className={s.bar}>
            <button className={s.go} disabled={busy}>{busy ? "Enviando…" : "Hacer el pedido"}</button>
            <button type="button" onClick={() => ref.current?.close()}>Cancelar</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
