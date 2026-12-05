/** Shared timing for a building edit, its camera and the corresponding plan drawing.
 * Start at rest, then accelerate and ease into the new layout. */
export const designEase = (t: number) => 1 - (1 - t) ** 3 * (1 + 3 * t);

/** Sample pointer coordinates on the display clock. The thumb stays under the pointer;
 * the building closes most of the distance in one frame and also moves between input events. */
export class SizeScrub {
  target: number | null = null;
  private shown = 0;
  private time = 0;

  aim(target: number, from: number): void {
    if (this.target === null) {
      this.shown = from;
      this.time = performance.now() - 1000 / 60;
    }
    this.target = target;
  }

  sample(now: number, immediate = false): number | null {
    if (this.target === null) return null;
    const elapsed = Math.max(0, now - this.time);
    this.time = now;
    this.shown += (this.target - this.shown) * (immediate ? 1 : -Math.expm1(-elapsed / 21));
    if (Math.abs(this.target - this.shown) < .12) this.shown = this.target;
    return this.shown;
  }

  clear(): void { this.target = null; }
}
