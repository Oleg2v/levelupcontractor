/** Shared timing for a building edit, its camera and the corresponding plan drawing.
 * Start at rest, then accelerate and ease into the new layout. */
export const designEase = (t: number) => 1 - (1 - t) ** 3 * (1 + 3 * t);

/** Sample pointer coordinates on the display clock, preserving the velocity of a moving
 * footprint. The critically damped response has a 10 ms time constant. */
export class SizeScrub {
  target: number | null = null;
  private shown = 0;
  private velocity = 0;
  private time = 0;

  aim(target: number, from: number): void {
    const resting = this.target === null || this.shown === this.target;
    if (this.target === null) this.shown = from;
    if (resting) {
      // RAF sleeps once a held thumb settles. Start a new step from the visible
      // footprint; time spent waiting for the next pointer move is not travel time.
      this.time = performance.now() - 1000 / 60;
      this.velocity = 0;
    }
    this.target = target;
  }

  sample(now: number, immediate = false): number | null {
    if (this.target === null) return null;
    const elapsed = Math.max(0, now - this.time), tau = 10;
    this.time = Math.max(now, this.time);
    const before = this.shown - this.target;
    const drift = (this.velocity + before / tau) * elapsed;
    const decay = Math.exp(-elapsed / tau);
    const after = (before + drift) * decay;
    this.velocity = (this.velocity - drift / tau) * decay;
    this.shown = this.target + after;
    if (immediate || before * after <= 0 || (Math.abs(after) < .12 && Math.abs(this.velocity * tau) < .12)) {
      this.shown = this.target;
      this.velocity = 0;
    }
    return this.shown;
  }

  clear(): void { this.target = null; }
}
