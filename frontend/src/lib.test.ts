import { test } from "node:test";
import assert from "node:assert/strict";
import { GestureGate, validateRecipes, formatTime } from "./lib";
import { initialRecipes } from "./data";
test("gesture requires dwell and release before repeating", () => {
  const gate = new GestureGate();
  assert.equal(gate.update("Open_Palm", 0, 900, 1200).fired, null);
  assert.equal(gate.update("Open_Palm", 899, 900, 1200).fired, null);
  assert.equal(gate.update("Open_Palm", 900, 900, 1200).fired, "Open_Palm");
  assert.equal(gate.update("Open_Palm", 5000, 900, 1200).fired, null);
  assert.equal(gate.update("Closed_Fist", 6000, 900, 1200).fired, null);
  gate.update(null, 6100, 900, 1200);
  gate.update(null, 6400, 900, 1200);
  assert.equal(gate.update("Closed_Fist", 6500, 900, 1200).fired, null);
  assert.equal(
    gate.update("Closed_Fist", 7400, 900, 1200).fired,
    "Closed_Fist",
  );
});
test("changing gesture resets dwell and brief detection loss does not unlock", () => {
  const gate = new GestureGate();
  gate.update("Open_Palm", 0, 900, 1200);
  assert.equal(gate.update("Closed_Fist", 800, 900, 1200).progress, 0);
  assert.equal(
    gate.update("Closed_Fist", 1700, 900, 1200).fired,
    "Closed_Fist",
  );
  gate.update(null, 1800, 900, 1200);
  assert.equal(gate.update("Open_Palm", 1900, 900, 1200).fired, null);
  assert.equal(gate.update("Open_Palm", 6000, 900, 1200).fired, null);
});
test("cooldown survives release", () => {
  const gate = new GestureGate();
  gate.update("Thumb_Up", 0, 400, 1500);
  gate.update("Thumb_Up", 400, 400, 1500);
  gate.update(null, 450, 400, 1500);
  gate.update(null, 800, 400, 1500);
  assert.equal(gate.update("Thumb_Up", 1800, 400, 1500).progress, 0);
  assert.equal(gate.update("Thumb_Up", 1900, 400, 1500).progress, 0);
  assert.equal(gate.update("Thumb_Up", 2300, 400, 1500).fired, "Thumb_Up");
});
test("recipe imports reject malformed steps, invalid quantities and script images", () => {
  assert.equal(validateRecipes(initialRecipes), true);
  for (const change of [
    { steps: [] },
    { servings: 0 },
    { ingredients: [{ amount: "1", unit: "g", name: "salt" }] },
    { image: "javascript:alert(1)" },
    { steps: [{ text: "wait", minutes: -1 }] },
  ])
    assert.equal(validateRecipes([{ ...initialRecipes[0], ...change }]), false);
  assert.equal(validateRecipes(null), false);
});
test("timer display handles full minutes and expiration", () => {
  assert.equal(formatTime(65), "01:05");
  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(-3), "00:00");
});

test("imports reject duplicate IDs and null ingredients", () => {
  assert.equal(validateRecipes([initialRecipes[0], initialRecipes[0]]), false);
  assert.equal(
    validateRecipes([{ ...initialRecipes[0], ingredients: [null] }]),
    false,
  );
  assert.equal(
    validateRecipes([{ ...initialRecipes[0], steps: [null] }]),
    false,
  );
});

test("text quantities preserve ranges while numeric quantities can scale", async () => {
  const { ingredientQuantity } = await import("./lib");
  assert.equal(
    ingredientQuantity({ amount: 200, unit: "g", name: "Pasta" }, 2),
    "400 g",
  );
  assert.equal(
    ingredientQuantity(
      { amount: 0, unit: "", name: "Cream", quantityText: "1/3-1/2 cup" },
      2,
    ),
    "1/3-1/2 cup",
  );
});

test("imports reject excessive photos and unsafe attribution links", () => {
  assert.equal(
    validateRecipes([
      {
        ...initialRecipes[0],
        photos: Array(6).fill("https://example.com/photo.jpg"),
      },
    ]),
    false,
  );
  assert.equal(
    validateRecipes([
      {
        ...initialRecipes[0],
        photoCredits: [
          {
            author: "A",
            source: "javascript:alert(1)",
            license: "CC0",
            licenseUrl: "https://example.com",
          },
        ],
      },
    ]),
    false,
  );
});
