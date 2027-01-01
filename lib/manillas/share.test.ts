import assert from "node:assert/strict";
import { test } from "node:test";
import { storeAccess } from "./host";
import { findPiece, piecePath } from "./share";

const sasuke = { id: "1a2b3c4d-0000-4000-8000-000000000000", name: "Manilla de Sasuke" };
const nino = { id: "ffeeddcc-0000-4000-8000-000000000000", name: "★" };

test("cada pieza tiene su enlace, y sirve aunque cambie de nombre", () => {
  const path = piecePath("/manillas/edwin", sasuke);
  assert.equal(path, "/manillas/edwin?pieza=manilla-de-sasuke-1a2b3c4d");
  assert.equal(piecePath("/manillas", nino), "/manillas?pieza=ffeeddcc");
  assert.equal(storeAccess(path.split("?")[0], false), "ok");
  assert.equal(findPiece([nino, { ...sasuke, name: "Otro" }], "manilla-de-sasuke-1a2b3c4d")?.id, sasuke.id);
});

test("un enlace dañado o de una pieza que ya no está no encuentra nada", () => {
  for (const ref of ["", "-", "sasuke", "manilla-00000000", "%_%_%_%_"]) assert.equal(findPiece([sasuke, nino], ref), undefined, ref);
});
