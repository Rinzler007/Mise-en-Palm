import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
const colors = new Map(
  [...css.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((match) => [
    match[1],
    match[2],
  ]),
);
// Convert each CSS sRGB byte to a 0..1 component, then to linear light.
// The weighted result is relative luminance. It has no physical light unit.
function luminance(hex: string) {
  const channels = [1, 3, 5]
    .map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const light = Math.max(luminance(a), luminance(b));
  const dark = Math.min(luminance(a), luminance(b));
  return (light + 0.05) / (dark + 0.05);
}
// This checks selected solid CSS color pairs only. It cannot inspect the rendered
// cascade, gradients, focus order, screen readers or actual-device readability.
test("selected text and button palette pairs reach a 4.5:1 contrast ratio", () => {
  for (const [foreground, background] of [
    ["--ink", "--paper"],
    ["--secondary-ink", "--paper"],
    ["--button-ink", "--primary-button"],
  ]) {
    assert.ok(
      colors.has(foreground) && colors.has(background),
      "Palette variables must exist",
    );
    const ratio = contrast(colors.get(foreground)!, colors.get(background)!);
    assert.ok(
      ratio >= 4.5,
      `${foreground} on ${background}: ${ratio.toFixed(2)}:1`,
    );
  }
});
