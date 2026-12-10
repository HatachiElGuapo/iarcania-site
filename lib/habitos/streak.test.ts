// node --import tsx --test lib/habitos/streak.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDailyStreak, computeWeeklyStreak } from "./streak";

// 2026-11-23 es lunes.
const MONDAY = "2026-11-23";
const START = "2026-11-16"; // lunes, dos semanas antes de MONDAY+1

function doneMap(dates: string[]): Map<string, "done" | "missed" | "skipped"> {
  return new Map(dates.map((d) => [d, "done" as const]));
}

test("semana en curso sin llegar a la meta: no rompe la racha de semanas pasadas", () => {
  const logs = [
    // semana pasada (16–22 nov): 2 marcas, cumple meta 2.
    "2026-11-16",
    "2026-11-18",
    // semana actual: 1 sola marca, todavía no llega a 2.
    "2026-11-24",
  ];
  const { countThisWeek, streakWeeks } = computeWeeklyStreak(logs, 2, MONDAY);
  assert.equal(countThisWeek, 1);
  assert.equal(streakWeeks, 1);
});

test("semana en curso ya cumplida: cuenta y sigue la racha hacia atrás", () => {
  const logs = ["2026-11-16", "2026-11-18", "2026-11-23", "2026-11-25"];
  const { countThisWeek, streakWeeks } = computeWeeklyStreak(logs, 2, MONDAY);
  assert.equal(countThisWeek, 2);
  assert.equal(streakWeeks, 2);
});

test("una semana sin cumplir la meta corta la racha ahí", () => {
  const logs = [
    "2026-11-02", // semana de hace 3 (incompleta, 1 sola marca)
    "2026-11-09",
    "2026-11-11", // semana de hace 2: cumple
    "2026-11-16",
    "2026-11-18", // semana pasada: cumple
  ];
  const { streakWeeks } = computeWeeklyStreak(logs, 2, MONDAY);
  assert.equal(streakWeeks, 2);
});

test("diasSemana: los días que no aplican se saltan sin romper la racha", () => {
  // lun/mié/vie marcados tres veces seguidas, hoy (lunes) todavía sin
  // marcar — no debe romper, y los martes/jueves/fin de semana sin log no
  // cuentan como días perdidos.
  const statusByDate = doneMap(["2026-11-16", "2026-11-18", "2026-11-20"]);
  const { streak } = computeDailyStreak(statusByDate, START, MONDAY, [0, 2, 4]);
  assert.equal(streak, 3);
});

test("diasSemana: dos días programados consecutivos sin marcar sí corta la racha", () => {
  // Solo el viernes marcado — lunes y miércoles (ambos programados) quedan
  // sin fila: el primero es el ❄️ gratis, el segundo (sin protector
  // ganado todavía) rompe. La racha queda solo con el viernes.
  const statusByDate = doneMap(["2026-11-20"]);
  const { streak } = computeDailyStreak(statusByDate, START, MONDAY, [0, 2, 4]);
  assert.equal(streak, 1);
});

test("hoy (programado) sin marcar todavía no cuenta como fallo", () => {
  // Miércoles y viernes marcados, lunes (hoy) sin fila todavía — debe
  // excluirse por seguir en curso, no cortar la racha de los dos previos.
  const statusByDate = doneMap(["2026-11-18", "2026-11-20"]);
  const { streak } = computeDailyStreak(statusByDate, "2026-11-18", MONDAY, [0, 2, 4]);
  assert.equal(streak, 2);
});
