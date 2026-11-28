import type { Action } from "./types";
export type VoiceCommand = { action: Action; minutes?: number; step?: number };
// Only complete commands act. Ordinary conversation and out-of-range numbers do not.
function spokenNumber(value: string): number {
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  const words: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    ninety: 90,
  };
  const parts = value.split(/[ -]+/);
  if (parts.length === 1) return words[value] ?? NaN;
  if (parts.length === 2 && words[parts[0]] >= 20 && words[parts[1]] < 10)
    return words[parts[0]] + words[parts[1]];
  return NaN;
}
export function parseVoiceCommand(transcript: string): VoiceCommand | null {
  const text = transcript
    .toLowerCase()
    .trim()
    .replace(/[.!?]+$/, "");
  const phrases: Record<string, Action> = {
    next: "next",
    "next step": "next",
    "go forward": "next",
    previous: "previous",
    "previous step": "previous",
    "go back": "previous",
    back: "previous",
    "start timer": "timer",
    "start the timer": "timer",
    timer: "timer",
    "show ingredients": "show_ingredients",
    "hide ingredients": "hide_ingredients",
    repeat: "repeat",
    "repeat step": "repeat",
    "read step": "repeat",
    "read the step": "repeat",
    "scroll down": "scroll_down",
    "scroll up": "scroll_up",
    "scroll to top": "scroll_top",
    "scroll to bottom": "scroll_bottom",
    "pause timer": "pause_timer",
    "pause the timer": "pause_timer",
    "resume timer": "resume_timer",
    "resume the timer": "resume_timer",
    "cancel timer": "cancel_timer",
    "cancel the timer": "cancel_timer",
    "stop timer": "cancel_timer",
    "dismiss timer": "cancel_timer",
    "restart timer": "restart_timer",
    "add time": "add_time",
    "finish cooking": "finish",
    "confirm finish": "confirm_finish",
    "keep cooking": "keep_cooking",
  };
  if (Object.hasOwn(phrases, text)) return { action: phrases[text] };
  const extra = text.match(
    /^add ([a-z0-9. -]+?) (minutes?|hours?)(?: to (?:the )?timer)?$/,
  );
  if (extra) {
    const minutes =
      spokenNumber(extra[1]) * (extra[2].startsWith("hour") ? 60 : 1);
    return minutes >= 1 && minutes <= 1440
      ? { action: "add_time", minutes }
      : null;
  }
  const timer = text.match(
    /^(?:start|set)(?: a| the)? timer (?:for )?([a-z0-9. -]+?)\s*(minutes?|hours?)$/,
  );
  if (timer) {
    const minutes =
      spokenNumber(timer[1]) * (timer[2].startsWith("hour") ? 60 : 1);
    return minutes >= 1 && minutes <= 1440
      ? { action: "timer", minutes }
      : null;
  }
  const step = text.match(/^go to step ([a-z0-9 -]+)$/);
  return step && spokenNumber(step[1]) >= 1
    ? { action: "go_step", step: spokenNumber(step[1]) }
    : null;
}
