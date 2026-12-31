"use client";

import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bracelet3D } from "@/components/manillas/bracelet-3d";
import { BraceletCanvas } from "@/components/manillas/bracelet-canvas";
import {
  MAX_LENGTH,
  MAX_ROWS,
  ROW_OPTIONS,
  countBeads,
  customPrice,
  designPriceLabel,
  fillArea,
  flipPattern,
  isRecolor,
  priceLabel,
  recolorName,
  resizeFigure,
  shiftPattern,
  swapColor,
  totalBeads,
  type Pattern,
} from "@/lib/manillas/pattern";
import { cellsFor, cellsInBox, paintPicks, pathBetween, pickCounts, withPicks, type PickMode } from "@/lib/manillas/picks";
import { MOTIF_NAMES, blankFigure, makeMotif } from "@/lib/manillas/motifs";
import { saveDesign, updateDesignPattern } from "./actions";
import { WristSelect, stallOf, type Asking, type Design, type Draft, type Stall } from "./comun";
import s from "./manillas.module.css";

const ROW_NAME: Record<number, string> = { 5: "Fina", 7: "Media", 9: "Ancha", 11: "Extra" };
const MIN_ROWS = 2;
const MIN_LENGTH = 4;
const ZOOMS = [1, 1.5, 2.2, 3];
const TOOLS = [
  ["pintar", "Pintar"],
  ["contar", "Contar"],
  ["llenar", "Llenar zona"],
  ["tomar", "Tomar color"],
] as const;
const PICK_MODES: [PickMode, string][] = [
  ["una", "Una"],
  ["cuadro", "Cuadro"],
  ["fila", "Fila"],
  ["color", "Color"],
];
const NONE: ReadonlySet<number> = new Set();
type Tool = (typeof TOOLS)[number][0];

const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const Bead = memo(function Bead({ cell, color, label, picked }: { cell: number; color: string; label: string; picked: boolean }) {
  return <button type="button" data-cell={cell} className={picked ? s.picked : undefined} aria-pressed={picked || undefined} style={{ background: color }} aria-label={label} />;
});

const Guardados = memo(function Guardados({
  designs,
  stalls,
  currentId,
  onPick,
}: {
  designs: Design[];
  stalls: Stall[];
  currentId: string | null;
  onPick: (d: Design) => void;
}) {
  const [query, setQuery] = useState("");
  const q = plain(query.trim());
  const found = designs.filter((d) => !q || plain(`${d.name} ${d.theme ?? ""} ${d.description ?? ""}`).includes(q));
  return (
    <section className={s.saved} aria-label="Diseños guardados">
      <div className={s.top}>
        <h3>Diseños guardados</h3>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar un diseño" aria-label="Buscar un diseño" />
      </div>
      <div className={s.strip}>
        {found.map((d) => (
          <button key={d.id} type="button" aria-pressed={d.id === currentId} onClick={() => onPick(d)}>
            <BraceletCanvas pattern={d.pattern} hex={stallOf(stalls, d.sellerId).hex} />
            <span>{d.name}{d.hidden && " (oculto)"}</span>
          </button>
        ))}
        {found.length === 0 && <p className={s.note}>Ningún diseño se llama así.</p>}
      </div>
    </section>
  );
});

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className={s.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" aria-label={`Quitar ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output>{value}</output>
      <button type="button" aria-label={`Agregar ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

export function Disenador({
  draft,
  onChange,
  designs,
  stalls,
  mySellerId,
  onAsk,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  designs: Design[];
  stalls: Stall[];
  mySellerId: string | null;
  onAsk: (a: Asking) => void;
}) {
  const { pattern: p, wristCm } = draft;
  const from = designs.find((d) => d.id === draft.designId);
  const recolored = !!from && !from.hidden && isRecolor(from.pattern, p);
  // Un diseño de catálogo con otros colores sigue siendo de quien lo vende.
  const stall = stallOf(stalls, recolored ? from.sellerId : draft.sellerId);
  const { hex, beads, rule } = stall;
  const [color, setColor] = useState(beads.find((b) => b.code === "turquesa")?.code ?? beads[0]?.code ?? "");
  const [tool, setTool] = useState<Tool>("pintar");
  const [mirror, setMirror] = useState(p.repeats);
  const [finger, setFinger] = useState(false);
  const [zoom, setZoom] = useState(0);
  // Cada paso guarda también de qué diseño era: deshacer hasta otro no debe
  // dejar «Guardar cambios» apuntando al equivocado.
  const [undo, setUndo] = useState<Draft[]>([]);
  const [redo, setRedo] = useState<Draft[]>([]);
  // Conteo: cada paso guarda lo elegido antes, para poder deshacerlo.
  const [picked, setPicked] = useState(NONE);
  const [pickLog, setPickLog] = useState<ReadonlySet<number>[]>([]);
  const [pickMode, setPickMode] = useState<PickMode>("una");
  const boxStart = useRef({ cell: 0, before: NONE });
  const [corner, setCorner] = useState<number | null>(null); // primera esquina tocada
  const [choosing, setChoosing] = useState(true); // contando: arrastrar sobre la manilla elige, o la gira
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);
  const painting = useRef(false);
  const lastTouch = useRef(false);
  const lastPoint = useRef({ x: 0, y: 0 });
  // El arrastre dispara eventos más rápido que los renders: se pinta sobre
  // la última versión, no sobre la del render.
  const current = useRef(draft);
  current.current = draft;
  const pickedNow = useRef(picked);
  pickedNow.current = picked;
  const cornerNow = useRef(corner);
  cornerNow.current = corner;

  const names = useMemo(() => new Map(beads.map((b) => [b.code, b.name])), [beads]);
  const price = recolored ? from.price : customPrice(p, wristCm, rule);
  const priceText = recolored ? designPriceLabel(price, p) : priceLabel(price);
  const counts = Object.entries(countBeads(p, wristCm)).sort((a, b) => b[1] - a[1]);

  const counting = tool === "contar";
  const choose = () => {
    setTool("contar");
    setChoosing(true);
    setFinger(true); // para contar, lo natural es pasar el dedo
  };
  const stopCounting = () => {
    setTool("pintar");
    setFinger(false);
    setCorner(null);
  };
  const pickedByColor = pickCounts(p, picked);
  const clearPicks = () => {
    setPicked(NONE);
    setPickLog([]);
    setCorner(null);
  };
  /** Tocar suma o quita; arrastrar siempre suma. Con «Cuadro» se arrastra, o se tocan las dos esquinas. */
  const pickCell = useCallback((cell: number, first: boolean, dragging: boolean, ring = false) => {
    const now = pickedNow.current;
    const pattern = current.current.pattern;
    const apply = (next: ReadonlySet<number>) => {
      pickedNow.current = next;
      setPicked(next);
    };
    const closing = pickMode === "cuadro" && !dragging && cornerNow.current != null;
    if (first && !closing) {
      boxStart.current = { cell, before: now };
      setPickLog((log) => [...log.slice(-99), now]);
    }
    if (pickMode === "cuadro") {
      const { cell: from, before } = boxStart.current;
      apply(withPicks(before, cellsInBox(pattern, from, cell, ring), true));
      setCorner(dragging || closing ? null : cell);
      return;
    }
    const cells = cellsFor(pattern, cell, pickMode);
    apply(withPicks(now, cells, dragging || !cells.every((c) => now.has(c))));
  }, [pickMode]);
  const pickOnRing = useCallback((cell: number, first: boolean, dragging: boolean) => pickCell(cell, first, dragging, true), [pickCell]);

  const put = (next: Draft) => {
    const { rows, length, repeats } = current.current.pattern;
    // Con otro tamaño, las posiciones elegidas ya no son las mismas cuentas.
    if (rows !== next.pattern.rows || length !== next.pattern.length || repeats !== next.pattern.repeats) clearPicks();
    current.current = next;
    onChange(next);
  };
  const set = (pattern: Pattern) => put({ ...current.current, pattern });
  const snapshot = () => {
    const before = current.current;
    setUndo((u) => [...u.slice(-59), before]);
    setRedo([]);
  };
  /** Un cambio de una sola vez, que se puede deshacer. */
  const edit = (pattern: Pattern) => {
    snapshot();
    set(pattern);
  };
  const load = (pattern: Pattern, designId: string | null = null, sellerId = current.current.sellerId) => {
    snapshot();
    setMirror(pattern.repeats);
    setTool((t) => (t === "contar" ? t : "pintar"));
    clearPicks();
    put({ ...current.current, pattern, designId, sellerId });
  };
  const pick = (d: Design) => {
    const { codes, beads: theirs } = stallOf(stalls, d.sellerId);
    if (!codes.has(color)) setColor(theirs[0]?.code ?? "");
    load(d.pattern, d.id, d.sellerId);
  };

  function paint(cell: number) {
    const now = current.current.pattern;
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

  /** Las herramientas de un toque. Devuelve true si ya se encargó de la cuenta. */
  function tap(cell: number) {
    const now = current.current.pattern;
    if (tool === "tomar") {
      setColor(now.palette[now.cells[cell]]);
      setTool("pintar");
      return true;
    }
    if (tool === "llenar") {
      const next = fillArea(now, cell, color);
      if (next !== now) edit(next);
      return true;
    }
    return false;
  }

  function step(stack: Draft[], setStack: typeof setUndo, setOther: typeof setUndo) {
    const target = stack[stack.length - 1];
    if (!target) return;
    const before = current.current;
    setStack((x) => x.slice(0, -1));
    setOther((x) => [...x, before]);
    put({ ...target, wristCm: before.wristCm });
  }

  function resizeMotif(rows: number) {
    const off = Math.floor((p.rows - rows) / 2);
    edit({
      ...p,
      rows,
      cells: Array.from({ length: rows * p.length }, (_, i) => {
        const r = Math.min(p.rows - 1, Math.max(0, Math.floor(i / p.length) + off));
        return p.cells[r * p.length + (i % p.length)];
      }),
    });
  }

  // En el telar una figura está de pie: a la derecha es otra fila del tejido, y abajo, más adelante.
  const move = (right: number, down: number) => {
    clearPicks();
    edit(p.repeats ? shiftPattern(p, down, right) : shiftPattern(p, right, down));
  };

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
  // Con el dedo, arrastrar mueve la página y tocar pinta, salvo que se pida pintar arrastrando.
  const drags = finger || (p.repeats && zoom === 0);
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
      {designs.length > 0 && <Guardados designs={designs} stalls={stalls} currentId={draft.designId} onPick={pick} />}
      <div className={s.designer}>
        <div>
          <Bracelet3D
            pattern={p}
            hex={hex}
            wristCm={wristCm}
            piece={draft.designId ?? "propio"}
            picked={counting ? picked : undefined}
            onPick={counting ? pickOnRing : undefined}
            picking={counting && choosing}
            badge={counting && <div className={s.badge} aria-hidden="true"><b>{picked.size.toLocaleString("es-CO")}</b> {picked.size === 1 ? "cuenta" : "cuentas"}</div>}
            className={`${s.stage} ${p.repeats ? "" : s.figure}`}
            barClassName={`${s.bar} ${s.views}`}
          >
            <div className={s.hands} role="group" aria-label="Qué hace el dedo o el ratón sobre la manilla">
              <button type="button" aria-pressed={!counting || !choosing} onClick={() => setChoosing(false)}>Mover la manilla</button>
              <button type="button" aria-pressed={counting && choosing} onClick={choose}>Elegir y contar</button>
            </div>
          </Bracelet3D>
          <div className={s.paints}>
            {counting ? (
              <>
                <p className={s.tally} role="status">Llevas <b>{picked.size.toLocaleString("es-CO")}</b> {picked.size === 1 ? "cuenta" : "cuentas"}</p>
                <div className={s.tallyInfo}>
                {corner != null ? (
                  <p className={s.note}>Ahora toca la esquina contraria.</p>
                ) : picked.size === 0 ? (
                  <p className={s.note}>
                    {pickMode === "cuadro"
                      ? "Arrastra de una esquina a la otra, o toca las dos esquinas."
                      : "Toca las cuentas o pasa el dedo por encima. Si tocas una marcada, se quita."}
                  </p>
                ) : (
                  <ul className={s.tallyColors}>
                    {pickedByColor.map(([code, n]) => (
                      <li key={code}><i style={{ background: hex[code] }} />{names.get(code) ?? code} <b>{n.toLocaleString("es-CO")}</b></li>
                    ))}
                  </ul>
                )}
                </div>
                <div className={s.bar} role="group" aria-label="Qué se cuenta al tocar">
                  {PICK_MODES.map(([id, text]) => (
                    <button key={id} type="button" aria-pressed={pickMode === id} onClick={() => {
                      setPickMode(id);
                      setCorner(null);
                    }}>{text}</button>
                  ))}
                  <button type="button" disabled={!picked.size} onClick={clearPicks}>Borrar</button>
                </div>
              </>
            ) : (
              <>
            <h3>Color: <span className={s.accent}>{names.get(color)}</span></h3>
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
              </>
            )}
            <div className={s.bar} role="group" aria-label="Herramienta">
              {counting ? (
                <button type="button" className={s.go} onClick={stopCounting}>Listo</button>
              ) : TOOLS.map(([id, text]) => (
                <button key={id} type="button" aria-pressed={tool === id} onClick={() => (id === "contar" ? choose() : setTool(id))}>{text}</button>
              ))}
              {counting ? (
                <button
                  type="button"
                  disabled={!pickLog.length}
                  onClick={() => {
                    setPicked(pickLog[pickLog.length - 1]);
                    setPickLog(pickLog.slice(0, -1));
                    setCorner(null);
                  }}
                >
                  Deshacer
                </button>
              ) : (
                <>
                  <button type="button" disabled={!undo.length} onClick={() => step(undo, setUndo, setRedo)}>Deshacer</button>
                  <button type="button" disabled={!redo.length} onClick={() => step(redo, setRedo, setUndo)}>Rehacer</button>
                  {picked.size > 0 && (
                    <button type="button" onClick={() => edit(paintPicks(p, picked, color))}>Pintar las contadas ({picked.size.toLocaleString("es-CO")})</button>
                  )}
                </>
              )}
              {!(p.repeats && zoom === 0) && (
                <button type="button" className={s.touchOnly} aria-pressed={counting ? undefined : drags} onClick={() => setFinger(!finger)}>
                  {!counting ? "Arrastrar el dedo" : finger ? "Mover la página" : "Elegir arrastrando"}
                </button>
              )}
            </div>
          </div>
          <div className={`${s.bar} ${s.zoomBar}`}>
            <span>Telar</span>
            <button type="button" aria-label="Alejar el telar" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
            <button type="button" aria-label="Acercar el telar" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
          </div>
          <div className={zoom ? s.loomZoom : s.loomBox}>
            <div
              className={`${s.loom} ${p.repeats ? "" : s.loomFigure}`}
              role="group"
              aria-label="Telar"
              style={{
                gridTemplateColumns: `repeat(${p.repeats ? p.length : p.rows}, minmax(0, 1fr))`,
                width: zoom ? `${ZOOMS[zoom] * 100}%` : undefined,
                maxWidth: zoom ? "none" : undefined,
                touchAction: drags ? "none" : "pan-x pan-y",
              }}
              onPointerDown={(e) => {
                lastTouch.current = e.pointerType === "touch";
                dragged.current = false;
                const cell = cellAt(e.target as Element);
                if (cell == null || (tool !== "pintar" && !counting) || (!drags && lastTouch.current)) return;
                e.preventDefault();
                // El dedo captura la cuenta donde empezó; se suelta para seguirlo por el telar.
                (e.target as Element).releasePointerCapture?.(e.pointerId);
                painting.current = true;
                lastPoint.current = { x: e.clientX, y: e.clientY };
                dragStart.current = cell;
                if (counting) return; // todavía no se sabe si es un toque o un arrastre
                snapshot();
                paint(cell);
              }}
              onPointerMove={(e) => {
                if (!painting.current) return;
                const to = { x: e.clientX, y: e.clientY };
                for (const { x, y } of pathBetween(lastPoint.current, to)) {
                  const cell = cellAt(document.elementFromPoint(x, y));
                  if (cell == null) continue;
                  if (!counting) {
                    paint(cell);
                    continue;
                  }
                  if (!dragged.current) {
                    if (cell === dragStart.current) continue;
                    dragged.current = true;
                    pickCell(dragStart.current ?? cell, true, true);
                  }
                  pickCell(cell, false, true);
                }
                lastPoint.current = to;
              }}
              onClick={(e) => {
                const cell = cellAt(e.target as Element);
                if (cell == null || tap(cell)) return;
                // detail 0 = teclado; con el ratón ya se pintó al bajar.
                if (counting) {
                  if (!dragged.current) pickCell(cell, true, false);
                  return;
                }
                if (e.detail !== 0 && (drags || !lastTouch.current)) return;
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
                    picked={counting && picked.has(cell)}
                    label={`Fila ${p.repeats ? r : c}, cuenta ${p.repeats ? c : r}, ${names.get(code) ?? code}`}
                  />
                );
              })}
            </div>
          </div>
          <p className={s.note}>
            {counting && (p.repeats || p.earring)
              ? p.earring ? "Cuentas un solo arete: para el par, multiplica por dos." : "Cuentas el dibujo una sola vez, aunque se repita alrededor de la muñeca."
              : p.repeats
              ? "Pinta el motivo en el telar: se repite alrededor de la muñeca."
              : p.earring
                ? "Los dos aretes son iguales."
                : "Esta figura ocupa toda la manilla y no se repite."}
          </p>
        </div>
        <div>
          <h3>Cuentas: {totalBeads(p, wristCm).toLocaleString("es-CO")}</h3>
          <ul className={s.counts}>
            {counts.map(([code, n]) => (
              <li key={code}>
                <button type="button" onClick={() => setColor(code)} aria-label={`Usar ${names.get(code) ?? code}`}>
                  <i style={{ background: hex[code] }} />
                  <span>{names.get(code) ?? code}</span>
                  <b>{n.toLocaleString("es-CO")}</b>
                </button>
                <button type="button" disabled={code === color} onClick={() => edit(swapColor(p, code, color))} aria-label={`Cambiar ${names.get(code) ?? code} por ${names.get(color) ?? color}`}>
                  Cambiar
                </button>
              </li>
            ))}
          </ul>
          <p className={s.note}>«Cambiar» pasa ese color al que tienes elegido ({names.get(color)}) en todo el diseño.</p>

          <h3 className={s.block}>Mover el dibujo</h3>
          <div className={s.bar}>
            <button type="button" aria-label="Mover a la izquierda" onClick={() => move(-1, 0)}>←</button>
            <button type="button" aria-label="Mover arriba" onClick={() => move(0, -1)}>↑</button>
            <button type="button" aria-label="Mover abajo" onClick={() => move(0, 1)}>↓</button>
            <button type="button" aria-label="Mover a la derecha" onClick={() => move(1, 0)}>→</button>
            <button type="button" onClick={() => {
              clearPicks();
              edit(flipPattern(p));
            }}>Voltear</button>
          </div>
          <div className={s.bar}>
            <button type="button" aria-pressed={mirror} onClick={() => setMirror(!mirror)}>Pintar en espejo</button>
            <button type="button" onClick={() => edit({ ...p, palette: [color], cells: p.cells.map(() => 0) })}>Pintar todo</button>
          </div>

          <h3 className={s.block}>Tamaño</h3>
          {p.repeats ? (
            <label>
              Ancho
              <select value={p.rows} onChange={(e) => resizeMotif(Number(e.target.value))}>
                {(ROW_OPTIONS.includes(p.rows) ? ROW_OPTIONS : [...ROW_OPTIONS, p.rows]).map((n) => (
                  <option key={n} value={n}>{ROW_NAME[n] ? `${ROW_NAME[n]}, ` : ""}{n} cuentas</option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <Stepper label="Ancho" value={p.rows} min={Math.min(MIN_ROWS, p.rows)} max={MAX_ROWS} onChange={(n) => edit(resizeFigure(p, n, p.length))} />
              <Stepper label="Largo" value={p.length} min={Math.min(MIN_LENGTH, p.length)} max={MAX_LENGTH} onChange={(n) => edit(resizeFigure(p, p.rows, n))} />
            </>
          )}
          {!p.earring && (
            <label className={s.wrist}>
              Muñeca
              <WristSelect value={wristCm} onChange={(cm) => onChange({ ...draft, wristCm: cm })} />
            </label>
          )}

          <h3 className={s.block}>Empezar de cero</h3>
          <div className={s.bar}>
            {MOTIF_NAMES.map((n) => (
              <button key={n} type="button" onClick={() => load(makeMotif(n, p.repeats ? p.rows : 9))}>{n}</button>
            ))}
            <button type="button" onClick={() => load(blankFigure(color))}>Figura en blanco</button>
          </div>

          {stalls.length > 1 && (
            <label className={s.block}>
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
          {mySellerId && (
            <Guardar
              pattern={p}
              design={from?.sellerId === mySellerId ? from : undefined}
              onSaved={(id) => put({ ...current.current, designId: id, sellerId: mySellerId })}
            />
          )}
          <div className={`${s.block} ${price == null ? s.priceTbd : s.priceBig}`}>{priceText}</div>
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
        </div>
      </div>
    </div>
  );
}

function Guardar({ pattern, design, onSaved }: { pattern: Pattern; design: Design | undefined; onSaved: (id: string) => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [state, setState] = useState<{ busy?: boolean; text?: string }>({});

  async function run(save: () => ReturnType<typeof saveDesign>, done: string) {
    setState({ busy: true });
    try {
      const r = await save();
      setState({ text: r.ok ? done : r.error });
      if (!r.ok) return;
      setName("");
      onSaved(r.id);
      router.refresh();
    } catch {
      setState({ text: "No se pudo guardar. Inténtalo de nuevo." });
    }
  }

  return (
    <div className={s.save}>
      <h3>Guardar</h3>
      {design && (
        <button
          type="button"
          disabled={state.busy}
          onClick={() => {
            if (!confirm(`¿Reemplazar «${design.name}» con lo que tienes ahora? El dibujo anterior no se guarda.`)) return;
            void run(() => updateDesignPattern({ id: design.id, pattern }), `«${design.name}» quedó con los cambios.`);
          }}
        >
          Guardar cambios en «{design.name}»
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => saveDesign({ name, pattern }), "Guardado como diseño nuevo. Está oculto: solo lo ves tú.");
        }}
      >
        <label>
          Guardar como diseño nuevo
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" maxLength={60} required />
        </label>
        <button disabled={state.busy}>Guardar nuevo</button>
      </form>
      {state.text && <p className={s.note} role="status">{state.text}</p>}
    </div>
  );
}
