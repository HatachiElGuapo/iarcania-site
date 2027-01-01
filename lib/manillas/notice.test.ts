import assert from "node:assert/strict";
import { test } from "node:test";
import { orderNotice } from "./notice";

const base = {
  number: 7, brand: "Manillas de chaquira", customer: "Laura", phone: "573005550101", design: "Ban",
  quantity: 2, earring: false, wristCm: 16, total: 300_000, notes: "es *para* un regalo", url: "https://x.test",
};

test("el aviso trae lo necesario para responder", () => {
  const t = orderNotice(base);
  for (const part of ["#7", "*Ban*", "2 manillas · muñeca de 16 cm", "*$300.000*", "*Laura*", "es para un regalo", "wa.me/573005550101"])
    assert.ok(t.includes(part), part);
});

test("aretes sin talla, sin precio y sin notas", () => {
  const t = orderNotice({ ...base, earring: true, quantity: 1, total: null, notes: null });
  assert.ok(t.includes("1 par\n"));
  assert.ok(orderNotice({ ...base, earring: true, single: true, quantity: 1 }).includes("1 arete\n"));
  assert.ok(t.includes("*Precio por confirmar*"));
  assert.ok(!t.includes("📝") && !t.includes("muñeca"));
});
