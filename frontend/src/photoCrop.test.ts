import test from "node:test";
import assert from "node:assert/strict";
import { cropGeometry } from "./photoCrop";
test("rotating a portrait photo swaps dimensions without clipping the full image", () => {
  const crop = cropGeometry(1200, 2000, 90, "original", 1, 50, 50);
  assert.equal(crop.rotatedWidth, 2000);
  assert.equal(crop.rotatedHeight, 1200);
  assert.equal(crop.width, 2000);
  assert.equal(crop.height, 1200);
  assert.equal(crop.x, 0);
  assert.equal(crop.y, 0);
});
test("square crops, zoom and position stay within image bounds", () => {
  const crop = cropGeometry(2000, 1200, 0, "square", 2, 100, 0);
  assert.equal(crop.width, 600);
  assert.equal(crop.height, 600);
  assert.equal(crop.x, 1400);
  assert.equal(crop.y, 0);
  assert.equal(crop.x + crop.width, crop.rotatedWidth);
});
