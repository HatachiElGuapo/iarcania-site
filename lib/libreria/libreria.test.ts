import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { BOOKS, bookState, orderMessage } from "./books";
import { booksAccess, isBooksHost } from "./host";

test("en la dirección de la librería solo existe la página", () => {
  assert.ok(isBooksHost("libros.iarcania.com:443"));
  for (const h of ["app.iarcania.com", "manillas.iarcania.com", "libros.iarcania.com.otro.com", null]) assert.ok(!isBooksHost(h));
  assert.deepEqual(booksAccess("GET", "/"), { rewrite: "/libreria" });
  for (const p of ["/libreria", "/libreria/luna.webp", "/icons/favicon-32.png"]) assert.equal(booksAccess("GET", p), "ok", p);
  for (const p of ["/dashboard", "/dashboard/libreria", "/libreriax", "/login", "/manillas", "/api/auth/session", "/api/plan/hoy-texto"])
    assert.equal(booksAccess("GET", p), "no", p);
  assert.equal(booksAccess("POST", "/libreria"), "no");
});

test("cada libro tiene id propio, sus fotos y un precio posible", () => {
  assert.equal(new Set(BOOKS.map((b) => b.id)).size, BOOKS.length);
  for (const b of BOOKS) {
    const photos = [!b.noCover && b.id, !b.noCover && `${b.id}-mini`, b.back && `${b.id}-atras`, b.signed && `${b.id}-firma`];
    for (const f of photos) if (f) assert.ok(existsSync(`public/libreria/${f}.webp`), f);
    if (b.price != null) assert.ok(b.price >= 25000, b.id); // mínimo decidido por quien vende
    if (b.keep) assert.equal(b.price, null, b.id);
  }
});

test("lo vendido y lo guardado no se puede pedir", () => {
  const luna = BOOKS.find((b) => b.id === "luna")!;
  assert.equal(bookState(luna, []), "venta");
  assert.equal(bookState(luna, ["luna"]), "vendido");
  assert.equal(bookState(BOOKS.find((b) => b.id === "hamlet")!, []), "guardado");
});

test("el pedido no inventa el precio que falta", () => {
  const pick = (...ids: string[]) => BOOKS.filter((b) => ids.includes(b.id));
  assert.match(orderMessage(pick("inferno", "praxis")), /Total: \$80\.000$/);
  assert.match(orderMessage(pick("inferno", "berserk")), /Total: \$50\.000 más lo que está por confirmar$/);
  assert.match(orderMessage(pick("berserk")), /Total: por confirmar$/);
});
