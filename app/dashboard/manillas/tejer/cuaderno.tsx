"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { saveDesign } from "@/app/manillas/actions";
import { Bracelet3D } from "@/components/manillas/bracelet-3d";
import { compact, type BeadColor, type Pattern } from "@/lib/manillas/pattern";
import { padLength } from "@/lib/manillas/weave";
import { cellsToPattern, mesh, projector, readCells, snap, type Point } from "@/lib/manillas/photo";
import s from "@/app/manillas/manillas.module.css";
import t from "./tejer.module.css";

const MAX_WIDTH = 24; // los mismos topes que valida parsePattern
const MAX_LENGTH = 90;
const START: Point[] = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }];
const CORNER = ["arriba a la izquierda", "arriba a la derecha", "abajo a la derecha", "abajo a la izquierda"];
const EDGE = ["de arriba", "de la derecha", "de abajo", "de la izquierda"];
const EDGE_UV = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
const FLAT: (Point | null)[] = [null, null, null, null];
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// La foto se procesa en el navegador: no se sube a ningún lado.
export function Cuaderno({
  beads,
  hex,
  store,
  onSaved,
}: {
  beads: BeadColor[];
  hex: Record<string, string>;
  store: string; // la página de su tienda
  onSaved: () => void;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [corners, setCorners] = useState(START);
  const [mids, setMids] = useState(FLAT); // para hojas curvas; null = borde recto
  const [cols, setCols] = useState(16);
  const [rows, setRows] = useState(22);
  const [upright, setUpright] = useState(true);
  const [repeats, setRepeats] = useState(false);
  const [snapped, setSnapped] = useState(false);
  const [read, setRead] = useState<Pattern | null>(null);
  const [swaps, setSwaps] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const dragging = useRef<number | null>(null);

  const maxCols = upright ? MAX_WIDTH : MAX_LENGTH;
  const maxRows = upright ? MAX_LENGTH : MAX_WIDTH;

  // Reasignar un color cambia solo la paleta; compact() une los repetidos.
  const pattern = useMemo(
    () => (read ? compact({ ...read, palette: read.palette.map((c) => swaps[c] ?? c) }) : null),
    [read, swaps],
  );

  async function open(file: File | undefined) {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
      setPhoto(cv);
      setCorners(START);
      setMids(FLAT);
      setSnapped(false);
      setRead(null);
      setNote(null);
    } catch {
      setNote({ text: "No pude abrir esa imagen. Prueba con una foto JPG o PNG.", bad: true });
    }
  }

  function rotate() {
    if (!photo) return;
    const cv = document.createElement("canvas");
    cv.width = photo.height;
    cv.height = photo.width;
    const x = cv.getContext("2d")!;
    x.translate(cv.width, 0);
    x.rotate(Math.PI / 2);
    x.drawImage(photo, 0, 0);
    setPhoto(cv);
    setCorners(START);
    setMids(FLAT);
    setSnapped(false);
    setRead(null);
  }

  const grid = useMemo(() => {
    const at = mesh(corners, mids);
    if (!snapped || !photo) return at;
    const { data, width, height } = photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height);
    return snap({ data, width, height }, at, cols, rows);
  }, [photo, corners, mids, snapped, cols, rows]);

  useEffect(() => {
    const cv = view.current;
    if (!cv || !photo) return;
    cv.width = photo.width;
    cv.height = photo.height;
    const x = cv.getContext("2d")!;
    x.drawImage(photo, 0, 0);
    const unit = Math.max(photo.width, photo.height) / 800;
    const line = (u1: number, v1: number, u2: number, v2: number, strong: boolean) => {
      x.beginPath();
      const steps = u1 === u2 ? rows : cols;
      for (let k = 0; k <= steps; k++) {
        const p = grid(u1 + ((u2 - u1) * k) / steps, v1 + ((v2 - v1) * k) / steps);
        x.lineTo(p.x * cv.width, p.y * cv.height);
      }
      x.strokeStyle = strong ? "#ff2d7a" : "rgba(255,45,122,.55)";
      x.lineWidth = unit * (strong ? 1.8 : 0.8);
      x.stroke();
    };
    for (let c = 0; c <= cols; c++) line(c / cols, 0, c / cols, 1, c % 5 === 0 || c === cols);
    for (let r = 0; r <= rows; r++) line(0, r / rows, 1, r / rows, r % 5 === 0 || r === rows);
  }, [photo, grid, cols, rows]);

  // 0 a 3 son esquinas; 4 a 7, la mitad de cada borde.
  const flat = projector(corners);
  const handles = [...corners, ...mids.map((m, i) => m ?? flat(EDGE_UV[i][0], EDGE_UV[i][1]))];
  const moveCorner = (i: number, p: Point) => {
    const to = { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) };
    if (i < 4) setCorners((all) => all.map((c, j) => (j === i ? to : c)));
    else setMids((all) => all.map((m, j) => (j === i - 4 ? to : m)));
    setSnapped(false);
    setRead(null);
  };

  function readPhoto() {
    if (!photo) return;
    const { data, width, height } = photo.getContext("2d")!.getImageData(0, 0, photo.width, photo.height);
    const cells = readCells({ data, width, height }, grid, cols, rows);
    const figure = cellsToPattern(cells, cols, rows, { upright, repeats: repeats || !upright }, beads);
    // Una figura sola se completa con blanco hasta dar la vuelta a la muñeca.
    setRead(figure.repeats ? figure : padLength(figure, 58, "blanco"));
    setSwaps({});
    setNote(null);
  }

  const count = (set: (n: number) => void, max: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = Number(e.target.value);
    if (Number.isInteger(n) && n >= 1 && n <= max) {
      set(n);
      setRead(null);
    }
  };

  const picker = (
    <label className={t.file}>
      {photo ? "Cambiar foto" : "Elegir foto del cuaderno"}
      <input
        type="file"
        accept="image/*"
        onChange={(e) => {
          void open(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );

  if (!photo) {
    return (
      <div className={t.empty}>
        <h2>Del cuaderno a las cuentas</h2>
        <p>
          Toma la foto de frente, con buena luz y sin sombra encima. Marcas las esquinas del dibujo, dices cuántos
          cuadros tiene y te muestro la manilla ya hecha.
        </p>
        {picker}
        {note && <p className={s.error} role="alert">{note.text}</p>}
      </div>
    );
  }

  return (
    <div className={t.desk}>
      <div>
        <h2>1. Encaja la cuadrícula</h2>
        <p className={s.sub}>Lleva los puntos rosados a las esquinas del dibujo. Si la hoja está curva, dobla los bordes con los amarillos.</p>
        <div className={t.photo}>
          <canvas ref={view} role="img" aria-label="Foto del cuaderno con la cuadrícula encima" />
          {handles.map((c, i) => (
            <button
              key={i}
              type="button"
              className={i < 4 ? t.corner : `${t.corner} ${t.mid}`}
              style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
              aria-label={i < 4 ? `Esquina ${CORNER[i]}. Muévela con las flechas.` : `Mitad del borde ${EDGE[i - 4]}. Muévela con las flechas.`}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.focus();
                dragging.current = i;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (dragging.current !== i) return;
                const r = view.current!.getBoundingClientRect();
                moveCorner(i, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
              }}
              onPointerUp={() => (dragging.current = null)}
              onPointerCancel={() => (dragging.current = null)}
              onKeyDown={(e) => {
                const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                if (!d) return;
                e.preventDefault();
                moveCorner(i, { x: c.x + d[0] * 0.003, y: c.y + d[1] * 0.003 });
              }}
            />
          ))}
        </div>
        <div className={`${s.bar} ${t.tools}`}>
          <button type="button" aria-pressed={snapped} onClick={() => { setSnapped(true); setRead(null); }}>
            Ajustar a los renglones
          </button>
          <button type="button" onClick={rotate}>Girar foto</button>
          {picker}
        </div>
      </div>

      <div>
        <h2>2. Cuenta los cuadros</h2>
        <div className={`${s.two} ${t.sizes}`}>
          <label>
            De ancho
            <input type="number" min={1} max={maxCols} key={`c${upright}`} defaultValue={cols} onChange={count(setCols, maxCols)} />
          </label>
          <label>
            De largo
            <input type="number" min={1} max={maxRows} key={`r${upright}`} defaultValue={rows} onChange={count(setRows, maxRows)} />
          </label>
        </div>
        <p className={s.note}>
          Hasta {maxCols} de ancho y {maxRows} de largo. Sabes que está bien cuando las líneas rosadas caen sobre las de
          tu cuaderno.
        </p>
        <label className={t.check}>
          <input type="checkbox" checked={upright} onChange={(e) => {
              // Al acostarla cambian los topes: ancho y largo se intercambian.
              setUpright(e.target.checked);
              setCols((n) => Math.min(n, e.target.checked ? MAX_WIDTH : MAX_LENGTH));
              setRows((n) => Math.min(n, e.target.checked ? MAX_LENGTH : MAX_WIDTH));
              setRead(null);
            }} />
          La figura va de pie, a lo largo de la manilla
        </label>
        {upright && (
        <label className={t.check}>
          <input type="checkbox" checked={repeats} onChange={(e) => { setRepeats(e.target.checked); setRead(null); }} />
          El dibujo se repite alrededor de la muñeca
        </label>
        )}
        <p className={s.note}>
          Leo cuadros rellenos o marcados con un punto de color. Un círculo de lápiz es una cuenta blanca. Si
          la figura es corta, completo el resto de la manilla con blanco.
        </p>
        <button type="button" className={s.go} onClick={readPhoto}>Ver la manilla</button>

        {pattern && read && (
          <div className={t.result}>
            <h2>3. Así quedaría</h2>
            <Bracelet3D pattern={pattern} hex={hex} wristCm={16} className={t.stage} barClassName={`${s.bar} ${t.tools}`} />
            <h3>Colores que leí</h3>
            <p className={s.note}>
              Si alguno no es, cámbialo por la cuenta correcta. En fotos con sombra puede haber cuadros sueltos mal leídos:
              se arreglan en «Corregir cuentas a mano».
            </p>
            <ul className={t.swaps}>
              {read.palette.map((code) => (
                <li key={code}>
                  <i style={{ background: hex[swaps[code] ?? code] }} />
                  <select
                    aria-label={`Cuenta para el color ${beads.find((b) => b.code === code)?.name}`}
                    value={swaps[code] ?? code}
                    onChange={(e) => setSwaps({ ...swaps, [code]: e.target.value })}
                  >
                    {beads.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                  </select>
                </li>
              ))}
            </ul>
            <form
              className={s.save}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const r = await saveDesign({ name, pattern });
                  setNote(
                    r.ok
                      ? { text: `${name} quedó en tu catálogo, sin publicar. Ya puedes elegirla en «Tejer una manilla».` }
                      : { text: r.error, bad: true },
                  );
                  if (r.ok) {
                    setName("");
                    onSaved();
                  }
                } catch {
                  setNote({ text: "No se pudo guardar. Inténtalo de nuevo.", bad: true });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Nombre de la manilla
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
              </label>
              <div className={s.bar}>
                <button className={s.go} disabled={busy}>Guardar en el taller</button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem("manillas_borrador", JSON.stringify({ pattern, wristCm: 16, designId: null }));
                      location.href = `${store}#disena`;
                    } catch {
                      setNote({ text: "Guárdala primero en el taller.", bad: true });
                    }
                  }}
                >
                  Corregir cuentas a mano
                </button>
              </div>
            </form>
          </div>
        )}
        {note && <p className={note.bad ? s.error : s.note} role="status">{note.text}</p>}
      </div>
    </div>
  );
}
