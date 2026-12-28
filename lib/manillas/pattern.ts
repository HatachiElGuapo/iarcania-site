// Lógica pura de las manillas de chaquira: sin DB ni React, la comparten la
// tienda pública (/manillas), el taller (/dashboard/manillas) y los tests.

export type Pattern = {
  rows: number; //     cuentas a lo ancho de la manilla
  length: number; //   cuentas del motivo alrededor de la muñeca
  repeats: boolean; // true = el motivo se repite; false = figura completa
  palette: string[]; // códigos de color (bracelet_beads.code)
  cells: number[]; //  índice en palette, cells[r * length + c]
  earring?: boolean; // cuelga en vez de rodear la muñeca; se vende y se cuenta por par
};

export type BeadColor = { code: string; name: string; hex: string };

export const MOTIF_LENGTH = 20;
export const FIGURE = { rows: 20, length: 58 };
export const ROW_OPTIONS = [5, 7, 9, 11];
export const WRIST_SIZES = [14, 15, 16, 17, 18, 19, 20];
export const MAX_QUANTITY = 50;
const BEAD_MM = 2.7;
const MAX_ROWS = 24;
const MAX_LENGTH = 90;
const MAX_COLORS = 40;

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
  price == null && !p.earring && (!p.repeats || p.length >= 50) ? `De ${cop(100_000)} a ${cop(200_000)}` : priceLabel(price);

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
