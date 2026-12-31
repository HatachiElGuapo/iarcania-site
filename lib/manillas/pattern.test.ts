import { test } from "node:test";
import assert from "node:assert/strict";
import {
  beadsAround,
  countBeads,
  customPrice,
  designPriceLabel,
  drawingSpan,
  isPhotoOnly,
  isRecolor,
  nextStatus,
  parseMoney,
  parsePattern,
  photoOnlyPattern,
  totalBeads,
  whatsappNumber,
  fillArea,
  flipPattern,
  resizeFigure,
  shiftPattern,
  swapColor,
} from "./pattern";
import { BAN_PATTERN } from "./ban";
import { MOTIF_NAMES, SAMPLE_DESIGNS, STARTER_BEADS, blankFigure, colorways, makeMotif } from "./motifs";

const codes = new Set(STARTER_BEADS.map((b) => b.code));

test("Ban: 20 × 58, ocho colores, y la talla no cambia las cuentas", () => {
  assert.equal(BAN_PATTERN.cells.length, 1160);
  assert.ok(BAN_PATTERN.cells.every((c) => c >= 0 && c < 8));
  assert.equal(totalBeads(BAN_PATTERN, 14), 1160);
  assert.equal(totalBeads(BAN_PATTERN, 20), 1160);
  const n = countBeads(BAN_PATTERN, 16);
  assert.equal(n.lila, 502);
  assert.equal(Object.values(n).reduce((a, b) => a + b, 0), 1160);
});

test("un motivo que se repite sí crece con la talla", () => {
  const p = makeMotif("Rombos", 9);
  assert.equal(beadsAround(p, 16), 59);
  assert.equal(Object.values(countBeads(p, 16)).reduce((a, b) => a + b, 0), 59 * 9);
});

test("todos los motivos y el lienzo vacío pasan la validación", () => {
  for (const name of MOTIF_NAMES) for (const rows of [5, 7, 9, 11]) {
    assert.ok(parsePattern(makeMotif(name, rows), codes), `${name} ${rows}`);
  }
  assert.ok(parsePattern(blankFigure("lila"), codes));
  assert.ok(parsePattern(BAN_PATTERN, codes));
});

test("parsePattern rechaza lo que no cuadra", () => {
  const ok = makeMotif("Cuadros", 5);
  assert.equal(parsePattern(null, codes), null);
  assert.equal(parsePattern({ ...ok, rows: 500 }, codes), null);
  assert.equal(parsePattern({ ...ok, cells: ok.cells.slice(1) }, codes), null);
  assert.equal(parsePattern({ ...ok, cells: ok.cells.map(() => 9) }, codes), null);
  assert.equal(parsePattern({ ...ok, cells: ok.cells.map(() => 0.5) }, codes), null);
  assert.equal(parsePattern({ ...ok, palette: ["verde", "no-existe"] }, codes), null);
});

test("parsePattern limpia los colores que no se usan", () => {
  const ok = makeMotif("Cuadros", 5);
  const p = parsePattern({ ...ok, palette: [...ok.palette, "rojo"] }, codes);
  assert.deepEqual(new Set(p!.palette), new Set(["verde", "negro"]));
});

test("sin tarifa, el diseño propio queda por confirmar", () => {
  const p = makeMotif("Rayas", 5);
  assert.equal(customPrice(p, 16, { basePrice: null, beadPrice: 45 }), null);
  assert.equal(customPrice(p, 16, { basePrice: 10000, beadPrice: 10 }), 10000 + 59 * 5 * 10);
});

test("estados y WhatsApp", () => {
  assert.equal(nextStatus("confirmado"), "en_produccion");
  assert.equal(nextStatus("entregado"), null);
  assert.equal(whatsappNumber("300 555 0101"), "573005550101");
  assert.equal(whatsappNumber("+57 300 555 0101"), "573005550101");
  assert.equal(whatsappNumber("123"), null);
});

test("parseMoney entiende pesos como se escriben acá", () => {
  assert.equal(parseMoney("100.000"), 100000);
  assert.equal(parseMoney("$ 1.250.000"), 1250000);
  assert.equal(parseMoney("45,5"), 45.5);
  assert.equal(parseMoney("8"), 8);
  assert.equal(parseMoney("  "), null);
  assert.equal(parseMoney("gratis"), undefined);
  assert.equal(parseMoney("-5"), undefined);
});

test("las combinaciones de color conservan el diseño; repintar un motivo no", () => {
  for (const d of SAMPLE_DESIGNS) {
    const ways = colorways(d.pattern, codes);
    assert.equal(ways.length, 3, d.name);
    for (const w of ways) assert.ok(isRecolor(d.pattern, parsePattern(w, codes)!), d.name);
  }
  assert.equal(colorways(BAN_PATTERN, codes).length, 1);
  const p = SAMPLE_DESIGNS[0].pattern;
  assert.equal(isRecolor(p, { ...p, cells: p.cells.map((c, i) => (i === 0 ? 2 : c)) }), false);
});

test("sin precio propio, una manilla con figura muestra el rango; aretes y motivos no", () => {
  const range = "De $100.000 a $200.000";
  assert.equal(designPriceLabel(null, BAN_PATTERN), range);
  assert.equal(designPriceLabel(150_000, BAN_PATTERN), "$150.000");
  assert.equal(designPriceLabel(null, { ...BAN_PATTERN, earring: true }), "Precio por confirmar");
  assert.equal(designPriceLabel(null, { ...BAN_PATTERN, repeats: true }), range);
  assert.equal(designPriceLabel(null, { ...BAN_PATTERN, repeats: true, length: 20 }), "Precio por confirmar");
});

test("drawingSpan salta el fondo de las puntas", () => {
  const p = { rows: 2, length: 5, repeats: false, palette: ["B", "N"], cells: [0, 0, 1, 0, 0, 0, 0, 0, 1, 0] };
  assert.deepEqual(drawingSpan(p), { from: 2, to: 3 });
  assert.deepEqual(drawingSpan({ ...p, cells: p.cells.map(() => 0) }), { from: 4, to: 4 });
});

test("mover, voltear y cambiar de tamaño no pierden el dibujo", () => {
  const p = BAN_PATTERN;
  assert.deepEqual(shiftPattern(shiftPattern(p, 3, -7), -3, 7), p);
  assert.deepEqual(shiftPattern(p, p.rows, p.length), p);
  assert.deepEqual(flipPattern(flipPattern(p)), p);
  assert.deepEqual(resizeFigure(resizeFigure(p, p.rows + 1, p.length + 3), p.rows, p.length), p);
  const small = resizeFigure(p, 5, 12);
  assert.equal(small.cells.length, 60);
  assert.ok(parsePattern(small, new Set(p.palette)));
});

test("llenar pinta solo la zona que se toca", () => {
  // N parte el tejido en dos.
  const p = { rows: 2, length: 5, repeats: false, palette: ["B", "N"], cells: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0] };
  const f = fillArea(p, 0, "R");
  assert.deepEqual(f.cells.map((c) => f.palette[c]).join(""), "RRNBBRRNBB");
  // Un motivo se repite: sus dos puntas se tocan.
  const m = fillArea({ ...p, repeats: true }, 0, "R");
  assert.deepEqual(m.cells.map((c) => m.palette[c]).join(""), "RRNRRRRNRR");
  assert.equal(fillArea(p, 0, "B"), p);
});

test("swapColor junta los dos colores en uno", () => {
  const p = { rows: 1, length: 3, repeats: false, palette: ["B", "N", "R"], cells: [0, 1, 2] };
  assert.deepEqual(swapColor(p, "N", "R"), { ...p, palette: ["B", "R"], cells: [0, 1, 1] });
});

test("una pieza que solo tiene foto no lleva cuentas ni pasa por un diseño propio", () => {
  const p = photoOnlyPattern(false);
  assert.ok(isPhotoOnly(p) && !isPhotoOnly(BAN_PATTERN));
  assert.deepEqual(countBeads(p, 16), {});
  assert.equal(totalBeads(p, 16), 0);
  assert.equal(designPriceLabel(null, p), "Precio por confirmar");
  assert.equal(isRecolor(p, BAN_PATTERN), false);
  assert.equal(parsePattern(p, codes), null);
  assert.equal(photoOnlyPattern(true).earring, true);
});
