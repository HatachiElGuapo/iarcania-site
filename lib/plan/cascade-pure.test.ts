// node --import tsx --test lib/plan/cascade-pure.test.ts
//
// Bugs reales de producción (2026-12-13/14, ver docs):
// 1) ✓ en "Despertar, cama y agua" marcaba done también Dientes mañana/
//    tarde/noche, Seda dental y Flúor (secundarios colgados ahí).
// 2) Marcar el último secundario pendiente ("Leer 5 hojas") cerraba solo
//    el bloque "Secundarios pendientes", sin la confirmación "¿Cerrar el
//    bloque?".
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterCascadeTargets, shouldSkipBlockAutoCheck, shouldIncludeSecundariosInCascade } from "./cascade-pure";

test("bug 1 — filterCascadeTargets con excludeOptional saca los secundarios", () => {
  const children = [
    { id: "dientes", diasSemana: null, isOptional: true },
    { id: "seda-dental", diasSemana: null, isOptional: true },
    { id: "meditar", diasSemana: null, isOptional: false },
  ];
  const result = filterCascadeTargets(children, "2026-12-13", { excludeOptional: true });
  assert.deepEqual(
    result.map((c) => c.id),
    ["meditar"],
  );
});

test("bug 1 — sin excludeOptional (applyHabitToggle, tocar un hábito puntual) no filtra secundarios", () => {
  const children = [
    { id: "dientes", diasSemana: null, isOptional: true },
    { id: "meditar", diasSemana: null, isOptional: false },
  ];
  const result = filterCascadeTargets(children, "2026-12-13");
  assert.deepEqual(
    result.map((c) => c.id).sort(),
    ["dientes", "meditar"],
  );
});

test("bug 1 — sigue respetando dias_semana además de excludeOptional", () => {
  // 2026-12-13 es domingo (índice 6 en weekdayMon0).
  const children = [{ id: "solo-lunes", diasSemana: [0], isOptional: false }];
  const result = filterCascadeTargets(children, "2026-12-13", { excludeOptional: true });
  assert.deepEqual(result, []);
});

test("bug 2 — el auto-check se salta para kind='secundarios'", () => {
  assert.equal(shouldSkipBlockAutoCheck("secundarios", "2026-12-14", "2026-12-14"), true);
});

test("bug 2 — el auto-check se salta para una fecha pasada (ayer)", () => {
  assert.equal(shouldSkipBlockAutoCheck("rutina", "2026-12-13", "2026-12-14"), true);
});

test("bug 2 — el auto-check SÍ corre para un bloque normal de hoy", () => {
  assert.equal(shouldSkipBlockAutoCheck("rutina", "2026-12-14", "2026-12-14"), false);
});

// marca_secundarios (feat/bloque-marca-secundarios): un bloque como
// "Filosofías y alistarme" marca HECHOS también sus secundarios
// (ej. "Filosofías de vida") al completarlo — cascadeBlockHabitsTx usa
// shouldIncludeSecundariosInCascade para decidir el `excludeOptional`
// que le pasa a filterCascadeTargets/collectDescendantIdsTx.

test("marca_secundarios=true incluye los secundarios en la cascada del bloque", () => {
  assert.equal(shouldIncludeSecundariosInCascade(true, "rutina"), true);
});

test("marca_secundarios=false excluye los secundarios (comportamiento de siempre)", () => {
  assert.equal(shouldIncludeSecundariosInCascade(false, "rutina"), false);
});

test("marca_secundarios=true NUNCA aplica a kind='secundarios' (Secundarios pendientes)", () => {
  assert.equal(shouldIncludeSecundariosInCascade(true, "secundarios"), false);
});

test("cascada con marca_secundarios=true (includeSecundarios): filterCascadeTargets no saca a los secundarios", () => {
  const children = [
    { id: "filosofias-de-vida", diasSemana: null, isOptional: true },
    { id: "alistarme", diasSemana: null, isOptional: false },
  ];
  const includeSecundarios = shouldIncludeSecundariosInCascade(true, "rutina");
  const result = filterCascadeTargets(children, "2026-12-14", { excludeOptional: !includeSecundarios });
  assert.deepEqual(
    result.map((c) => c.id).sort(),
    ["alistarme", "filosofias-de-vida"],
  );
});

test("cascada con marca_secundarios=false (comportamiento actual): filterCascadeTargets sigue sacando a los secundarios", () => {
  const children = [
    { id: "filosofias-de-vida", diasSemana: null, isOptional: true },
    { id: "alistarme", diasSemana: null, isOptional: false },
  ];
  const includeSecundarios = shouldIncludeSecundariosInCascade(false, "rutina");
  const result = filterCascadeTargets(children, "2026-12-14", { excludeOptional: !includeSecundarios });
  assert.deepEqual(
    result.map((c) => c.id),
    ["alistarme"],
  );
});
