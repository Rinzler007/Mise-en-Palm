export const asset = (path: string) =>
  `${import.meta.env?.BASE_URL ?? "/"}${path.replace(/^\//, "")}`;
import type { Ingredient, Recipe, ResearchEvent } from "./types";
// Read older browser-only recipes when the signed-in user explicitly imports them.
// A missing value or invalid JSON returns the supplied fallback.
export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
export function saveStorage(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function formatTime(seconds: number) {
  return `${Math.floor(Math.max(0, seconds) / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(Math.max(0, seconds) % 60)
    .toString()
    .padStart(2, "0")}`;
}
// Round the displayed ingredient quantity to at most two decimal places.
// The stored quantity remains unchanged; this is display rounding.
export function amount(value: number) {
  return Number(value.toFixed(2)).toString();
}
export function ingredientQuantity(i: Ingredient, scale = 1) {
  return (
    i.quantityText ||
    (i.amount === 0 && !i.unit
      ? ""
      : `${amount(i.amount * scale)} ${i.unit}`.trim())
  );
}
export function validateRecipes(value: unknown): value is Recipe[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 500 &&
    value.every(
      (r) =>
        r &&
        typeof r.id === "string" &&
        r.id.length > 0 &&
        typeof r.title === "string" &&
        r.title.trim().length > 0 &&
        typeof r.description === "string" &&
        typeof r.category === "string" &&
        typeof r.image === "string" &&
        !/^(javascript|data):/i.test(r.image) &&
        (r.photos === undefined ||
          (Array.isArray(r.photos) &&
            r.photos.length <= 5 &&
            r.photos.every(
              (photo: unknown) =>
                typeof photo === "string" &&
                !/^(javascript|data):/i.test(photo),
            ))) &&
        (r.photoCredits === undefined ||
          (Array.isArray(r.photoCredits) &&
            r.photoCredits.length <= 5 &&
            r.photoCredits.every(
              (credit: Record<string, unknown>) =>
                credit &&
                typeof credit.author === "string" &&
                typeof credit.license === "string" &&
                typeof credit.source === "string" &&
                credit.source.startsWith("https://") &&
                typeof credit.licenseUrl === "string" &&
                credit.licenseUrl.startsWith("https://"),
            ))) &&
        typeof r.color === "string" &&
        typeof r.favorite === "boolean" &&
        Number.isFinite(r.minutes) &&
        r.minutes > 0 &&
        Number.isFinite(r.servings) &&
        r.servings > 0 &&
        Array.isArray(r.ingredients) &&
        r.ingredients.length > 0 &&
        r.ingredients.every(
          (i: Record<string, unknown>) =>
            i !== null &&
            typeof i.name === "string" &&
            typeof i.unit === "string" &&
            typeof i.amount === "number" &&
            Number.isFinite(i.amount) &&
            i.amount >= 0 &&
            (i.quantityText === undefined ||
              (typeof i.quantityText === "string" &&
                i.quantityText.length <= 100)),
        ) &&
        Array.isArray(r.steps) &&
        r.steps.length > 0 &&
        r.steps.every(
          (s: Record<string, unknown>) =>
            s !== null &&
            typeof s.text === "string" &&
            s.text.trim().length > 0 &&
            (s.minutes === undefined ||
              (typeof s.minutes === "number" &&
                Number.isFinite(s.minutes) &&
                s.minutes > 0)),
        ),
    ) &&
    new Set(value.map((r) => r.id)).size === value.length
  );
}
export function makeEvent(
  session: string,
  type: string,
  data: Partial<ResearchEvent> = {},
): ResearchEvent {
  return {
    ...data,
    id: crypto.randomUUID(),
    time: new Date().toISOString(),
    session,
    type,
  };
}
export type GestureName = "Open_Palm" | "Closed_Fist" | "Thumb_Up";
// Accept only a stable command pose, followed by a cooldown and a release.
// now comes from performance.now(); dwell and cooldown are settings in milliseconds.
// This gate checks timing consistency. It cannot establish physical gesture accuracy.
export class GestureGate {
  candidate: GestureName | null = null;
  since = 0;
  lastFired = -Infinity;
  locked = false;
  releasedAt: number | null = null;
  update(
    gesture: GestureName | null,
    now: number,
    dwell: number,
    cooldown: number,
  ) {
    // A missing accepted pose interrupts the hold. It must remain absent for
    // 300 ms before a previously fired command can be armed again.
    if (!gesture) {
      this.candidate = null;
      if (this.releasedAt === null) this.releasedAt = now;
      if (now - this.releasedAt >= 300) this.locked = false;
      return { progress: 0, fired: null, latency: 0 };
    }
    this.releasedAt = null;
    if (this.locked || now - this.lastFired < cooldown)
      return { progress: 0, fired: null, latency: 0 };
    if (gesture !== this.candidate) {
      this.candidate = gesture;
      this.since = now;
    }
    const latency = now - this.since;
    // elapsed milliseconds / required milliseconds gives a fraction from 0 to 1.
    // The cooking view uses this fraction to fill its visible hold-progress bar.
    const progress = Math.min(1, latency / dwell);
    if (progress >= 1) {
      this.locked = true;
      this.lastFired = now;
      this.candidate = null;
      return { progress: 1, fired: gesture, latency };
    }
    return { progress, fired: null, latency };
  }
}
