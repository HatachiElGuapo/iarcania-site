import assert from "node:assert/strict";
import { test } from "node:test";
import { storeAccess } from "./host";
import { fitPhoto, isJpeg, photoPath } from "./piece-photo";

test("la foto se achica sin deformarse ni agrandarse", () => {
  assert.deepEqual(fitPhoto(4200, 2100), { width: 1400, height: 700 });
  assert.deepEqual(fitPhoto(300, 900), { width: 300, height: 900 });
});

test("solo entra JPEG y su dirección abre en la tienda", () => {
  assert.ok(isJpeg(Uint8Array.from([0xff, 0xd8, 0xff, ...Array(200).fill(0)])));
  assert.ok(!isJpeg(new TextEncoder().encode("<html>".padEnd(200))));
  assert.equal(storeAccess(photoPath("x", 1).split("?")[0], false), "ok");
});
