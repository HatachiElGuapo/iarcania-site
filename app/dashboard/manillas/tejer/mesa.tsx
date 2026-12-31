"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bracelet3D } from "@/components/manillas/bracelet-3d";
import { WRIST_SIZES, beadsAround, countBeads } from "@/lib/manillas/pattern";
import { DEFAULT_BEAD, cm, fullSize, rowRuns, type BeadSize } from "@/lib/manillas/weave";
import { ActionForm } from "../action-form";
import { addNotebookDesigns } from "../actions";
import { Cuaderno } from "./cuaderno";
import { Cuadricula } from "./cuadricula";
import { SKETCH_GROUP, type Kind, type Piece, type StockBead } from "./piece";
import s from "@/app/manillas/manillas.module.css";
import t from "./tejer.module.css";


const SIZE_KEY = "manillas_medida_cuenta";
const rowKey = (id: string) => `manillas_tejido_${id}`;

function read<T>(key: string, ok: (v: unknown) => v is T): T | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return ok(v) ? v : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sin almacenamiento: el avance vive solo en la página
  }
}
const isRow = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isSize = (v: unknown): v is BeadSize => {
  const x = v as BeadSize | null;
  return !!x && [x.along, x.across].every((n) => typeof n === "number" && n >= 5 && n <= 100);
};

/** Los del cuaderno llevan su número, para poder señalarlos sin confundirlos. */
const label = (p: Piece) => (p.group === SKETCH_GROUP ? `${p.id.replace("cuaderno-", "")}. ${p.name}` : p.name);

const KINDS: [Kind | null, string][] = [
  [null, "Todas"],
  ["individual", "Individuales"],
  ["grupo", "Grupos"],
  ["aretes", "Aretes"],
];

export function Mesa({
  full,
  pieces,
  initialId,
  beads: owned,
  extraBeads,
  store,
}: {
  full: boolean; // página completa: sin el menú del panel
  pieces: Piece[];
  initialId: string | null;
  beads: StockBead[];
  store: string;
  extraBeads: StockBead[]; // colores que usan los del cuaderno y aún no están en el taller
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"tejer" | "cuaderno">(initialId ? "tejer" : "cuaderno");
  const [id, setId] = useState(initialId);
  const [kind, setKind] = useState<Kind | null>(null);
  const [theme, setTheme] = useState<string | null>(null);
  const ofKind = pieces.filter((p) => !kind || p.kind === kind);
  const themes = [...new Set(ofKind.flatMap((p) => (p.theme ? [p.theme] : [])))].sort((a, b) => a.localeCompare(b, "es"));
  // Si el tipo elegido no tiene ese tema, el tema no filtra en vez de dejar la lista vacía.
  const activeTheme = theme && themes.includes(theme) ? theme : null;
  const shown = ofKind.filter((p) => !activeTheme || p.theme === activeTheme);
  const piece = shown.find((p) => p.id === id) ?? shown[0];
  const beads = useMemo(() => [...owned, ...extraBeads], [owned, extraBeads]);
  const hex = useMemo(() => Object.fromEntries(beads.map((b) => [b.code, b.hex])), [beads]);
  // Pasa a la pieza de al lado; después de la última vuelve a la primera.
  const step = (by: number) => {
    const i = shown.findIndex((p) => p.id === piece?.id);
    setId(shown[(i + by + shown.length) % shown.length].id);
  };
  const groups = [...new Set(shown.map((p) => p.group))];

  return (
    <div className={`${s.in} ${s.section} ${t.page} ${full ? t.full : ""}`}>
      <div className={s.top}>
        <div>
          <nav className={t.links}>
            <a href="/dashboard/manillas" className={t.back}>← Taller</a>
            {!full && (
              <a
                href={`/dashboard/manillas/tejer?completa=1${piece ? `&pieza=${piece.id}` : ""}`}
                target="_blank"
                rel="noopener"
                className={t.open}
              >
                Abrir en página completa ↗
              </a>
            )}
          </nav>
          <h1 className={t.title}>Mesa de tejido</h1>
        </div>
        <div className={s.bar} role="group" aria-label="Qué hacer">
          <button type="button" aria-pressed={mode === "tejer"} disabled={!piece} onClick={() => setMode("tejer")}>
            Tejer
          </button>
          <button type="button" aria-pressed={mode === "cuaderno"} onClick={() => setMode("cuaderno")}>
            Pasar un diseño del cuaderno
          </button>
        </div>
      </div>
      {mode === "cuaderno" || !piece ? (
        <Cuaderno
          beads={owned}
          hex={hex}
          store={store}
          onSaved={() => {
            router.refresh();
          }}
        />
      ) : (
        <>
          <div className={t.filters}>
            <div className={s.bar} role="group" aria-label="Filtrar por tipo">
              {KINDS.filter(([k]) => !k || k === kind || pieces.some((p) => p.kind === k)).map(([k, text]) => (
                <button key={text} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{text}</button>
              ))}
            </div>
            {themes.length > 0 && (
              <label>
                Tema
                <select value={activeTheme ?? ""} onChange={(e) => setTheme(e.target.value || null)}>
                  <option value="">Todos</option>
                  {themes.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className={t.pick}>
            <label>
              Pieza ({shown.length})
              <select value={piece.id} onChange={(e) => setId(e.target.value)}>
                {groups.map((g) => (
                  <optgroup key={g} label={g}>
                    {shown.filter((p) => p.group === g).map((p) => (
                      <option key={p.id} value={p.id}>{label(p)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <button type="button" aria-label="Anterior pieza" disabled={shown.length < 2} onClick={() => step(-1)}>← Anterior</button>
            <button type="button" aria-label="Siguiente pieza" disabled={shown.length < 2} onClick={() => step(1)}>Siguiente →</button>
          </div>
          {piece.group === SKETCH_GROUP && (
            <div className={t.sketch}>
              <p>Los pasé de tu cuaderno cuadro por cuadro. Guárdalos para ponerles precio y publicarlos.</p>
              <ActionForm action={addNotebookDesigns} submitLabel="Guardar en mi catálogo" variant="primary" />
            </div>
          )}
          <Tejer key={piece.id} piece={piece} beads={beads} hex={hex} />
        </>
      )}
    </div>
  );
}

function Tejer({ piece, beads, hex }: { piece: Piece; beads: StockBead[]; hex: Record<string, string> }) {
  const p = piece.pattern;
  const [wristCm, setWristCm] = useState(piece.wristCm ?? 16);
  const [size, setSize] = useState<BeadSize>(DEFAULT_BEAD);
  const [savedRow, setSavedRow] = useState(0);
  const total = beadsAround(p, wristCm);
  const row = Math.min(savedRow, total - 1);
  const byCode = useMemo(() => new Map(beads.map((b) => [b.code, b])), [beads]);
  const nameOf = (code: string) => byCode.get(code)?.name ?? code;

  useEffect(() => {
    setSavedRow(read(rowKey(piece.id), isRow) ?? 0);
    setSize(read(SIZE_KEY, isSize) ?? DEFAULT_BEAD);
  }, [piece.id]);

  const goTo = (next: number) => {
    const r = Math.min(total - 1, Math.max(0, next));
    setSavedRow(r);
    write(rowKey(piece.id), r);
  };
  const resize = (key: keyof BeadSize, value: number) => {
    const next = { ...size, [key]: value };
    if (!isSize(next)) return;
    setSize(next);
    write(SIZE_KEY, next);
  };

  const full = fullSize(p, wristCm, size);
  const runs = rowRuns(p, row);
  const need = Object.entries(countBeads(p, wristCm)).sort((a, b) => b[1] - a[1]);

  return (
    <div className={t.desk}>
      <div>
        <h2>Así queda</h2>
        <Bracelet3D
          pattern={p}
          hex={hex}
          wristCm={wristCm}
          mark={row}
          className={t.stage}
          barClassName={`${s.bar} ${t.tools}`}
        />
        <p className={s.note}>
          {p.earring ? "Arrástralos para girarlos." : "Arrástrala para girarla e inclinarla."} El borde dorado es la fila que estás tejiendo.
        </p>

        <section className={t.guide} aria-label="Guía por filas">
          <div className={s.top}>
            <h2>Fila {row + 1} de {total}</h2>
            <div className={s.bar}>
              <button type="button" disabled={row === 0} onClick={() => goTo(row - 1)}>Anterior</button>
              <button type="button" className={s.go} disabled={row === total - 1} onClick={() => goTo(row + 1)}>
                Fila lista, siguiente
              </button>
            </div>
          </div>
          <div className={t.progress} role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={row + 1} aria-label="Avance">
            <i style={{ width: `${((row + 1) / total) * 100}%` }} />
          </div>
          <ol className={t.runs} aria-live="polite">
            {runs.map((r, i) => (
              <li key={i}>
                <i style={{ background: hex[r.code] }} />
                <b>{r.n}</b> {nameOf(r.code)}
              </li>
            ))}
          </ol>
          <p className={s.note}>De izquierda a derecha. Tu avance queda guardado en este navegador.</p>
          {row > 0 && <button type="button" onClick={() => goTo(0)}>Volver a la fila 1</button>}
        </section>

        <h2>Cuentas que necesitas{p.earring && " para el par"}</h2>
        <ul className={t.need}>
          {need.map(([code, n]) => {
            const have = byCode.get(code)?.stock ?? 0;
            return (
              <li key={code}>
                <i style={{ background: hex[code] }} />
                <span>{nameOf(code)}</span>
                <b>{n.toLocaleString("es-CO")}</b>
                <small className={have < n ? t.short : undefined}>
                  {have < n ? `faltan ${(n - have).toLocaleString("es-CO")}` : "tienes suficientes"}
                </small>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <h2>Cuadrícula y medidas</h2>
        <p className={s.sub}>
          {full.cols} cuadros de ancho por {full.rows} de largo: {cm(full.widthCm)} × {cm(full.lengthCm)}
          {p.earring && " cada arete, sin el gancho"}.
        </p>
        <Cuadricula pattern={p} hex={hex} nameOf={nameOf} total={total} size={size} row={row} onRow={goTo} />
        <div className={`${s.two} ${t.sizes}`}>
          <label>
            10 cuentas a lo ancho (mm)
            <input
              key={`a${size.across}`}
              type="number"
              min={5}
              max={100}
              step={0.5}
              defaultValue={size.across}
              onBlur={(e) => resize("across", Number(e.target.value))}
            />
          </label>
          <label>
            10 cuentas a lo largo (mm)
            <input
              key={`l${size.along}`}
              type="number"
              min={5}
              max={100}
              step={0.5}
              defaultValue={size.along}
              onBlur={(e) => resize("along", Number(e.target.value))}
            />
          </label>
        </div>
        <p className={s.note}>
          Para que los centímetros sean exactos, pon 10 cuentas tuyas en fila, mídelas con una regla y escribe el
          resultado aquí.
        </p>
        {p.repeats && (
          <label className={t.wrist}>
            Muñeca
            <select value={wristCm} disabled={piece.wristCm != null} onChange={(e) => setWristCm(Number(e.target.value))}>
              {WRIST_SIZES.map((c) => <option key={c} value={c}>{c} cm</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
