import { beadsAround, type Pattern } from "./pattern";

// Lectura del patrón como se teje: cada fila va de borde a borde de la manilla
// y las filas avanzan alrededor de la muñeca.

export type BeadSize = { along: number; across: number }; // mm que miden 10 cuentas seguidas
export const DEFAULT_BEAD: BeadSize = { along: 27, across: 19 };

/** Un dibujo acostado se lee girado, con su borde de arriba a la derecha; si no, saldría en espejo. */
export function cellCode(p: Pattern, row: number, col: number): string {
  const r = p.repeats ? p.rows - 1 - col : col;
  return p.palette[p.cells[r * p.length + (row % p.length)]];
}

/** Cuentas de una fila, agrupadas: [{ code: "lila", n: 3 }, …]. */
export function rowRuns(p: Pattern, row: number): { code: string; n: number }[] {
  const runs: { code: string; n: number }[] = [];
  for (let col = 0; col < p.rows; col++) {
    const code = cellCode(p, row, col);
    const last = runs[runs.length - 1];
    if (last?.code === code) last.n++;
    else runs.push({ code, n: 1 });
  }
  return runs;
}

export type Cell = { row: number; col: number };

/** Mide el rectángulo entre dos cuadros, incluidos los dos. */
export function measure(a: Cell, b: Cell, size: BeadSize) {
  const cols = Math.abs(a.col - b.col) + 1;
  const rows = Math.abs(a.row - b.row) + 1;
  return { cols, rows, beads: cols * rows, widthCm: (cols * size.across) / 100, lengthCm: (rows * size.along) / 100 };
}

export function fullSize(p: Pattern, wristCm: number, size: BeadSize) {
  return measure({ row: 0, col: 0 }, { row: beadsAround(p, wristCm) - 1, col: p.rows - 1 }, size);
}

export const cm = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " cm";

/** Fila del centro de la figura: lo que no es el color de fondo (el del broche) ni filas de un solo color. */
export function focusRow(p: Pattern): number {
  const edge = Array.from({ length: p.rows }, (_, r) => p.cells[r * p.length]);
  const ground = edge.sort((a, b) => edge.filter((c) => c === b).length - edge.filter((c) => c === a).length)[0];
  const plain = Array.from({ length: p.length }, (_, c) => p.cells.every((v, i) => i % p.length !== c || v === p.cells[c]));
  let sum = 0;
  let n = 0;
  p.cells.forEach((c, i) => {
    if (c === ground || plain[i % p.length]) return;
    sum += i % p.length;
    n++;
  });
  return n ? Math.round(sum / n) : 0;
}

/** Centra una figura corta en una manilla completa, con `code` de fondo. */
export function padLength(p: Pattern, length: number, code: string): Pattern {
  if (p.length >= length) return p;
  const palette = p.palette.includes(code) ? p.palette : [...p.palette, code];
  const ground = palette.indexOf(code);
  const start = Math.floor((length - p.length) / 2);
  return {
    ...p,
    length,
    palette,
    cells: Array.from({ length: p.rows * length }, (_, i) => {
      const at = (i % length) - start;
      return at < 0 || at >= p.length ? ground : p.cells[Math.floor(i / length) * p.length + at];
    }),
  };
}
