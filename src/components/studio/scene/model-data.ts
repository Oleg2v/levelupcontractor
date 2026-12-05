import type { State } from '../data';
import type { Solution } from '../layout';
import type { Project } from '../site';
import { Builder } from './batch';
import { buildSingle } from './build';
import { insideKit } from './inside';
import { buildMulti } from './multi';

export interface ModelInput {
  design: State;
  project: Project | null;
  solution: Solution | null;
  view: 'outside' | 'inside';
  level: number;
  hidePropFallbacks: boolean;
  /** The first exterior frame on a single-home lot, before the surroundings arrive. */
  houseOnly?: boolean;
}

/** Only the selected building, level and options enter the builder. The material buckets
 * retain their named vertex ranges so the renderer can rebase the next morph mid-flight. */
export function assembleModel(input: ModelInput) {
  const { design, project, solution, view, level } = input;
  const b = new Builder(input.hidePropFallbacks);
  if (!project && !solution) throw new Error('The selected design has no floor layout');
  const framing = project ? buildMulti(b, design, project, view, level, insideKit)
    : buildSingle(b, design, solution!, view, level, view === 'inside' ? insideKit : null, input.houseOnly);
  return {
    framing, labels: b.labels, decorations: b.decorations, footprints: b.footprints,
    lamps: b.lamps.map(p => p.toArray()), snapshot: b.snapshot(), parts: b.pack(),
  };
}

export type PackedModel = ReturnType<typeof assembleModel>;
