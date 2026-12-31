import { beadsAround, drawingSpan, type Pattern } from "./pattern";

// Dibujo de las manillas en <canvas> (solo navegador). Cada cuenta es una
// imagen pequeña de vidrio, pre-pintada por color y nivel de luz, que se
// deforma según su lugar en el aro.

const SIZE = 56;
const THREAD = "#17131a";
const FIGURE_ASPECT = 0.72; // en las figuras la cuenta es más larga que ancha

const sprites = new Map<string, HTMLCanvasElement>();

function bead(hex: string, shade: number): HTMLCanvasElement {
  const key = `${hex}_${shade}`;
  const cached = sprites.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const x = c.getContext("2d")!;
  const fill = (style: string | CanvasGradient) => {
    x.fillStyle = style;
    x.fillRect(0, 0, SIZE, SIZE);
  };
  const stops = (g: CanvasGradient, list: [number, string][]) => {
    for (const [at, color] of list) g.addColorStop(at, color);
    fill(g);
  };
  x.fillStyle = hex;
  x.beginPath();
  x.roundRect(1, 1, 54, 54, 15);
  x.fill();
  x.globalCompositeOperation = "source-atop";
  stops(x.createLinearGradient(0, 0, 0, SIZE), [
    [0, "rgba(255,255,255,.3)"],
    [0.42, "rgba(255,255,255,0)"],
    [0.7, "rgba(0,0,0,.1)"],
    [1, "rgba(0,0,0,.42)"],
  ]);
  stops(x.createLinearGradient(0, 0, SIZE, 0), [
    [0, "rgba(0,0,0,.42)"],
    [0.16, "rgba(0,0,0,0)"],
    [0.84, "rgba(0,0,0,0)"],
    [1, "rgba(0,0,0,.42)"],
  ]);
  stops(x.createRadialGradient(22, 15, 1, 22, 15, 17), [
    [0, "rgba(255,255,255,.95)"],
    [0.3, "rgba(255,255,255,.4)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  stops(x.createRadialGradient(32, 46, 1, 32, 46, 15), [
    [0, "rgba(255,255,255,.22)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  if (shade) fill(`rgba(12,8,14,${shade * 0.13})`);
  sprites.set(key, c);
  return c;
}

export type HexByCode = Record<string, string>;
const hexOf = (p: Pattern, cell: number, hex: HexByCode) => hex[p.palette[p.cells[cell]]] ?? "#888888";

// La vista plana de una figura no cambia mientras el aro gira: se pinta una vez.
const flatCache = new WeakMap<Pattern, { key: string; canvas: HTMLCanvasElement }>();

function flat(p: Pattern, hex: HexByCode, height: number, dpr: number) {
  const step = height / p.length;
  const across = step * FIGURE_ASPECT;
  const width = across * p.rows;
  const key = `${height}_${dpr}`;
  const cached = flatCache.get(p);
  if (cached?.key === key) return { canvas: cached.canvas, width };
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  const x = canvas.getContext("2d")!;
  x.scale(dpr, dpr);
  x.fillStyle = THREAD;
  x.fillRect(0, 0, width, height);
  for (let c = 0; c < p.length; c++) {
    for (let r = 0; r < p.rows; r++) {
      const color = hexOf(p, r * p.length + c, hex);
      if (step < 4) {
        // Miniatura: a este tamaño el brillo y el hilo solo hacen rayas.
        x.fillStyle = color;
        x.fillRect(r * across, c * step, across + 0.3, step + 0.3);
      } else {
        x.drawImage(bead(color, 0), r * across, (c + 0.05) * step, across, step * 0.9);
      }
    }
  }
  flatCache.set(p, { key, canvas });
  return { canvas, width };
}

/** Dónde quedó dibujada una cuenta, en px de pantalla. */
export type Spot = { cell: number; x: number; y: number; ax: number; ay: number; h: number };

/** La cuenta que se ve en ese punto: la última dibujada es la que está al frente. */
export function cellAtPoint(spots: Spot[], px: number, py: number): number | null {
  for (let i = spots.length - 1; i >= 0; i--) {
    const { cell, x, y, ax, ay, h } = spots[i];
    const u = (px - x) / ax;
    const v = (py - y - ay * u) / h;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return cell;
  }
  return null;
}

/** Marco doble, blanco y negro, para que se note sobre cualquier color. */
function outline(x: CanvasRenderingContext2D, left: number, top: number, w: number, h: number) {
  const t = Math.max(w, h) * 0.1;
  for (const [color, k] of [["#fff", 0.5], ["#111", 1.5]] as const) {
    x.strokeStyle = color;
    x.lineWidth = t;
    x.strokeRect(left + t * k, top + t * k, w - 2 * t * k, h - 2 * t * k);
  }
}

const SHADOW = 44;
const shadowCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** El tejido estirado con su sombra ya pintada: calcularla en cada cuadro traba el celular. */
function shadowed(flatCanvas: HTMLCanvasElement, dpr: number) {
  const cached = shadowCache.get(flatCanvas);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = flatCanvas.width + 2 * SHADOW * dpr;
  canvas.height = flatCanvas.height + 2 * SHADOW * dpr;
  const x = canvas.getContext("2d")!;
  x.shadowColor = "#000a";
  x.shadowBlur = 18 * dpr;
  x.shadowOffsetY = 8 * dpr;
  x.drawImage(flatCanvas, SHADOW * dpr, SHADOW * dpr);
  shadowCache.set(flatCanvas, canvas);
  return canvas;
}

// El tejido del aro en una sola imagen, como se ve de afuera: cada columna se
// pinta de un golpe, en vez de cuenta por cuenta. Es lo que deja girar la
// manilla sin trabas en un celular.
const SHEET_PIXELS = 1_600_000;
const sheetCache = new WeakMap<Pattern, { k: number; hex: HexByCode; canvas: HTMLCanvasElement }>();

function sheet(p: Pattern, hex: HexByCode, size: number, keep: boolean) {
  const most = Math.floor(Math.sqrt(SHEET_PIXELS / (p.rows * p.length)));
  const k = Math.max(6, Math.min(SIZE, most, Math.ceil(size / 8) * 8));
  const cached = sheetCache.get(p);
  if (cached?.k === k && cached.hex === hex) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = p.length * k;
  canvas.height = p.rows * k;
  const x = canvas.getContext("2d")!;
  x.fillStyle = THREAD;
  x.fillRect(0, 0, canvas.width, canvas.height);
  for (let r = 0; r < p.rows; r++) {
    // Una figura de pie va acostada en el aro, con la cabeza a la izquierda: su
    // borde derecho queda arriba. Al revés se vería en espejo.
    const y = (p.repeats ? r : p.rows - 1 - r) * k;
    for (let c = 0; c < p.length; c++) x.drawImage(bead(hexOf(p, r * p.length + c, hex), 0), c * k, y, k, k);
  }
  const made = { k, hex, canvas };
  if (keep) sheetCache.set(p, made);
  return made;
}

const HOOK = 5.4; // alto del gancho, en cuentas

/**
 * Gancho plateado que cierra: un alambre en forma de gota y, del otro lado, la
 * palanca más gruesa que lo tranca. Va prendido del centro del tejido.
 */
function drawHook(x: CanvasRenderingContext2D, cx: number, top: number, step: number, cos: number) {
  const X = (v: number) => cx + v * step * cos;
  const Y = (v: number) => top - v * step;
  const wire = new Path2D();
  wire.moveTo(X(0), Y(0.5));
  wire.bezierCurveTo(X(0.6), Y(1.6), X(1.9), Y(2.8), X(1.75), Y(3.9));
  wire.bezierCurveTo(X(1.6), Y(5.3), X(0.1), Y(5.5), X(-0.85), Y(4.4));
  const lever = new Path2D();
  lever.moveTo(X(0), Y(0.5));
  lever.bezierCurveTo(X(-1), Y(1.2), X(-2.2), Y(2.7), X(-0.95), Y(5));
  const ring = new Path2D();
  ring.ellipse(cx, Y(0.2), step * 0.34, step * 0.4, 0, 0, 2 * Math.PI);
  x.lineCap = "round";
  for (const [path, width] of [[wire, 0.2], [lever, 0.36], [ring, 0.2]] as const) {
    // Borde oscuro, metal y una línea de brillo.
    for (const [color, part] of [["#5d6166", 1], ["#c9ced3", 0.72], ["#ffffff", 0.24]] as const) {
      x.strokeStyle = color;
      x.lineWidth = Math.max(1.3, step * width) * part;
      x.stroke(path);
    }
  }
}

/**
 * Un arete colgado de su gancho. Gira sobre su propio eje y tiene el grosor de
 * una cuenta: por detrás se ve el mismo tejido, al revés.
 */
function drawEarring(
  x: CanvasRenderingContext2D,
  p: Pattern,
  hex: HexByCode,
  o: { cx: number; top: number; step: number; angle: number; tilt: number; mark: number | null; picked?: ReadonlySet<number>; spots?: Spot[] },
) {
  const across = o.step * FIGURE_ASPECT;
  const cos = Math.cos(o.angle);
  const sin = Math.sin(o.angle);
  const bw = across * (Math.abs(cos) + 0.7 * Math.abs(sin));
  const bh = o.step * (Math.cos(o.tilt) + 0.35 * Math.sin(o.tilt));
  const row = o.step * Math.cos(o.tilt);
  if (!o.spots) drawHook(x, o.cx, o.top, o.step, cos);
  const shade = Math.min(4, Math.round(Math.abs(sin) * 2.2 + (cos < 0 ? 1 : 0)));
  const cols = Array.from({ length: p.rows }, (_, r) => ({ r, d: (r - (p.rows - 1) / 2) * across }));
  cols.sort((a, b) => a.d * sin - b.d * sin); // de atrás hacia adelante
  for (const { r, d } of cols) {
    const left = o.cx + d * cos - bw / 2;
    if (o.spots) {
      for (let c = 0; c < p.length; c++) o.spots.push({ cell: r * p.length + c, x: left, y: o.top + c * row, ax: bw, ay: 0, h: row });
      continue;
    }
    x.fillStyle = THREAD;
    x.fillRect(left, o.top, bw, row * p.length);
    for (let c = 0; c < p.length; c++) {
      const y = o.top + c * row;
      x.drawImage(bead(hexOf(p, r * p.length + c, hex), shade), left, y + bh * 0.04, bw, bh * 0.94);
      if (c === o.mark) {
        x.strokeStyle = "#ffd98a";
        x.lineWidth = Math.max(1, o.step * 0.12);
        x.strokeRect(left + 1, y + 1, bw - 2, bh - 2);
      }
      if (o.picked?.has(r * p.length + c)) outline(x, left, y, bw, bh);
    }
  }
}

/**
 * Muestra de una figura corta: el tejido de cerca, centrado en el dibujo. Las
 * puntas siguen más allá del borde, porque ahí solo hay fondo.
 */
function drawCloseup(x: CanvasRenderingContext2D, p: Pattern, hex: HexByCode, w: number, h: number, dpr: number) {
  const { from, to } = drawingSpan(p);
  const step = Math.min(h / (to - from + 5), (w * 0.8) / (p.rows * FIGURE_ASPECT));
  const { canvas, width } = flat(p, hex, step * p.length, dpr);
  const tall = step * p.length;
  const top = Math.min(0, Math.max(h - tall, h / 2 - ((from + to + 1) / 2) * step));
  x.drawImage(canvas, (w - width) / 2, top, width, tall);
}

const SHORT_FIGURE = 40; // hasta aquí un dibujo se muestra de cerca
const TINY = 140; //        más angosto que esto solo cabe el tejido

export const DEFAULT_TILT = 0.46;

export function drawBracelet(
  cv: HTMLCanvasElement,
  p: Pattern,
  hex: HexByCode,
  {
    angle = 0.35,
    wristCm = 16,
    thumb = false,
    tilt = DEFAULT_TILT, // inclinación de la cámara: 0 = de frente, π/2 = desde arriba
    zoom = 1,
    ringOnly = false, //    sin el tejido estirado al lado
    mark = null as number | null, // fila del tejido que se resalta
    picked = undefined as ReadonlySet<number> | undefined, // cuentas elegidas
    spots = undefined as Spot[] | undefined, // si viene, no dibuja: la llena con el lugar de cada cuenta
  } = {},
) {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return;
  // En miniaturas cada cuenta mide 1-2 px: se dibuja al triple y el navegador
  // reduce, para que no salgan rayas entre cuentas.
  // Con tope: el catálogo pone cientos de muestras juntas en un celular.
  const screen = Math.min(window.devicePixelRatio || 1, 2);
  const dpr = h < 200 ? Math.min(screen * 3, w < TINY ? 6 : 3) : screen;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (!spots && (cv.width !== pw || cv.height !== ph)) {
    cv.width = pw;
    cv.height = ph;
  }
  const x = cv.getContext("2d")!;
  if (!spots) {
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
  }

  if (p.earring) {
    // El par completo, con sus ganchos.
    const wide = p.rows * FIGURE_ASPECT;
    const tall = p.length + HOOK;
    const fit = Math.min((h * 0.92) / tall, (w * 0.86) / (wide * 2.5 + 1));
    const step = fit * (ringOnly ? zoom : 1);
    const top = (h - tall * step) / 2 + HOOK * step;
    for (const side of [-1, 1]) {
      drawEarring(x, p, hex, {
        cx: w / 2 + side * step * (wide * 0.75 + 0.5),
        top,
        step,
        angle: thumb ? 0 : angle,
        tilt: thumb || !ringOnly ? 0 : tilt,
        mark,
        picked,
        spots,
      });
    }
    return;
  }

  const standing = !p.repeats && !ringOnly;
  if (thumb && standing) {
    const { from, to } = drawingSpan(p);
    if (w >= TINY && to - from < SHORT_FIGURE) return drawCloseup(x, p, hex, w, h, dpr);
  }
  // En la muestra, el centro del dibujo mira al frente.
  if (thumb && p.repeats && p.length >= 50) {
    const { from, to } = drawingSpan(p);
    angle = (-Math.PI * (from + to)) / beadsAround(p, wristCm);
  }

  let cx = w / 2;
  let room = w;
  if (standing) {
    // Figura: el tejido completo, estirado, y al lado la manilla puesta.
    const fh = h * (thumb ? (w < TINY ? 0.98 : 0.88) : 0.94);
    const { canvas, width: fw } = flat(p, hex, fh, dpr);
    if (thumb && w < TINY) {
      x.drawImage(canvas, (w - fw) / 2, (h - fh) / 2, fw, fh);
      return;
    }
    const gap = w * 0.05;
    const side = thumb ? w * 0.05 : 0;
    room = Math.min(w - 2 * side - fw - gap, h * 0.95);
    const left = (w - fw - gap - room) / 2;
    x.drawImage(shadowed(canvas, dpr), left - SHADOW, (h - fh) / 2 - SHADOW, fw + 2 * SHADOW, fh + 2 * SHADOW);
    cx = left + fw + gap + room / 2;
  }

  const SIN = Math.sin(tilt);
  const COS = Math.cos(tilt);
  const around = beadsAround(p, wristCm);
  const step = (2 * Math.PI) / around;
  const tall = p.repeats ? 0.98 : FIGURE_ASPECT;
  const band = p.rows * step * tall; // alto de la manilla, en radios
  const R = zoom * Math.min(room * 0.44, w * 0.42, (h * 0.9) / (2 * SIN * 1.08 + band * COS));
  const cy = h / 2;

  if (!spots) {
  x.save();
  x.translate(cx, cy + R * SIN * 0.12 + (band * R * COS) / 2);
  x.scale(1, SIN * 1.02);
  const g = x.createRadialGradient(0, 0, R * 0.72, 0, 0, R * 1.16);
  g.addColorStop(0, "rgba(0,0,0,.1)");
  g.addColorStop(0.62, "rgba(0,0,0,.42)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
  x.restore();
  }

  const columns = Array.from({ length: around }, (_, c) => {
    const t = c * step + angle;
    return { z: Math.cos(t), s: Math.sin(t), c };
  }).sort((a, b) => a.z - b.z); // de atrás hacia adelante

  const woven = spots ? null : sheet(p, hex, R * step * dpr, !thumb);
  const place = (r: number) => (p.repeats ? r : p.rows - 1 - r);
  for (const { z, s, c } of columns) {
    const near = 1 + z * 0.1;
    const X = cx + R * s * near;
    const Y = cy + R * z * SIN * near;
    const ux = R * step * z * near;
    const uy = -R * step * s * SIN * near;
    const bh = R * step * tall * COS * near;
    const left = X - ux * 0.51;
    const top = Y - uy * 0.51 - (p.rows * bh) / 2;
    const col = c % p.length;
    if (!woven) {
      for (let r = 0; r < p.rows; r++) {
        spots!.push({ cell: r * p.length + col, x: left, y: top + place(r) * bh, ax: ux * 1.02, ay: uy * 1.02, h: bh });
      }
      continue;
    }
    const pad = Math.min(SIZE, 70 / Math.max(1, Math.abs(ux) * dpr));
    const shade =
      z < 0
        ? Math.min(5, 2 + Math.round((1 + s) * 1.2))
        : Math.max(0, Math.min(4, Math.round((s + 0.35) ** 2 * 2.1)));
    const high = SIZE * p.rows;
    // Cada cuenta mide SIZE en estas coordenadas, con la columna completa hacia abajo.
    x.setTransform(((dpr * ux) / SIZE) * 1.02, ((dpr * uy) / SIZE) * 1.02, 0, (dpr * bh) / SIZE, dpr * left, dpr * top);
    x.fillStyle = THREAD;
    x.fillRect(-pad, -1, SIZE + 2 * pad, high + 2);
    x.drawImage(woven.canvas, col * woven.k, 0, woven.k, woven.canvas.height, 0, 0, SIZE, high);
    if (shade) {
      x.fillStyle = `rgba(12,8,14,${shade * 0.13})`;
      x.fillRect(0, 0, SIZE, high);
    }
    if (c === mark) {
      x.strokeStyle = "#ffd98a";
      x.lineWidth = 9;
      for (let r = 0; r < p.rows; r++) x.strokeRect(4, r * SIZE + 4, SIZE - 8, SIZE - 8);
    }
    if (picked?.size) {
      for (let r = 0; r < p.rows; r++) {
        if (picked.has(r * p.length + col)) outline(x, 1, place(r) * SIZE + 1, SIZE - 2, SIZE - 2);
      }
    }
  }
}
