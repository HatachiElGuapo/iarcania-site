// Lógica pura de las manillas de chaquira: sin DB ni React, la comparten la
// tienda pública (/manillas), el taller (/dashboard/manillas) y los tests.

export type Pattern = {
  rows: number; //     cuentas a lo ancho de la manilla
  length: number; //   cuentas del motivo alrededor de la muñeca
  repeats: boolean; // true = el motivo se repite; false = figura completa
  palette: string[]; // códigos de color (bracelet_beads.code)
  cells: number[]; //  índice en palette, cells[r * length + c]
  earring?: boolean; // cuelga en vez de rodear la muñeca; se vende y se cuenta por par
  single?: boolean; //  un arete que quedó sin pareja: se vende por unidad
};

export type BeadColor = { code: string; name: string; hex: string };

export const MOTIF_LENGTH = 20;
export const FIGURE = { rows: 20, length: 58 };
export const ROW_OPTIONS = [5, 7, 9, 11];
export const WRIST_SIZES = [14, 15, 16, 17, 18, 19, 20];
export const MAX_QUANTITY = 50;
const BEAD_MM = 2.7;
export const MAX_ROWS = 24;
export const MAX_LENGTH = 90;
const MAX_COLORS = 40;

/** Una pieza ya hecha que se sube solo con su foto: no tiene tejido que dibujar ni contar. */
export const photoOnlyPattern = (earring: boolean, single = false): Pattern => ({
  rows: 0,
  length: 0,
  repeats: false,
  palette: [],
  cells: [],
  ...(earring ? { earring: true } : {}),
  ...(earring && single ? { single: true } : {}),
});

/** Cómo se cuenta lo que se vende: «par», «aretes», «manilla»… */
export function unitLabel(p: Pick<Pattern, "earring" | "single">, quantity: number): string {
  const [one, many] = !p.earring ? ["manilla", "manillas"] : p.single ? ["arete", "aretes"] : ["par", "pares"];
  return quantity === 1 ? one : many;
}
export const isPhotoOnly = (p: Pattern) => p.cells.length === 0;

/** Cuentas alrededor de la muñeca. Una figura completa no cambia con la talla. */
export function beadsAround(p: Pick<Pattern, "length" | "repeats">, wristCm: number): number {
  return p.repeats ? Math.round((wristCm * 10) / BEAD_MM) : p.length;
}

export function totalBeads(p: Pattern, wristCm: number): number {
  return beadsAround(p, wristCm) * p.rows * (p.earring ? 2 : 1);
}

/** Cuentas necesarias por código de color para una manilla o un par de aretes. */
export function countBeads(p: Pattern, wristCm: number): Record<string, number> {
  const out: Record<string, number> = {};
  const around = beadsAround(p, wristCm);
  for (let c = 0; c < around; c++) {
    for (let r = 0; r < p.rows; r++) {
      const code = p.palette[p.cells[r * p.length + (c % p.length)]];
      out[code] = (out[code] ?? 0) + (p.earring ? 2 : 1);
    }
  }
  return out;
}

/** Dónde empieza y termina el dibujo a lo largo del tejido, sin el fondo de las puntas. */
export function drawingSpan(p: Pattern): { from: number; to: number } {
  const plain = (c: number) => Array.from({ length: p.rows }, (_, r) => p.cells[r * p.length + c]).every((x) => x === p.cells[0]);
  let from = 0;
  let to = p.length - 1;
  while (from < to && plain(from)) from++;
  while (to > from && plain(to)) to--;
  return { from, to };
}

/** Corre el dibujo; lo que sale por un borde entra por el otro, así que no se pierde nada. */
export function shiftPattern(p: Pattern, byRow: number, byCol: number): Pattern {
  const wrap = (v: number, n: number) => ((v % n) + n) % n;
  return {
    ...p,
    cells: p.cells.map((_, i) => {
      const r = wrap(Math.floor(i / p.length) - byRow, p.rows);
      return p.cells[r * p.length + wrap((i % p.length) - byCol, p.length)];
    }),
  };
}

/** Voltea el dibujo como en un espejo, de izquierda a derecha según se ve en el telar. */
export function flipPattern(p: Pattern): Pattern {
  return {
    ...p,
    cells: p.cells.map((_, i) => {
      const r = Math.floor(i / p.length);
      const c = i % p.length;
      return p.repeats ? p.cells[r * p.length + (p.length - 1 - c)] : p.cells[(p.rows - 1 - r) * p.length + c];
    }),
  };
}

/** Cambia el tamaño de una figura: agrega o quita por las orillas y rellena con el color de la esquina. */
export function resizeFigure(p: Pattern, rows: number, length: number): Pattern {
  const top = Math.trunc((p.rows - rows) / 2);
  const left = Math.trunc((p.length - length) / 2);
  return {
    ...p,
    rows,
    length,
    cells: Array.from({ length: rows * length }, (_, i) => {
      const r = Math.floor(i / length) + top;
      const c = (i % length) + left;
      return r >= 0 && r < p.rows && c >= 0 && c < p.length ? p.cells[r * p.length + c] : p.cells[0];
    }),
  };
}

/** Pinta la zona de un mismo color que toca `cell`, como el balde de un programa de dibujo. */
export function fillArea(p: Pattern, cell: number, code: string): Pattern {
  const target = p.palette[p.cells[cell]];
  if (target === code) return p;
  const palette = p.palette.includes(code) ? p.palette : [...p.palette, code];
  const cells = [...p.cells];
  const paint = palette.indexOf(code);
  const queue = [cell];
  while (queue.length) {
    const at = queue.pop()!;
    if (palette[cells[at]] !== target) continue;
    cells[at] = paint;
    const r = Math.floor(at / p.length);
    const c = at % p.length;
    if (r > 0) queue.push(at - p.length);
    if (r < p.rows - 1) queue.push(at + p.length);
    if (c > 0) queue.push(at - 1);
    else if (p.repeats) queue.push(at + p.length - 1);
    if (c < p.length - 1) queue.push(at + 1);
    else if (p.repeats) queue.push(at - p.length + 1);
  }
  return { ...p, palette, cells };
}

/** Cambia un color por otro en todo el tejido. */
export function swapColor(p: Pattern, from: string, to: string): Pattern {
  return compact({ ...p, palette: p.palette.map((code) => (code === from ? to : code)) });
}

export type PriceRule = { basePrice: number | null; beadPrice: number | null };

/** Precio de un diseño propio; null = "por confirmar" (la tienda no lo inventa). */
export function customPrice(p: Pattern, wristCm: number, rule: PriceRule): number | null {
  if (rule.basePrice == null || rule.beadPrice == null) return null;
  return Math.round(rule.basePrice + totalBeads(p, wristCm) * rule.beadPrice);
}

/**
 * Valida un patrón que llega del navegador (la tienda es pública: nada de lo
 * que manda es de fiar). Devuelve una copia limpia, o null si no es válido.
 */
export function parsePattern(input: unknown, allowedCodes: ReadonlySet<string>): Pattern | null {
  if (typeof input !== "object" || input === null) return null;
  const { rows, length, repeats, palette, cells, earring } = input as Record<string, unknown>;
  const isInt = (v: unknown, min: number, max: number): v is number =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
  if (!isInt(rows, 1, MAX_ROWS) || !isInt(length, 1, MAX_LENGTH)) return null;
  if (typeof repeats !== "boolean") return null;
  if (!Array.isArray(palette) || palette.length < 1 || palette.length > MAX_COLORS) return null;
  if (!palette.every((c) => typeof c === "string" && allowedCodes.has(c))) return null;
  if (!Array.isArray(cells) || cells.length !== rows * length) return null;
  if (!cells.every((c) => isInt(c, 0, palette.length - 1))) return null;
  return compact({
    rows,
    length,
    repeats,
    palette: palette as string[],
    cells: cells as number[],
    ...(earring === true && !repeats ? { earring: true } : {}),
  });
}

/** Deja en la paleta solo los colores que el tejido usa de verdad. */
export function compact(p: Pattern): Pattern {
  const used = [...new Set(p.cells.map((c) => p.palette[c]))];
  const index = new Map(used.map((code, i) => [code, i]));
  return { ...p, palette: used, cells: p.cells.map((c) => index.get(p.palette[c])!) };
}

/**
 * ¿`p` es el diseño `from` con otros colores? Entonces conserva nombre y precio.
 * Una figura admite cambiar cuentas sueltas (lleva el mismo trabajo); en un
 * motivo, cada color tiene que haberse reemplazado entero por otro.
 */
export function isRecolor(from: Pattern, p: Pattern): boolean {
  if (!!from.earring !== !!p.earring) return false;
  if (from.repeats !== p.repeats || from.rows !== p.rows || from.length !== p.length) return false;
  if (!from.repeats) return true;
  const swap = new Map<string, string>();
  return p.cells.every((c, i) => {
    const before = from.palette[from.cells[i]];
    const after = p.palette[c];
    if (!swap.has(before)) swap.set(before, after);
    return swap.get(before) === after;
  });
}

export function recolorName(name: string, from: Pattern, p: Pattern): string {
  const same = p.cells.every((c, i) => p.palette[c] === from.palette[from.cells[i]]);
  return same ? name : `${name} con otros colores`;
}

export const ORDER_FLOW = [
  "cotizado",
  "confirmado",
  "en_produccion",
  "listo",
  "entregado",
] as const;
export type OrderStatus = (typeof ORDER_FLOW)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  cotizado: "Cotizado",
  confirmado: "Confirmado",
  en_produccion: "En producción",
  listo: "Listo",
  entregado: "Entregado",
};

/** Lo que lee el cliente en la página de su pedido. */
export const CLIENT_STATUS: Record<OrderStatus, { title: string; text: string }> = {
  cotizado: { title: "Recibido", text: "Ya tenemos tu pedido. Falta confirmarlo contigo por WhatsApp." },
  confirmado: { title: "Confirmado", text: "Tu pedido está confirmado. Pronto empezamos a tejerlo." },
  en_produccion: { title: "En producción", text: "Lo estamos tejiendo a mano, cuenta por cuenta." },
  listo: { title: "Listo para entregar", text: "Ya está terminado. Acordemos la entrega por WhatsApp." },
  entregado: { title: "Entregado", text: "Gracias por tu compra. ¡Que lo disfrutes!" },
};

/** Texto del botón que lleva un pedido al estado siguiente. */
export const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  cotizado: "Confirmar",
  confirmado: "Empezar a tejer",
  en_produccion: "Marcar listo",
  listo: "Entregar",
};

export function nextStatus(s: OrderStatus): OrderStatus | null {
  return ORDER_FLOW[ORDER_FLOW.indexOf(s) + 1] ?? null;
}

export const cop = (n: number) => "$" + Math.round(n).toLocaleString("es-CO");
export const priceLabel = (n: number | null) => (n == null ? "Precio por confirmar" : cop(n));

/** Una manilla con figura cuesta entre 100 y 200 mil según el dibujo; hasta que tenga su precio se muestra ese rango.
 * Un motivo geométrico es corto y se repite; un dibujo acostado da la vuelta entera. */
export const designPriceLabel = (price: number | null, p: Pattern) =>
  price == null && !p.earring && !isPhotoOnly(p) && (!p.repeats || p.length >= 50) ? `De ${cop(100_000)} a ${cop(200_000)}` : priceLabel(price);

/** Celular a formato wa.me: solo dígitos, con 57 si es un celular colombiano. */
export function whatsappNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (/^3\d{9}$/.test(digits)) return "57" + digits;
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

/** "100.000", "$ 45,5" o "100000" → número; vacío → null; ilegible → undefined. */
export function parseMoney(raw: string): number | null | undefined {
  const text = raw.replace(/[$\s]/g, "");
  if (!text) return null;
  const n = Number(text.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? n : undefined;
}
