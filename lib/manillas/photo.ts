import type { BeadColor, Pattern } from "./pattern";

// Pasar a cuentas un diseño dibujado en papel cuadriculado. Lógica pura: recibe
// los píxeles y las cuatro esquinas del dibujo, sin tocar el DOM.

export type Point = { x: number; y: number }; // de 0 a 1, relativo a la foto
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
type RGB = [number, number, number];

/**
 * Lleva un punto del cuadrado unidad al cuadrilátero de esquinas (arriba-izq,
 * arriba-der, abajo-der, abajo-izq): corrige la perspectiva de la foto.
 */
export function projector([a, b, c, d]: Point[]): (u: number, v: number) => Point {
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const dx3 = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const dy3 = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const m = [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y];
  return (u, v) => {
    const w = g * u + h * v + 1;
    return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w };
  };
}

function toLab([r, g, b]: RGB): RGB {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const hexToRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;

/**
 * Rejilla que además se curva con la hoja: `mids` son los puntos medios de
 * arriba, derecha, abajo e izquierda; null = borde recto.
 */
export function mesh(corners: Point[], mids: (Point | null)[]): (u: number, v: number) => Point {
  const at = projector(corners);
  const edge = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]].map(([u, v], i) => {
    const m = mids[i];
    const p = at(u, v);
    return m ? { x: m.x - p.x, y: m.y - p.y } : { x: 0, y: 0 };
  });
  return (u, v) => {
    const p = at(u, v);
    const bu = 4 * u * (1 - u);
    const bv = 4 * v * (1 - v);
    const w = [bu * (1 - v), bv * u, bu * v, bv * (1 - u)];
    return {
      x: p.x + edge.reduce((s, e, i) => s + e.x * w[i], 0),
      y: p.y + edge.reduce((s, e, i) => s + e.y * w[i], 0),
    };
  };
}

const lum = (c: RGB) => c[0] + c[1] + c[2];
const mean = (list: RGB[]): RGB =>
  [0, 1, 2].map((k) => list.reduce((s, c) => s + c[k], 0) / Math.max(1, list.length)) as RGB;
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export type Ink = { lab: RGB; filled: boolean } | null; // null = cuadro vacío

/**
 * Acomoda la rejilla a los renglones reales del cuaderno: cada cruce busca
 * cerca las líneas más oscuras y se mueve junto con sus vecinos, así una hoja
 * ondulada no corre los cuadros.
 */
export function snap(px: Pixels, at: (u: number, v: number) => Point, cols: number, rows: number) {
  const W = px.width;
  const H = px.height;
  const lumAt = (x: number, y: number) => {
    const o = (Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))) * 4;
    return px.data[o] + px.data[o + 1] + px.data[o + 2];
  };
  const w = cols + 1;
  const base = Array.from({ length: w * (rows + 1) }, (_, i) => {
    const p = at((i % w) / cols, Math.floor(i / w) / rows);
    return { x: p.x * W, y: p.y * H };
  });
  // Lados del cuadro en cada cruce, para movernos en unidades de cuadro.
  const axes = base.map((_, i) => {
    const c = i % w;
    const r = Math.floor(i / w);
    const l = base[r * w + Math.max(0, c - 1)];
    const q = base[r * w + Math.min(cols, c + 1)];
    const u = base[Math.max(0, r - 1) * w + c];
    const d = base[Math.min(rows, r + 1) * w + c];
    const kx = c === 0 || c === cols ? 1 : 2;
    const ky = r === 0 || r === rows ? 1 : 2;
    return [(q.x - l.x) / kx, (q.y - l.y) / kx, (d.x - u.x) / ky, (d.y - u.y) / ky];
  });
  const STEPS = 15;
  const REACH = 0.42;
  const shift = (s: number) => -REACH + (2 * REACH * s) / (STEPS - 1);
  // Qué tan oscura es la línea que pasa por el cruce si se corre `s` pasos.
  const profile = (i: number, vertical: boolean) => {
    const [ax, ay, bx, by] = axes[i];
    const out = Array.from({ length: STEPS }, (_, s) => {
      // Mediana del tramo: una raya es oscura en todo el largo; una fila de
      // puntos, solo a ratos.
      const line = Array.from({ length: 33 }, (_, k) => {
        const along = ((k - 16) / 16) * 1.1;
        const u = vertical ? shift(s) : along;
        const v = vertical ? along : shift(s);
        const x = base[i].x + ax * u + bx * v;
        const y = base[i].y + ay * u + by * v;
        // Contra el papel a los lados, para que una sombra no cuente.
        const [sx, sy] = vertical ? [ax * 0.16, ay * 0.16] : [bx * 0.16, by * 0.16];
        const d = lumAt(x, y) - (lumAt(x + sx, y + sy) + lumAt(x - sx, y - sy)) / 2;
        return Math.max(-90, Math.min(20, d));
      }).sort((p, q) => p - q);
      return (line[12] + line[16] + line[20]) / 3;
    });
    const mid = out.reduce((a, b) => a + b, 0) / STEPS;
    const dev = Math.sqrt(out.reduce((a, b) => a + (b - mid) ** 2, 0) / STEPS) || 1;
    return out.map((v) => (mid - v) / dev);
  };
  const solve = (vertical: boolean) => {
    const own = base.map((_, i) => profile(i, vertical));
    let cost = own;
    // Los vecinos votan: una línea no salta de un cuadro al siguiente.
    for (let pass = 0; pass < 6; pass++) {
      cost = own.map((mine, i) => {
        const c = i % w;
        const r = Math.floor(i / w);
        const sum = mine.map(() => 0);
        let n = 0;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (c + dc < 0 || c + dc > cols || r + dr < 0 || r + dr > rows) continue;
          const other = cost[(r + dr) * w + c + dc];
          n++;
          for (let s = 0; s < STEPS; s++) sum[s] += Math.max(other[s], (other[s - 1] ?? -9) - 0.3, (other[s + 1] ?? -9) - 0.3);
        }
        return mine.map((v, s) => 0.35 * v + (0.65 * sum[s]) / Math.max(1, n));
      });
    }
    // Una hoja se dobla con suavidad: mediana y luego promedio entre vecinos.
    let move = cost.map((list) => shift(list.indexOf(Math.max(...list))));
    for (let pass = 0; pass < 5; pass++) {
      move = move.map((_, i) => {
        const c = i % w;
        const r = Math.floor(i / w);
        const near: number[] = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (c + dc >= 0 && c + dc <= cols && r + dr >= 0 && r + dr <= rows) near.push(move[(r + dr) * w + c + dc]);
          }
        }
        near.sort((p, q) => p - q);
        return pass < 3 ? near[Math.floor(near.length / 2)] : near.reduce((p, q) => p + q, 0) / near.length;
      });
    }
    return move;
  };
  const du = solve(true);
  const dv = solve(false);
  const nodes = base.map((p, i) => {
    const [ax, ay, bx, by] = axes[i];
    return { x: (p.x + ax * du[i] + bx * dv[i]) / W, y: (p.y + ay * du[i] + by * dv[i]) / H };
  });
  return (u: number, v: number): Point => {
    const c = Math.min(cols - 1, Math.floor(u * cols));
    const r = Math.min(rows - 1, Math.floor(v * rows));
    const fu = u * cols - c;
    const fv = v * rows - r;
    const [a, b, d, e] = [r * w + c, r * w + c + 1, (r + 1) * w + c, (r + 1) * w + c + 1].map((k) => nodes[k]);
    const mix = (k: "x" | "y") => (a[k] * (1 - fu) + b[k] * fu) * (1 - fv) + (d[k] * (1 - fu) + e[k] * fu) * fv;
    return { x: mix("x"), y: mix("y") };
  };
}

const N = 21; // muestras por lado en cada cuadro

/**
 * Tinta de cada cuadro. Sirve igual para cuadros rellenos y para cuadros
 * marcados con un punto. Compara contra el papel de alrededor, así una sombra
 * no cuenta como color. Un círculo de lápiz (hueco por dentro) es un cuadro
 * vacío, y los bordes de color que rodean la figura no cuentan.
 */
export function readCells(px: Pixels, at: (u: number, v: number) => Point, cols: number, rows: number): Ink[] {
  const raw = Array.from({ length: cols * rows }, (_, i) =>
    Array.from({ length: N * N }, (_, j): RGB => {
      const du = 0.16 + (0.68 * (j % N)) / (N - 1);
      const dv = 0.16 + (0.68 * Math.floor(j / N)) / (N - 1);
      const p = at(((i % cols) + du) / cols, (Math.floor(i / cols) + dv) / rows);
      const x = Math.max(0, Math.min(px.width - 1, Math.round(p.x * (px.width - 1))));
      const y = Math.max(0, Math.min(px.height - 1, Math.round(p.y * (px.height - 1))));
      const o = (y * px.width + x) * 4;
      return [px.data[o], px.data[o + 1], px.data[o + 2]];
    }),
  );
  const bright = raw.map((list) => {
    const s = [...list].sort((a, b) => lum(b) - lum(a));
    return mean(s.slice(Math.floor(s.length * 0.1), Math.ceil(s.length * 0.4)));
  });
  // Papel de toda la foto: referencia cuando un cuadro no tiene papel cerca.
  const page = mean([...bright].sort((a, b) => lum(b) - lum(a)).slice(0, Math.max(1, Math.ceil(bright.length * 0.01))));
  const isPaper = (c: RGB) => {
    const k = c.map((v, i) => v / Math.max(1, page[i]));
    return Math.min(...k) > 0.62 && Math.max(...k) / Math.min(...k) < 1.08;
  };
  // Hoja rellena por completo: casi no hay papel, así que no se busca cerca.
  const open = bright.filter(isPaper).length > bright.length * 0.2;
  const white = toLab([245, 245, 245]);
  const chromaOf = (q: RGB) => Math.hypot(q[1], q[2]);
  const read = raw.map((list, i): { ink: Ink; ring: boolean; tint: RGB } => {
    // Papel local: los cuadros vecinos más claros y menos teñidos.
    const near: RGB[] = [];
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const r = Math.floor(i / cols) + dr;
        const c = (i % cols) + dc;
        if (r >= 0 && r < rows && c >= 0 && c < cols && isPaper(bright[r * cols + c])) near.push(bright[r * cols + c]);
      }
    }
    near.sort((a, b) => b[2] * 2 + lum(b) - a[2] * 2 - lum(a));
    const paper = open && near.length ? mean(near.slice(0, Math.ceil(near.length * 0.3))) : page;
    const lab = list.map((q) => toLab(q.map((v, k) => Math.min(255, (v * 245) / Math.max(40, paper[k]))) as RGB));
    const tint = mean(lab);
    // Peso por cercanía al centro: los bordes de la figura quedan lejos.
    const pos = lab.map((q, j) => {
      const x = (j % N) / (N - 1) - 0.5;
      const y = Math.floor(j / N) / (N - 1) - 0.5;
      return { q, x, y, w: Math.max(0, 1 - 3 * Math.max(0, Math.hypot(x, y) - 0.2)) };
    });
    const top = (score: (q: RGB) => number, share: number) =>
      [...pos].sort((a, b) => score(b.q) * b.w - score(a.q) * a.w).slice(0, Math.ceil(pos.length * share));

    if (!open || pos.filter((p) => dist(p.q, white) > 14).length > pos.length * 0.8) {
      return { ink: { lab: tint, filled: true }, ring: false, tint };
    }
    const colour = mean(top(chromaOf, 0.07).map((p) => p.q));
    const dark = top((q) => white[0] - q[0], 0.07);
    const deep = mean(dark.map((p) => p.q));
    const drop = white[0] - deep[0];
    // ¿Punto o círculo? El trazo del círculo queda regado alrededor de su centro.
    const cx = dark.reduce((s, p) => s + p.x, 0) / dark.length;
    const cy = dark.reduce((s, p) => s + p.y, 0) / dark.length;
    const spread = dark.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / dark.length;
    const ring = drop > 9 && spread > 0.15;
    const pink = colour[1] > 8 && colour[1] > 2 * Math.abs(colour[2]);
    if ((chromaOf(colour) >= COLOUR || pink) && !(drop > 32 && chromaOf(deep) < 11)) {
      return { ink: { lab: colour, filled: false }, ring: false, tint };
    }
    if (drop > 24 && !ring) return { ink: { lab: deep, filled: false }, ring: false, tint };
    return { ink: null, ring, tint };
  });
  // Si los vacíos van con círculo, un cuadro sin marca y apenas amarillento es
  // un color muy pálido (piel), no fondo.
  const rings = read.filter((r) => r.ring).length > read.length * 0.08;
  return read.map(({ ink, ring, tint }) =>
    ink || ring || !(tint[2] > (rings ? 2 : 6) && tint[2] > Math.abs(tint[1])) ? ink : { lab: [84, 11, 27], filled: true },
  );
}

const COLOUR = 12; // croma desde el que una mancha tiene color

/**
 * Convierte la tinta leída en un patrón con las cuentas más parecidas. `upright`
 * = la figura va de pie a lo largo de la manilla (como Ban); si no, el dibujo
 * va acostado alrededor de la muñeca, como una fila de caritas.
 */
export function cellsToPattern(
  cells: Ink[],
  cols: number,
  rows: number,
  { upright, repeats }: { upright: boolean; repeats: boolean },
  beads: BeadColor[],
): Pattern {
  const labs = beads.map((b) => toLab(hexToRgb(b.hex)));
  const white = labs.reduce((best, l, i) => (l[0] > labs[best][0] ? i : best), 0);
  const nearest = cells.map((ink) => {
    if (!ink) return white;
    if (ink.filled) {
      // Cuadro relleno: el color ya es el de la cuenta, basta el más parecido.
      return labs.reduce((m, l, i) => (dist(l, ink.lab) < dist(labs[m], ink.lab) ? i : m), 0);
    }
    const boost = 2.2; // un punto de lápiz sale más pálido que la cuenta
    const L = Math.max(8, 100 - (100 - ink.lab[0]) * 2);
    const a = ink.lab[1] * boost;
    const b = ink.lab[2] * boost;
    const chroma = Math.hypot(a, b);
    const grey = Math.hypot(ink.lab[1], ink.lab[2]) < 12 && labs.some((l, i) => i !== white && Math.hypot(l[1], l[2]) < 9);
    let best = 0;
    let min = Infinity;
    labs.forEach((l, i) => {
      if (i === white) return; // si tiene tinta, no es fondo
      // Gris o negro de lápiz: solo cuentas sin color.
      if (grey !== Math.hypot(l[1], l[2]) < 9) return;
      const c = Math.hypot(l[1], l[2]);
      const hue = Math.abs(Math.atan2(b, a) - Math.atan2(l[2], l[1]));
      // El lápiz sale más pálido que la cuenta: manda el tono, luego la luz.
      const dh = Math.sqrt(chroma * c) * Math.min(hue, 2 * Math.PI - hue);
      const d = 2.2 * dh * dh + 0.35 * (c - chroma) ** 2 + 0.45 * (l[0] - L) ** 2;
      if (d < min) {
        min = d;
        best = i;
      }
    });
    return best;
  });
  const used = [...new Set(nearest)];
  return {
    rows: upright ? cols : rows,
    length: upright ? rows : cols,
    repeats,
    palette: used.map((i) => beads[i].code),
    cells: Array.from({ length: cols * rows }, (_, i) =>
      used.indexOf(upright ? nearest[(i % rows) * cols + Math.floor(i / rows)] : nearest[i]),
    ),
  };
}
