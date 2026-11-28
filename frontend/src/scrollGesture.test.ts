import { test } from "node:test";
import assert from "node:assert/strict";
import { ContinuousScroll } from "./scrollGesture";
function hold(
  scroll: ContinuousScroll,
  pose: "Open_Palm" | "Closed_Fist",
  from: number,
) {
  for (let time = from; time <= from + 900; time += 100)
    scroll.sample(pose, time, 900);
}
test("scrolling starts after deliberate hold and continues without release", () => {
  const scroll = new ContinuousScroll();
  scroll.sample("Open_Palm", 0, 900);
  assert.equal(scroll.delta(100), 0);
  hold(scroll, "Open_Palm", 100);
  assert.equal(scroll.direction, 1);
  assert.ok(scroll.delta(1016) > 0);
  assert.ok(scroll.delta(1032) > 0);
  scroll.sample("Open_Palm", 1100, 900);
  assert.equal(scroll.direction, 1);
});
test("release, stale camera frames and reset stop scrolling", () => {
  const scroll = new ContinuousScroll();
  hold(scroll, "Open_Palm", 0);
  scroll.sample(null, 920, 900);
  assert.equal(scroll.delta(930), 0);
  hold(scroll, "Open_Palm", 1000);
  assert.equal(scroll.delta(2121), 0);
  hold(scroll, "Closed_Fist", 2200);
  assert.ok(scroll.delta(3116) < 0);
  scroll.reset();
  assert.equal(scroll.delta(3132), 0);
});
test("reversing direction requires a new hold and thumbs up never scrolls", () => {
  const scroll = new ContinuousScroll();
  hold(scroll, "Open_Palm", 0);
  scroll.sample("Closed_Fist", 1000, 900);
  assert.equal(scroll.delta(1016), 0);
  hold(scroll, "Closed_Fist", 1000);
  assert.ok(scroll.delta(1916) < 0);
  scroll.sample("Thumb_Up", 1950, 900);
  assert.equal(scroll.delta(1966), 0);
});
