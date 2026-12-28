import { test } from "node:test";
import assert from "node:assert/strict";
import { BAN_PATTERN } from "./ban";
import { STARTER_BEADS } from "./motifs";
import { countBeads, isRecolor, parsePattern, totalBeads } from "./pattern";
import { NOTEBOOK_DESIGNS, SKETCHES } from "./sketches";
import { cellCode, focusRow, fullSize, measure, rowRuns } from "./weave";
import { cellsToPattern, projector, readCells, type Point } from "./photo";

const hex = Object.fromEntries(STARTER_BEADS.map((b) => [b.code, b.hex]));

test("rowRuns agrupa las cuentas y suma el ancho", () => {
  assert.deepEqual(rowRuns(BAN_PATTERN, 0), [{ code: "lila", n: 20 }]);
  assert.deepEqual(rowRuns(BAN_PATTERN, 2), [{ code: "lila", n: 7 }, { code: "negro", n: 1 }, { code: "lila", n: 12 }]);
  for (let r = 0; r < 58; r++) assert.equal(rowRuns(BAN_PATTERN, r).reduce((s, x) => s + x.n, 0), 20);
});

test("las letras acostadas se tejen giradas, no en espejo", () => {
  const { pattern } = NOTEBOOK_DESIGNS.find((d) => d.name === "Zelda")!;
  const at = Math.floor((59 - SKETCHES.zelda.trim().split("\n")[0].length) / 2);
  const top = SKETCHES.zelda.trim().split("\n")[1];
  // Girando el tejido, el borde derecho es la fila de arriba del dibujo.
  const read = Array.from({ length: top.length }, (_, i) => cellCode(pattern, at + i, pattern.rows - 2));
  assert.deepEqual(read.map((c) => ({ naranja: "O", rojo: "R", negro: "K" })[c]).join(""), top);
});

test("measure cuenta los dos cuadros de los extremos", () => {
  const m = measure({ row: 9, col: 4 }, { row: 0, col: 0 }, { along: 27, across: 20 });
  assert.deepEqual([m.cols, m.rows, m.beads, m.widthCm, m.lengthCm], [5, 10, 50, 1, 2.7]);
  assert.equal(fullSize(BAN_PATTERN, 16, { along: 27, across: 19 }).beads, 1160);
});

test("projector lleva las esquinas a las esquinas", () => {
  const q: Point[] = [{ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.1 }, { x: 0.8, y: 0.95 }, { x: 0.15, y: 0.8 }];
  const at = projector(q);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => {
    const p = at(u, v);
    assert.ok(Math.abs(p.x - q[i].x) < 1e-9 && Math.abs(p.y - q[i].y) < 1e-9);
  });
});

test("lee a Ban desde una foto torcida, con cuadrícula y luz amarilla", () => {
  const W = 700;
  const H = 1500;
  const data = new Uint8ClampedArray(W * H * 4).fill(90);
  const q: Point[] = [{ x: 0.12, y: 0.06 }, { x: 0.9, y: 0.1 }, { x: 0.86, y: 0.95 }, { x: 0.07, y: 0.92 }];
  const at = projector(q);
  // "papel": Ban con un borde blanco para que haya referencia de blanco
  const code = (row: number, col: number) => (row === 0 ? "blanco" : cellCode(BAN_PATTERN, row, col));
  for (let i = 0; i < 1600; i++) {
    for (let j = 0; j < 3200; j++) {
      const u = (i + 0.5) / 1600;
      const v = (j + 0.5) / 3200;
      const p = at(u, v);
      const o = (Math.round(p.y * (H - 1)) * W + Math.round(p.x * (W - 1))) * 4;
      const line = (u * 20) % 1 < 0.1 || (v * 58) % 1 < 0.1;
      const c = hex[code(Math.floor(v * 58), Math.floor(u * 20))];
      [1, 3, 5].forEach((s, k) => {
        data[o + k] = line ? 60 : parseInt(c.slice(s, s + 2), 16) * [0.85, 0.8, 0.68][k];
      });
    }
  }
  const p = cellsToPattern(readCells({ data, width: W, height: H }, at, 20, 58), 20, 58, { upright: true, repeats: false }, STARTER_BEADS);
  let wrong = 0;
  for (let r = 0; r < 58; r++) for (let c = 0; c < 20; c++) if (cellCode(p, r, c) !== code(r, c)) wrong++;
  assert.ok(wrong < 12, `${wrong} cuadros mal leídos`);
});

test("los aretes se cuentan por par y no pierden su forma al validarse", () => {
  const known = new Set(STARTER_BEADS.map((b) => b.code));
  const tokyo = NOTEBOOK_DESIGNS.find((d) => d.name === "Aretes Tokyo Revengers")!.pattern;
  const p = parsePattern(tokyo, known)!;
  assert.equal(p.earring, true);
  assert.equal(totalBeads(p, 16), 11 * 18 * 2);
  assert.deepEqual(countBeads(p, 20), { negro: 240, blanco: 156 });
  assert.ok(isRecolor(tokyo, p));
  assert.equal(isRecolor(tokyo, { ...p, earring: undefined }), false);
  assert.equal(parsePattern({ ...tokyo, repeats: true }, known)!.earring, undefined);
});

test("los diseños del cuaderno son patrones válidos", () => {
  const known = new Set(STARTER_BEADS.map((b) => b.code));
  // El taller guarda por nombre: dos iguales y uno se perdería.
  assert.equal(new Set(NOTEBOOK_DESIGNS.map((d) => d.name)).size, NOTEBOOK_DESIGNS.length);
  for (const d of NOTEBOOK_DESIGNS) assert.ok(parsePattern(d.pattern, known), d.name);
  for (const [name, art] of Object.entries(SKETCHES)) {
    assert.equal(new Set(art.trim().split("\n").map((l) => l.trim().length)).size, 1, name);
  }
});

test("focusRow mira la figura aunque el fondo cambie de color arriba y abajo", () => {
  // Azul arriba, verde abajo y una figura amarilla entre las filas 24 y 35.
  const cells = Array.from({ length: 11 * 58 }, (_, i) => {
    const c = i % 58;
    return c >= 24 && c <= 35 && Math.floor(i / 58) % 10 ? 2 : c < 30 ? 0 : 1;
  });
  const row = focusRow({ rows: 11, length: 58, repeats: false, palette: ["azul", "verde", "amarillo"], cells });
  assert.ok(row >= 24 && row <= 35, `fila ${row}`);
});
