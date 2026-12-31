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
import s from "./manillas.module.css";

type Seller = { id: string; name: string; delivery: string | null; rule: PriceRule; beads: BeadColor[] };
/** Cada vendedor tiene sus propios colores: el mismo código puede no ser el mismo tono. */
type Stall = Seller & { hex: Record<string, string>; codes: ReadonlySet<string> };
type Design = {
  id: string;
  sellerId: string;
  name: string;
  theme: string | null;
  description: string | null;
  price: number | null;
  photo: string | null;
  pattern: Pattern;
};
const isSample = (d: Design) => d.id.startsWith("muestra-");
const ROW_NAME: Record<number, string> = { 5: "Fina", 7: "Media", 9: "Ancha", 11: "Extra" };
type Draft = { pattern: Pattern; wristCm: number; designId: string | null; sellerId: string };
type Asking = { name: string; sellerId: string; seller: string | null; price: number | null; priceText: string; designId: string | null; pattern: Pattern | null; wristCm: number; earring: boolean };

const DRAFT_KEY = "manillas_borrador";

const stallOf = (stalls: Stall[], id: string) => stalls.find((x) => x.id === id) ?? stalls[0];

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
  isSeller,
  isHidden,
  isOpen,
}: {
  brand: string;
  sellers: Seller[];
  designs: Design[];
  samples: Design[];
  isSeller: boolean;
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
  const designs = useMemo(() => [...published, ...samples], [published, samples]);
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
            designs={designs}
            stalls={stalls}
            isSeller={isSeller}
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

function WristSelect({ value, onChange }: { value: number; onChange: (cm: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {WRIST_SIZES.map((cm) => (
        <option key={cm} value={cm}>{cm} cm</option>
      ))}
    </select>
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
          <Image src={design.photo} alt={`Foto de la manilla ${design.name}`} width={425} height={1400} className={s.photo} />
        ) : (
          <BraceletCanvas
            pattern={p}
            hex={hex}
            wristCm={wristCm}
            spin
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
            {design.photo && (
              <div className={s.bar}>
                <button type="button" aria-pressed={!photo} onClick={() => setPhoto(false)}>Tejido</button>
                <button type="button" aria-pressed={photo} onClick={() => setPhoto(true)}>Foto real</button>
              </div>
            )}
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
            <button type="button" onClick={() => onEdit(design, p, wristCm)}>Cambiar colores</button>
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

const Bead = memo(function Bead({ cell, color, label }: { cell: number; color: string; label: string }) {
  return <button type="button" data-cell={cell} style={{ background: color }} aria-label={label} />;
});

function Disenador({
  draft,
  onChange,
  designs,
  stalls,
  isSeller,
  onAsk,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  designs: Design[];
  stalls: Stall[];
  isSeller: boolean;
  onAsk: (a: Asking) => void;
}) {
  const { pattern: p, wristCm } = draft;
  const from = designs.find((d) => d.id === draft.designId);
  const recolored = !!from && isRecolor(from.pattern, p);
  // Un diseño de catálogo con otros colores sigue siendo de quien lo vende.
  const stall = stallOf(stalls, recolored ? from.sellerId : draft.sellerId);
  const { hex, beads, rule } = stall;
  const [color, setColor] = useState(beads.find((b) => b.code === "turquesa")?.code ?? beads[0]?.code ?? "");
  const [mirror, setMirror] = useState(p.repeats);
  const [undo, setUndo] = useState<Pattern[]>([]);
  const [redo, setRedo] = useState<Pattern[]>([]);
  const painting = useRef(false);
  const lastTouch = useRef(false);
  // El arrastre dispara eventos más rápido que los renders: se pinta sobre
  // la última versión, no sobre la del render.
  const current = useRef(p);
  current.current = p;

  const names = useMemo(() => new Map(beads.map((b) => [b.code, b.name])), [beads]);
  const price = recolored ? from.price : customPrice(p, wristCm, rule);
  const priceText = recolored ? designPriceLabel(price, p) : priceLabel(price);
  const colorCount = Object.keys(countBeads(p, wristCm)).length;

  const set = (pattern: Pattern, designId = draft.designId) => {
    current.current = pattern;
    onChange({ ...draft, pattern, designId });
  };
  const snapshot = () => {
    const before = current.current;
    setUndo((u) => [...u.slice(-59), before]);
    setRedo([]);
  };
  const replace = (pattern: Pattern, designId: string | null = null) => {
    snapshot();
    setMirror(pattern.repeats);
    set(pattern, designId);
  };

  function paint(cell: number) {
    const now = current.current;
    const r = Math.floor(cell / now.length);
    const c = cell % now.length;
    // El espejo de una figura es a lo ancho; el de un motivo, a lo largo.
    const twin = now.repeats ? r * now.length + (now.length - 1 - c) : (now.rows - 1 - r) * now.length + c;
    const targets = mirror ? [cell, twin] : [cell];
    if (targets.every((t) => now.palette[now.cells[t]] === color)) return;
    const palette = now.palette.includes(color) ? now.palette : [...now.palette, color];
    const cells = [...now.cells];
    for (const t of targets) cells[t] = palette.indexOf(color);
    set({ ...now, palette, cells });
  }

  function step(stack: Pattern[], setStack: typeof setUndo, setOther: typeof setUndo) {
    const target = stack[stack.length - 1];
    if (!target) return;
    const before = current.current;
    setStack((x) => x.slice(0, -1));
    setOther((x) => [...x, before]);
    set(target);
  }

  function resize(rows: number) {
    const off = Math.floor((p.rows - rows) / 2);
    replace({
      ...p,
      rows,
      cells: Array.from({ length: rows * p.length }, (_, i) => {
        const r = Math.min(p.rows - 1, Math.max(0, Math.floor(i / p.length) + off));
        return p.cells[r * p.length + (i % p.length)];
      }),
    });
  }

  useEffect(() => {
    const up = () => {
      painting.current = false;
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const cellAt = (el: Element | null) => {
    const v = (el as HTMLElement | null)?.dataset?.cell;
    return v == null ? null : Number(v);
  };
  // Las figuras se muestran de pie, como en el telar: se recorren por filas
  // del tejido; los motivos, acostados.
  const order = useMemo(
    () =>
      p.repeats
        ? Array.from({ length: p.rows * p.length }, (_, i) => i)
        : Array.from({ length: p.rows * p.length }, (_, i) => (i % p.rows) * p.length + Math.floor(i / p.rows)),
    [p.repeats, p.rows, p.length],
  );

  return (
    <div className={`${s.in} ${s.section}`}>
      <h2>Diseña tu manilla</h2>
      <div className={s.designer}>
        <div>
          <BraceletCanvas
            pattern={p}
            hex={hex}
            wristCm={wristCm}
            spin
            label="Vista previa de tu manilla"
            className={`${s.stage} ${p.repeats ? "" : s.figure}`}
          />
          <div
            className={`${s.loom} ${p.repeats ? "" : s.loomFigure}`}
            role="group"
            aria-label="Telar"
            style={{ gridTemplateColumns: `repeat(${p.repeats ? p.length : p.rows}, minmax(0, 1fr))` }}
            onPointerDown={(e) => {
              lastTouch.current = e.pointerType === "touch";
              const cell = cellAt(e.target as Element);
              // En las figuras el dedo desplaza la página; se pinta al tocar.
              if (cell == null || (!p.repeats && lastTouch.current)) return;
              e.preventDefault();
              painting.current = true;
              snapshot();
              paint(cell);
            }}
            onPointerMove={(e) => {
              if (!painting.current) return;
              const cell = cellAt(document.elementFromPoint(e.clientX, e.clientY));
              if (cell != null) paint(cell);
            }}
            onClick={(e) => {
              const cell = cellAt(e.target as Element);
              if (cell == null || (e.detail !== 0 && (p.repeats || !lastTouch.current))) return;
              snapshot();
              paint(cell);
            }}
          >
            {order.map((cell) => {
              const code = p.palette[p.cells[cell]];
              const r = Math.floor(cell / p.length) + 1;
              const c = (cell % p.length) + 1;
              return (
                <Bead
                  key={cell}
                  cell={cell}
                  color={hex[code]}
                  label={`Fila ${p.repeats ? r : c}, cuenta ${p.repeats ? c : r}, ${names.get(code) ?? code}`}
                />
              );
            })}
          </div>
          <div className={s.bar}>
            <button type="button" disabled={!undo.length} onClick={() => step(undo, setUndo, setRedo)}>Deshacer</button>
            <button type="button" disabled={!redo.length} onClick={() => step(redo, setRedo, setUndo)}>Rehacer</button>
            <button type="button" aria-pressed={mirror} onClick={() => setMirror(!mirror)}>Espejo</button>
            <button
              type="button"
              onClick={() => {
                snapshot();
                set({ ...p, palette: [color], cells: p.cells.map(() => 0) });
              }}
            >
              Pintar todo
            </button>
          </div>
          <p className={s.note}>
            {p.repeats
              ? "Pinta el motivo en el telar: se repite alrededor de la muñeca."
              : p.earring
                ? "Los dos aretes son iguales. En el celular, toca cada cuenta para pintarla."
                : "Esta figura ocupa toda la manilla y no se repite. En el celular, toca cada cuenta para pintarla."}
          </p>
        </div>
        <div>
          <h3>Color de la cuenta: <span className={s.accent}>{names.get(color)}</span></h3>
          <div className={s.palette}>
            {beads.map((b) => (
              <button
                key={b.code}
                type="button"
                style={{ background: b.hex }}
                aria-label={b.name}
                title={b.name}
                aria-pressed={b.code === color}
                onClick={() => setColor(b.code)}
              />
            ))}
          </div>
          <h3>Empezar desde un tejido</h3>
          <div className={`${s.bar} ${s.presets}`}>
            {MOTIF_NAMES.map((n) => (
              <button key={n} type="button" onClick={() => replace(makeMotif(n, p.repeats ? p.rows : 9))}>{n}</button>
            ))}
            <button type="button" onClick={() => replace(blankFigure(color))}>Figura en blanco</button>
          </div>
          <div className={s.two}>
            <label>
              Ancho
              <select value={p.rows} disabled={!p.repeats} onChange={(e) => resize(Number(e.target.value))}>
                {(ROW_OPTIONS.includes(p.rows) ? ROW_OPTIONS : [...ROW_OPTIONS, p.rows]).map((n) => (
                  <option key={n} value={n}>{ROW_NAME[n] ?? "Figura"}, {n} cuentas</option>
                ))}
              </select>
            </label>
            {!p.earring && (
              <label>
                Muñeca
                <WristSelect value={wristCm} onChange={(cm) => onChange({ ...draft, wristCm: cm })} />
              </label>
            )}
          </div>
          {stalls.length > 1 && (
            <label>
              Quién la teje
              <select
                value={stall.id}
                disabled={recolored}
                onChange={(e) => {
                  const next = stallOf(stalls, e.target.value);
                  if (!next.codes.has(color)) setColor(next.beads[0]?.code ?? "");
                  onChange({ ...draft, sellerId: next.id });
                }}
              >
                {stalls.map((x) => {
                  const missing = p.palette.some((code) => !x.codes.has(code));
                  return (
                    <option key={x.id} value={x.id} disabled={missing}>
                      {x.name}{missing && " (no tiene estos colores)"}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
          <p>
            {totalBeads(p, wristCm).toLocaleString("es-CO")} cuentas de {colorCount} {colorCount === 1 ? "color" : "colores"}
          </p>
          <div className={price == null ? s.priceTbd : s.priceBig}>{priceText}</div>
          <button
            type="button"
            className={s.go}
            onClick={() =>
              onAsk({
                name: recolored ? recolorName(from.name, from.pattern, p) : "Diseño propio",
                sellerId: stall.id,
                seller: stalls.length > 1 ? stall.name : null,
                price,
                priceText,
                designId: recolored ? from.id : null,
                pattern: p,
                wristCm,
                earring: !!p.earring,
              })
            }
          >
            {p.earring ? "Encargar estos aretes" : "Encargar esta manilla"}
          </button>
          {isSeller && <GuardarDiseno pattern={p} />}
        </div>
      </div>
    </div>
  );
}

function GuardarDiseno({ pattern }: { pattern: Pattern }) {
  const [name, setName] = useState("");
  const [state, setState] = useState<{ busy?: boolean; text?: string }>({});
  return (
    <form
      className={s.save}
      onSubmit={async (e) => {
        e.preventDefault();
        setState({ busy: true });
        try {
          const r = await saveDesign({ name, pattern });
          setState({ text: r.ok ? "Guardada en tu taller, sin publicar." : r.error });
          if (r.ok) setName("");
        } catch {
          setState({ text: "No se pudo guardar. Inténtalo de nuevo." });
        }
      }}
    >
      <label>
        Guardar como manilla de tu catálogo
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" maxLength={60} required />
      </label>
      <button disabled={state.busy}>Guardar en el taller</button>
      {state.text && <p className={s.note} role="status">{state.text}</p>}
    </form>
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
