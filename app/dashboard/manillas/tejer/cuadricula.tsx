"use client";

import { useEffect, useRef, useState } from "react";
import type { Pattern } from "@/lib/manillas/pattern";
import { cellCode, cm, measure, type BeadSize, type Cell } from "@/lib/manillas/weave";
import s from "@/app/manillas/manillas.module.css";
import t from "./tejer.module.css";

const GUTTER = 30; // espacio para los números

// Patrón en papel cuadriculado, numerado. Se mide tocando dos cuadros (sirve
// igual con mouse y con el dedo, sin pelear con el desplazamiento).
export function Cuadricula({
  pattern,
  hex,
  nameOf,
  total,
  size,
  row,
  onRow,
}: {
  pattern: Pattern;
  hex: Record<string, string>;
  nameOf: (code: string) => string;
  total: number;
  size: BeadSize;
  row: number;
  onRow: (row: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(18);
  const [picked, setPicked] = useState<Cell[]>([]);
  const cols = pattern.rows;
  // Los cuadros guardan la proporción real de la cuenta.
  const cw = cell;
  const ch = Math.round(Math.min(2, Math.max(0.6, size.along / size.across)) * cell);
  const width = GUTTER + cols * cw + 1;
  const height = GUTTER + total * ch + 1;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = width * dpr;
    cv.height = height * dpr;
    const x = cv.getContext("2d")!;
    x.scale(dpr, dpr);
    x.clearRect(0, 0, width, height);
    for (let r = 0; r < total; r++) {
      for (let c = 0; c < cols; c++) {
        x.fillStyle = hex[cellCode(pattern, r, c)] ?? "#888888";
        x.fillRect(GUTTER + c * cw, GUTTER + r * ch, cw, ch);
      }
    }
    const line = (i: number) => (i % 10 === 0 ? "rgba(0,0,0,.95)" : i % 5 === 0 ? "rgba(0,0,0,.7)" : "rgba(90,90,90,.45)");
    for (let c = 0; c <= cols; c++) {
      x.fillStyle = line(c);
      x.fillRect(GUTTER + c * cw, GUTTER, c % 5 ? 1 : 1.5, total * ch);
    }
    for (let r = 0; r <= total; r++) {
      x.fillStyle = line(r);
      x.fillRect(GUTTER, GUTTER + r * ch, cols * cw, r % 5 ? 1 : 1.5);
    }
    x.font = "12px system-ui, sans-serif";
    x.textBaseline = "middle";
    for (let c = 1; c <= cols; c++) {
      if (c !== 1 && c % 5) continue;
      x.fillStyle = "#c3beb4";
      x.textAlign = "center";
      x.fillText(String(c), GUTTER + (c - 0.5) * cw, GUTTER / 2);
    }
    for (let r = 1; r <= total; r++) {
      if (r !== 1 && r % 5 && r !== row + 1) continue;
      if (r !== row + 1 && Math.abs(r - row - 1) * ch < 13) continue;
      x.fillStyle = r === row + 1 ? "#ffd98a" : "#c3beb4";
      x.textAlign = "right";
      x.fillText(String(r), GUTTER - 6, GUTTER + (r - 0.5) * ch);
    }
    x.lineWidth = 3;
    x.strokeStyle = "#1d1a14";
    x.strokeRect(GUTTER - 1, GUTTER + row * ch - 1, cols * cw + 2, ch + 2);
    x.lineWidth = 2;
    x.strokeStyle = "#ffd98a";
    x.strokeRect(GUTTER, GUTTER + row * ch, cols * cw, ch);
    if (picked.length) {
      const [a, b = a] = picked;
      const left = GUTTER + Math.min(a.col, b.col) * cw;
      const top = GUTTER + Math.min(a.row, b.row) * ch;
      const w = (Math.abs(a.col - b.col) + 1) * cw;
      const h = (Math.abs(a.row - b.row) + 1) * ch;
      x.fillStyle = "rgba(255,255,255,.28)";
      x.fillRect(left, top, w, h);
      x.lineWidth = 5;
      x.strokeStyle = "#000000";
      x.strokeRect(left, top, w, h);
      x.lineWidth = 2.5;
      x.strokeStyle = "#ffffff";
      x.strokeRect(left, top, w, h);
    }
  }, [pattern, hex, total, cols, cw, ch, width, height, row, picked]);

  // La fila actual siempre a la vista, sin mover la página.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const top = GUTTER + row * ch;
    if (top < el.scrollTop + GUTTER || top + ch > el.scrollTop + el.clientHeight - 20) {
      el.scrollTop = top - el.clientHeight / 2;
    }
  }, [row, ch]);

  const last = picked[picked.length - 1];
  const m = picked.length === 2 ? measure(picked[0], picked[1], size) : null;

  return (
    <div>
      <div className={t.measure} role="status">
        {m ? (
          <>
            <b>{m.cols} × {m.rows} cuadros</b>
            <span>{cm(m.widthCm)} × {cm(m.lengthCm)}, {m.beads.toLocaleString("es-CO")} cuentas</span>
          </>
        ) : last ? (
          <>
            <b>Fila {last.row + 1}, cuadro {last.col + 1}</b>
            <span>{nameOf(cellCode(pattern, last.row, last.col))}. Toca otro cuadro para medir hasta ahí.</span>
          </>
        ) : (
          <>
            <b>Medir</b>
            <span>Toca un cuadro y luego otro: te digo cuántos hay y cuánto miden.</span>
          </>
        )}
      </div>
      <div className={t.paper} ref={box}>
        <canvas
          ref={ref}
          style={{ width, height }}
          role="img"
          aria-label={`Cuadrícula de ${cols} por ${total} cuadros. La guía por filas dice lo mismo en texto.`}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const col = Math.floor((e.clientX - r.left - GUTTER) / cw);
            const at = Math.floor((e.clientY - r.top - GUTTER) / ch);
            if (at < 0 || at >= total || col >= cols) return;
            if (col < 0) return onRow(at); // tocar el número de la fila
            setPicked((p) => (p.length === 1 ? [p[0], { row: at, col }] : [{ row: at, col }]));
          }}
        />
      </div>
      <div className={`${s.bar} ${t.tools}`}>
        <button type="button" aria-label="Cuadros más pequeños" disabled={cell <= 10} onClick={() => setCell(cell - 4)}>−</button>
        <button type="button" aria-label="Cuadros más grandes" disabled={cell >= 38} onClick={() => setCell(cell + 4)}>+</button>
        <button type="button" disabled={!picked.length} onClick={() => setPicked([])}>Borrar medida</button>
        {last && <button type="button" onClick={() => onRow(last.row)}>Tejer desde la fila {last.row + 1}</button>}
      </div>
    </div>
  );
}
