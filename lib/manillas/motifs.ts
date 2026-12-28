import { FIGURE, MOTIF_LENGTH, type BeadColor, type Pattern } from "./pattern";

// Colores con los que nace el inventario al crear la tienda. De
// lila a café salen de la manilla de Ban; los tres últimos, del cuaderno.
export const STARTER_BEADS: BeadColor[] = [
  { code: "blanco", name: "Blanco", hex: "#fbf7ef" },
  { code: "negro", name: "Negro", hex: "#1c1a22" },
  { code: "rojo", name: "Rojo", hex: "#e0222f" },
  { code: "amarillo", name: "Amarillo", hex: "#ffcb1f" },
  { code: "azul", name: "Azul", hex: "#1f4fc4" },
  { code: "turquesa", name: "Turquesa", hex: "#19c9c0" },
  { code: "rosa", name: "Rosa", hex: "#ff6fa5" },
  { code: "verde", name: "Verde", hex: "#1f9a4c" },
  { code: "naranja", name: "Naranja", hex: "#ff7a1f" },
  { code: "morado", name: "Morado", hex: "#7b3fc0" },
  { code: "vino", name: "Vino", hex: "#8d1640" },
  { code: "dorado", name: "Dorado", hex: "#d6a035" },
  { code: "lila", name: "Lila", hex: "#a48bea" },
  { code: "hielo", name: "Hielo", hex: "#d9f0ee" },
  { code: "plata", name: "Plata", hex: "#8f8d8a" },
  { code: "salmon", name: "Salmón", hex: "#ee8580" },
  { code: "granate", name: "Granate", hex: "#94161c" },
  { code: "bronce", name: "Bronce", hex: "#8d6f64" },
  { code: "cafe", name: "Café", hex: "#8a3d20" },
  { code: "piel", name: "Piel", hex: "#f2c79b" },
  { code: "celeste", name: "Celeste", hex: "#4fa8e8" },
  { code: "fucsia", name: "Fucsia", hex: "#d63a9a" },
  { code: "lima", name: "Verde lima", hex: "#8fcf3c" },
  { code: "esmeralda", name: "Esmeralda", hex: "#0f7a5c" },
];

type Cell = (c: number, r: number, rows: number) => number;
const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];

// Motivos de partida del diseñador: cada uno devuelve un índice de su paleta.
const MOTIFS: Record<string, { palette: string[]; cell: Cell }> = {
  Rombos: {
    palette: ["negro", "turquesa", "amarillo"],
    cell: (c, r, n) => {
      const d = Math.abs((c % 10) - 4.5) + Math.abs(r - (n - 1) / 2);
      return d < 1.6 ? 2 : d < 2.6 ? 0 : d < 4.6 ? 1 : 0;
    },
  },
  Flores: {
    palette: ["vino", "rosa", "amarillo", "verde"],
    cell: (c, r, n) => {
      const x = (c % 10) - 4;
      const y = r - (n - 1) / 2;
      const d = Math.hypot(x, y);
      return d < 0.9 ? 2 : d < 2.3 ? 1 : Math.abs(x) === 5 && Math.abs(y) < 2 ? 3 : 0;
    },
  },
  Olas: {
    palette: ["azul", "blanco", "turquesa"],
    cell: (c, r, n) => {
      const v = r - (n - 1) / 2 - Math.sin((c / 10) * Math.PI * 2) * 1.6;
      return v < -1 ? 0 : v < 0.6 ? 1 : 2;
    },
  },
  Chevron: {
    palette: ["rojo", "naranja", "amarillo", "vino"],
    cell: (c, r) => (((c % 10 < 5 ? c % 10 : 9 - (c % 10)) + r) >> 1) % 4,
  },
  Corazones: {
    palette: ["blanco", "rojo"],
    cell: (c, r, n) => (HEART[r - Math.floor((n - 6) / 2)]?.[(c % 10) - 1] === "#" ? 1 : 0),
  },
  Bandera: {
    palette: ["amarillo", "azul", "rojo"],
    cell: (_c, r, n) => (r < n / 2 ? 0 : r < n * 0.75 ? 1 : 2),
  },
  Cuadros: { palette: ["verde", "negro"], cell: (c, r) => ((c >> 1) + (r >> 1)) % 2 },
  Rayas: {
    palette: ["rosa", "amarillo", "turquesa", "naranja", "morado"],
    cell: (c) => Math.floor((c % 10) / 2),
  },
};

export const MOTIF_NAMES = Object.keys(MOTIFS);

export function makeMotif(name: string, rows: number): Pattern {
  const { palette, cell } = MOTIFS[name];
  return {
    rows,
    length: MOTIF_LENGTH,
    repeats: true,
    palette: [...palette],
    cells: Array.from({ length: rows * MOTIF_LENGTH }, (_, i) =>
      cell(i % MOTIF_LENGTH, Math.floor(i / MOTIF_LENGTH), rows),
    ),
  };
}

// Combinaciones alternas del catálogo, según cuántos colores tenga el motivo.
const COMBOS: Record<number, string[][]> = {
  2: [["negro", "dorado"], ["vino", "blanco"]],
  3: [["vino", "dorado", "blanco"], ["negro", "blanco", "dorado"]],
  4: [["negro", "dorado", "blanco", "vino"], ["azul", "blanco", "amarillo", "turquesa"]],
  5: [["negro", "dorado", "blanco", "dorado", "negro"], ["azul", "turquesa", "blanco", "turquesa", "azul"]],
};

/** El diseño original y sus otras combinaciones de color. Las figuras no llevan. */
export function colorways(p: Pattern, codes: ReadonlySet<string>): Pattern[] {
  const combos = p.repeats ? (COMBOS[p.palette.length] ?? []) : [];
  return [p, ...combos.filter((c) => c.every((x) => codes.has(x))).map((palette) => ({ ...p, palette }))];
}

const sample = (n: number, name: string, theme: string, motif: string, rows: number, price: number) => ({
  id: `muestra-${n}`,
  name,
  theme,
  description: null,
  price,
  photo: null,
  pattern: makeMotif(motif, rows),
});

// Diseños y precios INVENTADOS, para que el catálogo no se vea vacío mientras
// llegan los reales. Solo los ve el dueño con la tienda cerrada; no están en
// la base y al abrir al público desaparecen.
export const SAMPLE_DESIGNS = [
  sample(1, "Cometa turquesa", "Geométrico", "Rombos", 9, 38000),
  sample(2, "Tricolor", "País", "Bandera", 7, 32000),
  sample(3, "Jardín de mayo", "Floral", "Flores", 9, 42000),
  sample(4, "Corriente", "Geométrico", "Olas", 7, 34000),
  sample(5, "Flechas del sol", "Geométrico", "Chevron", 9, 39000),
  sample(6, "Latidos", "Personalizado", "Corazones", 9, 40000),
  sample(7, "Espadachín", "Anime", "Cuadros", 7, 35000),
  sample(8, "Feria", "Personalizado", "Rayas", 5, 28000),
];

/** Lienzo vacío para tejer una figura completa, como la de Ban. */
export function blankFigure(code: string): Pattern {
  return { ...FIGURE, repeats: false, palette: [code], cells: Array(FIGURE.rows * FIGURE.length).fill(0) };
}
