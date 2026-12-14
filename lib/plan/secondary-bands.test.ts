// node --import tsx --test lib/plan/secondary-bands.test.ts
//
// Bug real de producción: "Filosofías de vida" (secundario colgado de
// "Diario de sueños", no de "Secundarios pendientes") no aparecía en
// "Secundarios de ayer" — porque ese acceso dependía de que el bloque
// "Secundarios pendientes" siguiera sin marcar en planPending; en cuanto
// ese bloque se cerraba (a mano o por el bug 2), el acceso a TODOS los
// secundarios de ayer desaparecía con él.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldShowOrphanYesterdaySecondarios } from "./secondary-bands";

test("bug 3 — sin acceso de respaldo mientras el bloque sigue en planPending", () => {
  assert.equal(
    shouldShowOrphanYesterdaySecondarios({ blockId: "block-1", alreadyInPending: true, total: 5, reviewed: 1 }),
    false,
  );
});

test("bug 3 — con acceso de respaldo si el bloque ya no está pero quedan secundarios sin revisar", () => {
  assert.equal(
    shouldShowOrphanYesterdaySecondarios({ blockId: "block-1", alreadyInPending: false, total: 5, reviewed: 4 }),
    true,
  );
});

test("bug 3 — sin acceso de respaldo si ya se revisaron todos", () => {
  assert.equal(
    shouldShowOrphanYesterdaySecondarios({ blockId: "block-1", alreadyInPending: false, total: 5, reviewed: 5 }),
    false,
  );
});

test("bug 3 — sin acceso de respaldo si no hay bloque de secundarios ese día", () => {
  assert.equal(
    shouldShowOrphanYesterdaySecondarios({ blockId: null, alreadyInPending: false, total: 0, reviewed: 0 }),
    false,
  );
});
