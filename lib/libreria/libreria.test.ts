import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { BOOKS, bookState, orderMessage } from "./books";
import { authConfig, LIBRARIAN_ROLE, SELLER_ROLE } from "../auth.config";
import { BOOKS_LOGIN, BOOKS_ORDER, bookUrl, booksAccess, isBooksHost } from "./host";
import { bookNotice } from "./notice";
import { bookstoreUserId, isLibrarian } from "./session";

test("en la dirección de la librería solo existe la página", () => {
  assert.ok(isBooksHost("libros.iarcania.com:443"));
  for (const h of ["app.iarcania.com", "manillas.iarcania.com", "libros.iarcania.com.otro.com", null]) assert.ok(!isBooksHost(h));
  assert.deepEqual(booksAccess("GET", "/"), { rewrite: "/libreria" });
  for (const p of ["/libreria", "/libreria/luna.webp", "/icons/favicon-32.png"]) assert.equal(booksAccess("GET", p), "ok", p);
  for (const p of ["/dashboard", "/dashboard/dinero", "/dashboard/libreria/x", "/dashboard/libros", "/libreriax", "/manillas", "/api/authx", "/api/plan/hoy-texto"])
    assert.equal(booksAccess("GET", p), "no", p);
  for (const p of ["/", "/libreria", BOOKS_LOGIN]) assert.equal(booksAccess("POST", p), "no", p);
  for (const m of ["GET", "POST"]) assert.equal(booksAccess(m, "/dashboard/libreria"), "panel");
  assert.equal(booksAccess("POST", BOOKS_ORDER), "ok");
  assert.equal(booksAccess("GET", BOOKS_ORDER), "no");
  assert.equal(booksAccess("POST", BOOKS_ORDER + "/x"), "no");
  assert.deepEqual(booksAccess("GET", "/login"), { redirect: BOOKS_LOGIN });
});

test("la sesión de la librería no trae usuario: el resto del panel la ve como cerrada", () => {
  const make = (role: string) =>
    authConfig.callbacks.session({
      session: { user: { name: "x" }, expires: "2030" },
      token: { id: "u1", role },
    } as never) as never;
  const librarian = make(LIBRARIAN_ROLE);
  // Como la arma auth(): { user: token, ...session }. La clave tiene que venir, y vacía.
  assert.equal(({ user: { id: "u1" }, ...(librarian as object) } as { user?: unknown }).user, undefined);
  assert.ok(isLibrarian(librarian));
  assert.equal(bookstoreUserId(librarian), "u1");
  assert.equal(bookstoreUserId(make("admin")), "u1");
  assert.equal(bookstoreUserId(make(SELLER_ROLE)), null);
  assert.equal(bookstoreUserId(null), null);
  assert.ok(!isLibrarian(make("admin")));
});

test("cada libro tiene id propio, sus fotos y un precio posible", () => {
  assert.equal(new Set(BOOKS.map((b) => b.id)).size, BOOKS.length);
  for (const b of BOOKS) {
    const photos = [!b.noCover && b.id, !b.noCover && `${b.id}-mini`, b.back && `${b.id}-atras`, b.signed && `${b.id}-firma`];
    for (const f of photos) if (f) assert.ok(existsSync(`public/libreria/${f}.webp`), f);
    if (b.price != null) assert.ok(b.price >= 25000, b.id); // mínimo decidido por quien vende
  }
});

test("lo vendido y lo guardado no se puede pedir", () => {
  const luna = BOOKS.find((b) => b.id === "luna")!;
  assert.equal(bookState(luna, []), "venta");
  assert.equal(bookState(luna, ["luna"]), "vendido");
  assert.equal(bookState(BOOKS.find((b) => b.id === "hamlet")!, []), "guardado");
});

test("el pedido no inventa el precio que falta", () => {
  const unpriced = { id: "x", title: "X", author: "Y", price: null };
  const pick = (...ids: string[]) => BOOKS.filter((b) => ids.includes(b.id));
  assert.match(orderMessage(pick("inferno", "praxis")), /Total: \$80\.000$/);
  assert.match(orderMessage([...pick("inferno"), unpriced]), /Total: \$50\.000 más lo que está por confirmar$/);
  assert.match(orderMessage([unpriced]), /Total: por confirmar$/);
});

test("el aviso trae los libros, el total y a quién escribirle", () => {
  const books = [...BOOKS.filter((b) => b.id === "inferno"), { id: "x", title: "X", author: "Y", price: null }];
  const t = bookNotice({ number: 3, customer: "La*ura", phone: "573005550101", books, notes: null, url: "https://x.test" });
  for (const part of ["#3", "$50.000", "más lo que está por confirmar", "*Laura*", "wa.me/573005550101"]) assert.ok(t.includes(part), part);
  assert.ok(!t.includes("📝"));
});

test("cada libro tiene su enlace y la imagen de su vista previa", () => {
  assert.equal(bookUrl("app.iarcania.com", "luna"), "https://libros.iarcania.com/?libro=luna");
  assert.equal(bookUrl("localhost:3000", "luna"), "http://localhost:3000/libreria?libro=luna");
  for (const b of BOOKS.filter((x) => !x.noCover)) {
    assert.ok(existsSync(`public/libreria/${b.id}-enlace.jpg`), b.id);
    assert.equal(booksAccess("GET", `/libreria/${b.id}-enlace.jpg`), "ok");
  }
});
