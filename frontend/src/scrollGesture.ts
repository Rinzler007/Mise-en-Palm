// Point with 1 finger, hold to establish a resting height, then move vertically.
// Camera height is normalized to 0..1. Output distance uses CSS pixels.
export class ContinuousScroll {
  private anchor: number | null = null;
  private since = 0;
  private observedAt = -Infinity;
  private frameAt = 0;
  private velocity = 0;
  progress = 0;
  holdMilliseconds = 0;
  get direction() {
    return Math.sign(this.velocity);
  }

  reset() {
    this.anchor = null;
    this.velocity = 0;
    this.progress = 0;
    this.holdMilliseconds = 0;
    this.observedAt = -Infinity;
    this.frameAt = 0;
  }

  sample(height: number | null, now: number, dwell: number) {
    if (
      height === null ||
      !Number.isFinite(height) ||
      height < 0 ||
      height > 1
    ) {
      this.reset();
      return false;
    }
    if (now - this.observedAt > 220 || this.anchor === null) {
      this.anchor = height;
      this.since = now;
      this.frameAt = now;
      this.velocity = 0;
    }
    this.observedAt = now;
    this.holdMilliseconds = now - this.since;
    this.progress = Math.min(1, this.holdMilliseconds / Math.max(1, dwell));
    const previous = this.direction;
    const displacement = height - this.anchor;
    // A small resting region absorbs ordinary hand jitter. Greater displacement
    // increases speed, up to the chosen limit of 600 CSS pixels per second.
    const magnitude = Math.max(0, Math.abs(displacement) - 0.04);
    this.velocity =
      this.progress >= 1
        ? Math.sign(displacement) * Math.min(600, magnitude * 2400)
        : 0;
    return this.direction !== 0 && this.direction !== previous;
  }

  delta(now: number) {
    if (now - this.observedAt > 220) {
      this.reset();
      return 0;
    }
    const elapsed = Math.max(0, Math.min(64, now - this.frameAt));
    this.frameAt = now;
    return (this.velocity * elapsed) / 1000;
  }
}
