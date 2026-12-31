import type { Pattern } from "./pattern";

// Cuentas elegidas en el telar para ir contándolas. Cada una es su posición en
// `cells`: un motivo que se repite cuenta una sola vez, y un par de aretes, uno.

export type PickMode = "una" | "cuadro" | "fila" | "color";

/** Lo que se elige al tocar una cuenta: ella sola, su renglón como se ve en pantalla, o todas las de su color. */
export function cellsFor(p: Pattern, cell: number, mode: PickMode): number[] {
  if (mode === "una" || mode === "cuadro") return [cell];
  if (mode === "color") return p.cells.flatMap((v, i) => (p.palette[v] === p.palette[p.cells[cell]] ? [i] : []));
  // Un motivo se ve acostado y una figura, de pie.
  if (p.repeats) {
    const start = cell - (cell % p.length);
    return Array.from({ length: p.length }, (_, i) => start + i);
  }
  return Array.from({ length: p.rows }, (_, r) => r * p.length + (cell % p.length));
}

/** Las cuentas del cuadro que va de una esquina a la otra, incluidas las dos. En el aro (`ring`) va por el lado corto, aunque cruce el cierre. */
export function cellsInBox(p: Pattern, a: number, b: number, ring = false): number[] {
  const [r1, r2] = [Math.floor(a / p.length), Math.floor(b / p.length)].sort((x, y) => x - y);
  const [c1, c2] = [a % p.length, b % p.length].sort((x, y) => x - y);
  const out: number[] = [];
  const around = ring && c2 - c1 > p.length / 2;
  const from = around ? c2 : c1;
  const to = around ? c1 + p.length : c2;
  for (let r = r1; r <= r2; r++) for (let c = from; c <= to; c++) out.push(r * p.length + (c % p.length));
  return out;
}

/** Devuelve el mismo conjunto si no cambia nada. */
export function withPicks(picked: ReadonlySet<number>, cells: number[], add: boolean): ReadonlySet<number> {
  if (cells.every((c) => picked.has(c) === add)) return picked;
  const next = new Set(picked);
  for (const c of cells) {
    if (add) next.add(c);
    else next.delete(c);
  }
  return next;
}

/** Cuántas hay de cada color, de mayor a menor. */
export function pickCounts(p: Pattern, picked: ReadonlySet<number>): [string, number][] {
  const out = new Map<string, number>();
  for (const c of picked) {
    const code = p.palette[p.cells[c]];
    out.set(code, (out.get(code) ?? 0) + 1);
  }
  return [...out].sort((a, b) => b[1] - a[1]);
}

export function paintPicks(p: Pattern, picked: ReadonlySet<number>, code: string): Pattern {
  const palette = p.palette.includes(code) ? p.palette : [...p.palette, code];
  const at = palette.indexOf(code);
  return { ...p, palette, cells: p.cells.map((v, i) => (picked.has(i) ? at : v)) };
}

export type Point = { x: number; y: number };

/** Puntos del camino entre dos toques: al arrastrar rápido, el navegador avisa cada varias cuentas y se saltaría las del medio. */
export function pathBetween(a: Point, b: Point, step = 3): Point[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * (i + 1)) / n, y: a.y + ((b.y - a.y) * (i + 1)) / n }));
}
