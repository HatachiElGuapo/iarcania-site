import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pattern } from "./pattern";
import { cellsFor, cellsInBox, paintPicks, pathBetween, pickCounts, withPicks } from "./picks";

// 2 de ancho por 3 de largo.
const p = { rows: 2, length: 3, palette: ["a", "b"], cells: [0, 1, 0, 1, 1, 0], repeats: false } as Pattern;

test("se elige una, el renglón que se ve o todo el color", () => {
  assert.deepEqual(cellsFor(p, 4, "una"), [4]);
  assert.deepEqual(cellsFor(p, 4, "fila"), [1, 4]);
  assert.deepEqual(cellsFor({ ...p, repeats: true }, 4, "fila"), [3, 4, 5]);
  assert.deepEqual(cellsFor(p, 4, "color"), [1, 3, 4]);
});

test("el cuadro va de esquina a esquina, en cualquier sentido", () => {
  assert.deepEqual(cellsInBox(p, 1, 5), [1, 2, 4, 5]);
  assert.deepEqual(cellsInBox(p, 5, 1), cellsInBox(p, 2, 4));
  assert.deepEqual(cellsInBox(p, 3, 3), [3]);
  assert.deepEqual(cellsInBox(p, 0, 2, true), [2, 0]);
});

test("pasar dos veces por la misma cuenta no la suma dos veces", () => {
  const one = withPicks(new Set(), [1, 4], true);
  assert.equal(withPicks(one, [4], true), one);
  assert.equal(withPicks(one, [4, 5], true).size, 3);
  assert.deepEqual([...withPicks(one, [1], false)], [4]);
});

test("el conteo separa los colores y pintar solo toca lo elegido", () => {
  const picked = new Set([0, 1, 4]);
  assert.deepEqual(pickCounts(p, picked), [["b", 2], ["a", 1]]);
  const painted = paintPicks(p, picked, "c");
  assert.deepEqual(painted.cells, [2, 2, 0, 1, 2, 0]);
  assert.deepEqual(pickCounts(painted, picked), [["c", 3]]);
});

test("un arrastre rápido pasa por todo el camino", () => {
  const path = pathBetween({ x: 0, y: 0 }, { x: 30, y: 0 });
  assert.equal(path.length, 10);
  assert.deepEqual(path[9], { x: 30, y: 0 });
  assert.deepEqual(pathBetween({ x: 5, y: 5 }, { x: 5, y: 5 }), [{ x: 5, y: 5 }]);
});
