import { test } from "node:test";
import assert from "node:assert/strict";
import { ContinuousScroll } from "./scrollGesture";
function hold(scroll: ContinuousScroll) {
  for (let now = 0; now <= 900; now += 100) scroll.sample(0.5, now, 900);
}
test("pointing establishes a neutral height before hand movement scrolls", () => {
  const scroll = new ContinuousScroll();
  scroll.sample(0.5, 0, 900);
  scroll.sample(0.7, 100, 900);
  assert.equal(scroll.delta(116), 0);
  scroll.reset();
  hold(scroll);
  assert.equal(scroll.delta(916), 0);
  scroll.sample(0.7, 950, 900);
  assert.ok(scroll.delta(966) > 0);
  assert.ok(scroll.delta(982) > 0);
  scroll.sample(0.3, 1000, 900);
  assert.ok(scroll.delta(1016) < 0);
});
test("returning to the resting height or losing the pointing pose stops movement", () => {
  const scroll = new ContinuousScroll();
  hold(scroll);
  scroll.sample(0.7, 950, 900);
  assert.ok(scroll.delta(966) > 0);
  scroll.sample(0.52, 1000, 900);
  assert.equal(scroll.delta(1016), 0);
  scroll.sample(null, 1050, 900);
  assert.equal(scroll.delta(1066), 0);
});
test("stale observations and invalid hand positions cannot keep scrolling", () => {
  const scroll = new ContinuousScroll();
  hold(scroll);
  scroll.sample(0.8, 950, 900);
  assert.equal(scroll.delta(1171), 0);
  for (const value of [NaN, -0.2, 1.2]) {
    scroll.sample(value, 1200, 900);
    assert.equal(scroll.delta(1216), 0);
  }
});
