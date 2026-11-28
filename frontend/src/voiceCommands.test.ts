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
    ["step mode", "step_mode"],
    ["scrolling mode", "scroll_mode"],
    ["finish cooking", "finish"],
    ["confirm finish", "confirm_finish"],
  ])
    assert.equal(parseVoiceCommand(text)?.action, action);
  assert.deepEqual(parseVoiceCommand("go to step 4"), {
    action: "go_step",
    step: 4,
  });
});
