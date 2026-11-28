/**
 * Contract between the configurator UI (Configurator.astro + ui.ts) and the
 * three.js scene (scene/). Both sides import only from here.
 */
export type AduType = 'garage' | 'detached' | 'jadu';
export type Finish = 'essential' | 'signature' | 'luxe';
export type Roof = 'flat' | 'gable';
export type Beds = 0 | 1 | 2; // 0 = Studio
export type Baths = 1 | 2;
export type Kitchen = 'full' | 'kitchenette';
export type LightMode = 'day' | 'dusk';

export interface AduConfig {
  type: AduType;
  sqft: number;
  beds: Beds;
  baths: Baths;
  finish: Finish;
  roof: Roof; // meaningful for detached only
  kitchen: Kitchen;
  laundry: boolean; // washer / dryer
  porch: boolean; // covered porch
  skylights: boolean;
}

export interface SceneOptions {
  reducedMotion: boolean;
  /** Max device pixel ratio (never above 2). */
  maxDpr: number;
  /** Called when the user starts/stops interacting (orbit) — UI may hide hints. */
  onInteract?: (active: boolean) => void;
  /**
   * CSS pixels the UI wants kept clear at the top / bottom of the canvas (nav, price
   * chip). Read on every resize(); the scene shifts the picture by half the difference.
   * Optional.
   */
  viewInset?: () => { top: number; bottom: number };
}

export interface SceneApi {
  /** Animate the model to a new configuration (smooth GSAP transitions, no pops). */
  setConfig(config: AduConfig): void;
  /** Animate lighting between golden-hour day and dusk (windows glow at dusk). */
  setMode(mode: LightMode): void;
  /** Call when the canvas size changes. */
  resize(): void;
  /** Pause rendering when the section is off-screen. */
  setActive(active: boolean): void;
  /** Move the camera to the framing for the current type (also done by setConfig). */
  focus(): void;
  dispose(): void;
}

export type CreateScene = (
  canvas: HTMLCanvasElement,
  initial: AduConfig,
  mode: LightMode,
  options: SceneOptions,
) => Promise<SceneApi>;
