import { Vector3 } from 'three';
import type { State } from '../data';
import { unpackPart } from './batch';
import type { ModelInput, PackedModel } from './model-data';
import type { ModelResponse } from './model.worker';
import { receiveTile } from './textures';

function unpack(model: PackedModel) {
  return { ...model, parts: model.parts.map(unpackPart), lamps: model.lamps.map(p => new Vector3().fromArray(p)) };
}
export type PreparedModel = ReturnType<typeof unpack>;
type Apply = (model: PreparedModel) => void;
interface Job { input: ModelInput; apply: Apply; onError: (error: unknown) => void; stream: boolean; cancelled: boolean }
const copyDesign = (s: State): State => ({ ...s, opts: { ...s.opts } });

/** Keep at most one build on the worker and one queued target. A continuous drag displays
 * completed samples. A new discrete selection invalidates every older sample immediately. */
export class ModelClient {
  private worker: Worker | null = null;
  private unavailable = false;
  private disposed = false;
  private active: Job | null = null;
  private pending: Job | null = null;

  get busy(): boolean { return !!this.pending || !!(this.active && !this.active.cancelled); }

  request(input: ModelInput, apply: Apply, onError: Job['onError'], stream = false): void {
    if (this.disposed) return;
    if (this.active && !(stream && this.active.stream)) this.active.cancelled = true;
    // The panel mutates its state in place. A waiting build must keep its own selected
    // finishes and extras. Floor layouts and lot dimensions are replaced by each solve.
    const project = input.project && { ...input.project, units: input.project.units.map(u => ({ ...u, st: copyDesign(u.st) })) };
    this.pending = { input: { ...input, design: copyDesign(input.design), project }, apply, onError, stream, cancelled: false };
    this.dispatch();
  }

  invalidate(): void {
    this.pending = null;
    if (this.active) this.active.cancelled = true;
  }

  private dispatch(): void {
    if (!this.pending || this.active || this.disposed) return;
    const job = this.active = this.pending;
    this.pending = null;
    if (this.unavailable) { void this.local(job); return; }
    try {
      if (!this.worker) {
        this.worker = new Worker(new URL('./model.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }: MessageEvent<ModelResponse>) => {
          // The worker sends each deterministic tile once, even if its geometry was superseded.
          for (const [name, tile] of data.tiles) receiveTile(name, tile);
          if (this.active) this.finish(this.active, data.model);
        };
        this.worker.onerror = e => { e.preventDefault(); this.fallback(); };
        this.worker.onmessageerror = () => this.fallback();
      }
      this.worker.postMessage(job.input);
    } catch { this.fallback(); }
  }

  private finish(job: Job, data: PackedModel): void {
    if (this.active !== job) return;
    this.active = null;
    try { if (!job.cancelled) job.apply(unpack(data)); }
    catch (error) { job.onError(error); }
    finally { this.dispatch(); }
  }

  private fallback(): void {
    this.worker?.terminate(); this.worker = null;
    this.unavailable = true;
    if (!this.pending && this.active && !this.active.cancelled) this.pending = this.active;
    this.active = null;
    this.dispatch();
  }

  private async local(job: Job): Promise<void> {
    try {
      const { assembleModel } = await import('./model-data');
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      if (this.active !== job || job.cancelled) return;
      this.finish(job, assembleModel(job.input));
    } catch (error) { if (this.active === job && !job.cancelled) job.onError(error); }
    finally {
      if (this.active === job) { this.active = null; this.dispatch(); }
    }
  }

  dispose(): void {
    this.invalidate(); this.disposed = true; this.active = null;
    this.worker?.terminate(); this.worker = null;
  }
}
