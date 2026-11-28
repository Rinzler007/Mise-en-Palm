import type { GestureName } from "./lib";

// Holds scroll direction between camera observations. Distances are CSS pixels.
// A missing pose stops movement immediately. Stale observations stop it as well.
export class ContinuousScroll {
  private pose: GestureName | null = null;
  private since = 0;
  private observedAt = -Infinity;
  private frameAt = 0;
  direction = 0;
  progress = 0;
  holdMilliseconds = 0;

  reset() {
    this.pose = null;
    this.direction = 0;
    this.progress = 0;
    this.holdMilliseconds = 0;
    this.observedAt = -Infinity;
    this.frameAt = 0;
  }

  sample(pose: GestureName | null, now: number, dwell: number) {
    const scrollPose =
      pose === "Open_Palm" || pose === "Closed_Fist" ? pose : null;
    if (!scrollPose) {
      this.reset();
      return false;
    }
    if (now - this.observedAt > 220 || scrollPose !== this.pose) {
      this.pose = scrollPose;
      this.since = now;
      this.direction = 0;
      this.frameAt = now;
    }
    this.observedAt = now;
    this.holdMilliseconds = now - this.since;
    this.progress = Math.min(1, this.holdMilliseconds / Math.max(1, dwell));
    const started = this.progress >= 1 && this.direction === 0;
    if (this.progress >= 1)
      this.direction = scrollPose === "Open_Palm" ? 1 : -1;
    return started;
  }

  delta(now: number) {
    if (now - this.observedAt > 220) {
      this.reset();
      return 0;
    }
    const elapsed = Math.max(0, Math.min(64, now - this.frameAt));
    this.frameAt = now;
    return (this.direction * 280 * elapsed) / 1000;
  }
}
