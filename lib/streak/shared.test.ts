// node --import tsx --test lib/streak/shared.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateStreak, excludeTodayInProgress, type DayState } from "./shared";

function days(spec: string): DayState[] {
  // "d"=done, "m"=missed, "s"=skipped, "n"=none — un char por día.
  const map: Record<string, DayState> = { d: "done", m: "missed", s: "skipped", n: "none" };
  return spec.split("").map((c) => map[c]);
}

test("1 fallo aislado no rompe la racha (❄️ gratis) y no suma", () => {
  const r = simulateStreak(days("ddm"));
  assert.equal(r.streak, 2);
  assert.equal(r.best, 2);
});

test("2 fallos seguidos sin protector rompen la racha", () => {
  const r = simulateStreak(days("ddmm"));
  assert.equal(r.streak, 0);
});

test("2 fallos seguidos CON protector disponible: se gasta y la racha sigue", () => {
  // ddd = racha 3 y gana 1 protector (goodRun llega a 3).
  const r = simulateStreak(days("dddmm"));
  assert.equal(r.streak, 3);
  assert.equal(r.protectors, 0); // se ganó 1 en el día 3 y se gastó en el 2do fallo
});

test("3 fallos seguidos con 1 protector: el 3ro rompe la racha", () => {
  const r = simulateStreak(days("dddmmm"));
  assert.equal(r.streak, 0);
});

test("3 fallos seguidos con 2 protectores: sobrevive a los tres", () => {
  // dddddd = 6 días buenos → 2 protectores (uno cada 3).
  const r = simulateStreak(days("dddddd" + "mmm"));
  assert.equal(r.streak, 6);
  assert.equal(r.protectors, 0);
});

test("fallo-saltado-fallo cuenta como 2 fallos seguidos (el salteado es invisible)", () => {
  const r = simulateStreak(days("ddd" + "msm"));
  // ddd = racha 3, gana 1 protector. m (gratis) - s (neutral) - m (2do
  // consecutivo real → gasta el protector ganado, la racha sigue en 3).
  assert.equal(r.streak, 3);
  assert.equal(r.protectors, 0);
});

test("fallo-hecho-fallo: ambos fallos son gratis (el 'hecho' recarga el ❄️)", () => {
  const r = simulateStreak(days("d" + "m" + "d" + "m"));
  // d=1; m gratis (freeze consumido); d=2 (recarga freeze); m gratis de
  // nuevo (no gasta protector porque se recargó). Racha final = 2.
  assert.equal(r.streak, 2);
  assert.equal(r.protectors, 0);
});

test("todo saltado: la racha no se mueve, nunca rompe", () => {
  const r = simulateStreak(days("sssss"));
  assert.equal(r.streak, 0);
  assert.equal(r.best, 0);
  assert.equal(r.protectors, 0);
});

test("hoy pendiente (último día 'missed' sin resolver) no cuenta como fallo", () => {
  const raw = days("ddm"); // el 3ro sería "hoy", todavía sin marcar
  const adjusted = excludeTodayInProgress(raw, true);
  const r = simulateStreak(adjusted);
  assert.equal(r.streak, 2);
  assert.equal(r.best, 2);
});

test("excludeTodayInProgress no toca nada si el último día no es 'missed'", () => {
  const raw = days("dds");
  const adjusted = excludeTodayInProgress(raw, true);
  assert.deepEqual(adjusted, raw);
});

test("excludeTodayInProgress no aplica si uptoDate no es hoy de verdad", () => {
  const raw = days("ddm");
  const adjusted = excludeTodayInProgress(raw, false);
  const r = simulateStreak(adjusted);
  // Sin la excepción de "hoy en curso", el 3er día es un fallo real (el
  // primero, gratis) — igual no rompe, pero la racha no sigue sumando.
  assert.equal(r.streak, 2);
  assert.deepEqual(adjusted, raw);
});

test("protectores: +1 cada 3 días buenos consecutivos, tope 2", () => {
  const r = simulateStreak(days("d".repeat(9)));
  assert.equal(r.protectors, 2);
  assert.equal(r.streak, 9);
  assert.equal(r.best, 9);
});

test("un fallo (aunque sea el ❄️ gratis) reinicia el conteo de días buenos: hecho-hecho-❄️-hecho no gana protector", () => {
  const r = simulateStreak(days("dd" + "m" + "d"));
  assert.equal(r.protectors, 0);
  assert.equal(r.streak, 3);
});

test("un día saltado NO reinicia ni suma el conteo de días buenos", () => {
  // d-d-s-d = 3 días "buenos" (done) seguidos si el salteado es invisible
  // → debería ganar protector igual que "ddd".
  const r = simulateStreak(days("d" + "d" + "s" + "d"));
  assert.equal(r.protectors, 1);
  assert.equal(r.streak, 3);
});
