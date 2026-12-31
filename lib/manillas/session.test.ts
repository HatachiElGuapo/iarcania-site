import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARIAN_ROLE, SELLER_ROLE, STORE_OWNER_ROLE, authConfig } from "../auth.config";
import { bookstoreUserId } from "../libreria/session";
import { opensPublicWorkshop, workshopUserId } from "./session";

const make = (role: string) =>
  authConfig.callbacks.session({
    session: { user: { name: "x" }, expires: "2030" },
    token: { id: "u1", role },
  } as never) as never;

test("la sesión del panel en la tienda solo sirve para el taller", () => {
  const owner = make(STORE_OWNER_ROLE);
  // Como la arma auth(): { user: token, ...session }. La clave tiene que venir, y vacía.
  assert.equal(({ user: { id: "u1" }, ...(owner as object) } as { user?: unknown }).user, undefined);
  assert.equal(workshopUserId(owner), "u1");
  assert.equal(bookstoreUserId(owner), null);
  assert.ok(opensPublicWorkshop(owner));
});

test("quién abre el taller en la dirección pública", () => {
  assert.ok(opensPublicWorkshop(make(SELLER_ROLE)));
  for (const s of [make("admin"), make(LIBRARIAN_ROLE), null]) assert.ok(!opensPublicWorkshop(s));
  assert.equal(workshopUserId(make(LIBRARIAN_ROLE)), null);
  assert.equal(workshopUserId(make("admin")), "u1");
});
