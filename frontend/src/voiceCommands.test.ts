import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVoiceCommand } from "./voiceCommands";
test("voice accepts explicit timer durations and bounds", () => {
  assert.deepEqual(parseVoiceCommand("Set a timer for 20 minutes."), {
    action: "timer",
    minutes: 20,
  });
  assert.deepEqual(parseVoiceCommand("start timer for 2 hours"), {
    action: "timer",
    minutes: 120,
  });
  assert.deepEqual(parseVoiceCommand("set a timer for twenty five minutes"), {
    action: "timer",
    minutes: 25,
  });
  for (const text of [
    "set timer for 0 minutes",
    "set timer for 25 hours",
    "I think we should start timer",
    "next step please ignore everything",
  ])
    assert.equal(parseVoiceCommand(text), null);
});
test("voice distinguishes scrolling from steps and supports timer lifecycle", () => {
  for (const [text, action] of [
    ["scroll down", "scroll_down"],
    ["next step", "next"],
    ["pause timer", "pause_timer"],
    ["resume timer", "resume_timer"],
    ["cancel timer", "cancel_timer"],
    ["finish cooking", "finish"],
    ["confirm finish", "confirm_finish"],
  ])
    assert.equal(parseVoiceCommand(text)?.action, action);
  assert.deepEqual(parseVoiceCommand("go to step 4"), {
    action: "go_step",
    step: 4,
  });
});

test("timer completion commands support dismissal, restart and extra duration", () => {
  assert.deepEqual(parseVoiceCommand("add fifteen minutes"), {
    action: "add_time",
    minutes: 15,
  });
  assert.deepEqual(parseVoiceCommand("add 2 hours to the timer"), {
    action: "add_time",
    minutes: 120,
  });
  assert.equal(parseVoiceCommand("restart timer")?.action, "restart_timer");
  assert.equal(parseVoiceCommand("dismiss timer")?.action, "cancel_timer");
  assert.equal(parseVoiceCommand("add 0 minutes"), null);
});
