import assert from "node:assert/strict";
import { test } from "node:test";
import { STORE_LOGIN, clientIp, isStoreHost, publicOrigin, storeAccess, trackPath, storePath, storeSlugs } from "./host";

test("isStoreHost reconoce solo la dirección de la tienda", () => {
  for (const h of ["manillas.iarcania.com", "MANILLAS.iarcania.com", "manillas.iarcania.com:443", "manillas.iarcania.com."])
    assert.ok(isStoreHost(h), h);
  for (const h of ["app.iarcania.com", "localhost:3000", "manillas.iarcania.com.otro.com", "", null]) assert.ok(!isStoreHost(h), String(h));
});

test("en la dirección de la tienda el panel no existe, ni para quien vende", () => {
  for (const seller of [true, false]) {
    for (const p of ["/dashboard", "/dashboard/dinero", "/dashboard/manillasx", "/api/plan/hoy-texto", "/api/scripts/ai", "/api/scan-receipt", "/api/authx", "/servicios", "//dashboard"])
      assert.equal(storeAccess(p, seller), "no", p);
    for (const p of ["/manillas", "/manillas/ban.jpg", "/manillas/unirse/abc", STORE_LOGIN, "/api/auth/session"])
      assert.equal(storeAccess(p, seller), "ok", p);
  }
});

test("al taller de la tienda solo entra quien vende", () => {
  assert.equal(storeAccess("/dashboard/manillas", true), "ok");
  assert.equal(storeAccess("/dashboard/manillas/tejer", true), "ok");
  assert.deepEqual(storeAccess("/dashboard/manillas", false), { redirect: STORE_LOGIN });
  assert.deepEqual(storeAccess("/login", false), { redirect: STORE_LOGIN });
  assert.deepEqual(storeAccess("/", false), { redirect: "/manillas" });
});

test("clientIp prefiere la IP que pone Cloudflare", () => {
  const h = new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" });
  assert.equal(clientIp(h), "1.1.1.1");
  h.set("cf-connecting-ip", "3.3.3.3");
  assert.equal(clientIp(h), "3.3.3.3");
});

test("los enlaces para otras personas van siempre a la tienda pública", () => {
  for (const h of ["app.iarcania.com", "manillas.iarcania.com", null]) assert.equal(publicOrigin(h), "https://manillas.iarcania.com");
  assert.equal(publicOrigin("localhost:3000"), "http://localhost:3000");
  assert.equal(publicOrigin("iarcania.com.otro.com"), "http://iarcania.com.otro.com");
  assert.equal(storeAccess(trackPath("abc"), false), "ok");
  assert.equal(storeAccess("/manillas/clave/abc", false), "ok");
});

test("cada tienda tiene su dirección, corta y sin chocar con las que ya existen", () => {
  assert.deepEqual(storeSlugs("Edwin Aguilar", "ab12"), ["edwin", "edwin-aguilar", "edwin-aguilar-ab12"]);
  assert.deepEqual(storeSlugs("José", "ab12"), ["jose", "jose", "jose-ab12"]);
  assert.deepEqual(storeSlugs("Entrar", "ab12"), ["entrar-ab12"]);
  assert.deepEqual(storeSlugs("★", "ab12"), ["tienda-ab12"]);
  assert.equal(storePath({ slug: null }), "/manillas");
  assert.equal(storeAccess(storePath({ slug: "edwin" }), false), "ok");
});
