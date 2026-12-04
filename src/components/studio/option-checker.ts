/**
 * Evaluate speculative layout choices without blocking the frame that shows the chosen design.
 * Keep one request in flight and coalesce later requests to the latest state.
 */
import type { State } from './data';
import { reuseFitEstimates, type FitEstimates } from './layout';
import { sb9Rules } from './sb9';
import { blocked } from './state';

export interface Choice { key: string; value: string | number | boolean; checked: boolean }
export interface CheckRequest { state: State; choices: Choice[] }
export interface CheckResponse { result: string[]; estimates: FitEstimates }
interface Job { request: CheckRequest; apply: (reasons: string[]) => void }

export class OptionChecker {
  private worker: Worker | null = null;
  private unavailable = false;
  private active: Job | null = null;
  private pending: Job | null = null;

  check(state: State, choices: Choice[], apply: Job['apply']): void {
    // State is mutable. A coalesced request may be sent after a later control event.
    this.pending = { request: { state: { ...state, opts: { ...state.opts } }, choices }, apply };
    this.dispatch();
  }

  private dispatch(): void {
    if (this.active || !this.pending) return;
    const job = this.active = this.pending;
    this.pending = null;
    if (!this.unavailable) {
      try {
        if (!this.worker) {
          this.worker = new Worker(new URL('./option-check.worker.ts', import.meta.url), { type: 'module' });
          this.worker.onmessage = (event: MessageEvent<CheckResponse>) => {
            // Even superseded checks contain valid memo entries for those exact inputs.
            reuseFitEstimates(event.data.estimates);
            if (this.active) this.finish(this.active, event.data.result);
          };
          this.worker.onerror = (event) => { event.preventDefault(); this.fallback(); };
          this.worker.onmessageerror = () => this.fallback();
        }
        this.worker.postMessage(job.request);
        return;
      } catch {
        this.fallback();
        return;
      }
    }
    void this.checkLocally(job);
  }

  private finish(job: Job, reasons: string[]): void {
    if (this.active !== job) return;
    this.active = null;
    if (!this.pending) job.apply(reasons);
    this.dispatch();
  }

  private fallback(): void {
    this.pending ||= this.active;
    this.active = null;
    this.worker?.terminate();
    this.worker = null;
    this.unavailable = true;
    this.dispatch();
  }

  /** Module workers can be disallowed. Give rendering a turn between expensive alternatives. */
  private async checkLocally(job: Job): Promise<void> {
    const reasons: string[] = [];
    const { choices, state } = job.request;
    for (const choice of choices) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (this.active !== job || this.pending) break;
      reasons.push(choice.checked ? '' : blocked(choice.key, choice.value, state, sb9Rules));
    }
    this.finish(job, reasons);
  }

  dispose(): void {
    this.active = this.pending = null;
    if (this.worker) {
      this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }
}
