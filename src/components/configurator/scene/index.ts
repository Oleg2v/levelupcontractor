/**
 * "Design your ADU" — three.js scene entry.
 * Thin on purpose: three.js and the whole scene build are reached only through this
 * dynamic import, so the UI can import `createScene` without pulling WebGL code.
 */
import type { CreateScene } from '../types';

export const createScene: CreateScene = async (canvas, initial, mode, options) => {
  const { build } = await import('./build');
  return build(canvas, initial, mode, options);
};
