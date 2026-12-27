/**
 * Diffusion als 2D-Brownsche Bewegung (Euler–Maruyama).
 * Δx = √(2·D·Δt)·N(0,1) je Achse; in 2D gilt im unbeschränkten Raum
 * ⟨r²⟩ = 4·D·t. Äußere Wände reflektieren, die mittlere Membran ist
 * für diesen Farbstoff permeabel. Alle Zufallswerte nutzen einen festen Seed.
 */

import { gaussian, mulberry32 } from './random';

export interface DiffusionParams {
  diffusion: number;
  leftCount: number;
  rightCount: number;
}

export interface ParamSpec {
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
  initial: number;
  hint: string;
}

export const PARAM_SPECS = {
  diffusion: { label: 'Diffusionskoeffizient', symbol: 'D', unit: 'µm²/s', min: 10, max: 500, step: 10, decimals: 0, initial: 100, hint: 'Größeres D bedeutet schnellere Brownsche Bewegung.' },
  leftCount: { label: 'Farbstoffteilchen links (Start)', symbol: 'NL,0', unit: 'Punkte', min: 0, max: 160, step: 10, decimals: 0, initial: 120, hint: 'Didaktische Punktezahl; die Membran ist für den Farbstoff permeabel.' },
  rightCount: { label: 'Farbstoffteilchen rechts (Start)', symbol: 'NR,0', unit: 'Punkte', min: 0, max: 160, step: 10, decimals: 0, initial: 20, hint: 'Bei gleicher Kammergröße entspricht die Punktzahl der Konzentration.' },
} as const satisfies Record<keyof DiffusionParams, ParamSpec>;

export type DiffusionParamKey = keyof DiffusionParams;
export const DIFFUSION_PARAM_KEYS = Object.keys(PARAM_SPECS) as DiffusionParamKey[];

export const DEFAULT_DIFFUSION_PARAMS: DiffusionParams = {
  diffusion: PARAM_SPECS.diffusion.initial,
  leftCount: PARAM_SPECS.leftCount.initial,
  rightCount: PARAM_SPECS.rightCount.initial,
};

export const DIFFUSION_DT = 0.005;
export const DOMAIN_WIDTH = 200;
export const DOMAIN_HEIGHT = 100;
export const MEMBRANE_X = DOMAIN_WIDTH / 2;
/** Didaktische Zuordnung bei gleichen Kammergrößen: 1 Punkt ≙ 1 mmol/L. */
export const CONCENTRATION_PER_PARTICLE = 1;
const FIXED_SEED = 24051996;

export function clampDiffusionParams(p: DiffusionParams): DiffusionParams {
  const out = { ...p };
  for (const key of DIFFUSION_PARAM_KEYS) {
    const spec = PARAM_SPECS[key];
    let value = p[key];
    if (!Number.isFinite(value)) value = spec.initial;
    if (key === 'leftCount' || key === 'rightCount') value = Math.round(value);
    out[key] = Math.min(spec.max, Math.max(spec.min, value));
  }
  return out;
}

function reflect(value: number, max: number): number {
  if (!Number.isFinite(value)) return max / 2;
  const period = 2 * max;
  const m = ((value % period) + period) % period;
  return m > max ? period - m : m;
}

export interface BrownianOptions {
  count: number;
  width: number;
  height: number;
  diffusion: number;
  seed: number;
  initial?: 'random' | 'center' | 'chambers';
  leftCount?: number;
}

/** Generisches Teilchensystem; auch für die Einstein-Gegenprobe nutzbar. */
export class BrownianSystem {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly width: number;
  readonly height: number;
  readonly diffusion: number;
  private readonly rng: () => number;

  constructor(options: BrownianOptions) {
    const count = Number.isFinite(options.count) ? Math.max(0, Math.floor(options.count)) : 0;
    this.width = Number.isFinite(options.width) && options.width > 0 ? options.width : 1;
    this.height = Number.isFinite(options.height) && options.height > 0 ? options.height : 1;
    this.diffusion = Number.isFinite(options.diffusion) && options.diffusion > 0 ? options.diffusion : 0;
    this.rng = mulberry32(options.seed);
    this.x = new Float64Array(count);
    this.y = new Float64Array(count);
    const mode = options.initial ?? 'random';
    const leftCount = options.leftCount === undefined ? Math.floor(count / 2) : Math.min(count, Math.max(0, Math.floor(options.leftCount)));
    for (let i = 0; i < count; i++) {
      if (mode === 'center') {
        this.x[i] = this.width / 2;
        this.y[i] = this.height / 2;
      } else if (mode === 'chambers') {
        const left = i < leftCount;
        this.x[i] = left ? this.rng() * (this.width / 2) : this.width / 2 + this.rng() * (this.width / 2);
        this.y[i] = this.rng() * this.height;
      } else {
        this.x[i] = this.rng() * this.width;
        this.y[i] = this.rng() * this.height;
      }
    }
  }

  get count(): number {
    return this.x.length;
  }

  step(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0 || this.diffusion === 0) return;
    const sigma = Math.sqrt(2 * this.diffusion * dt);
    for (let i = 0; i < this.x.length; i++) {
      const x = this.x[i] + sigma * gaussian(this.rng);
      const y = this.y[i] + sigma * gaussian(this.rng);
      this.x[i] = reflect(x, this.width);
      this.y[i] = reflect(y, this.height);
    }
  }

  countLeft(): number {
    let n = 0;
    for (let i = 0; i < this.x.length; i++) if (this.x[i] < this.width / 2) n++;
    return n;
  }

  countRight(): number {
    return this.count - this.countLeft();
  }
}

export interface DiffusionSnapshot {
  t: number;
  leftCount: number;
  rightCount: number;
  totalCount: number;
  leftConcentration: number;
  rightConcentration: number;
  meanConcentration: number;
  difference: number;
}

export function concentrationFromCount(count: number): number {
  return count * CONCENTRATION_PER_PARTICLE;
}

const HISTORY_CAPACITY = 2400;
const SAMPLE_EVERY_STEPS = 10;

export class DiffusionEngine {
  revision = 0;
  private currentParams: DiffusionParams;
  private particles: BrownianSystem;
  private currentTime = 0;
  private readonly ts = new Float64Array(HISTORY_CAPACITY);
  private readonly leftCounts = new Float64Array(HISTORY_CAPACITY);
  private readonly rightCounts = new Float64Array(HISTORY_CAPACITY);
  private head = 0;
  private count = 0;
  private stepCounter = 0;

  constructor(params: DiffusionParams) {
    this.currentParams = clampDiffusionParams(params);
    this.particles = this.makeParticles(this.currentParams);
    this.recordSample();
  }

  get params(): DiffusionParams {
    return this.currentParams;
  }

  /** Nur lesender Zugang für die Canvas-Darstellung. */
  get particleSystem(): BrownianSystem {
    return this.particles;
  }

  get snapshot(): DiffusionSnapshot {
    const leftCount = this.particles.countLeft();
    const rightCount = this.particles.countRight();
    const totalCount = leftCount + rightCount;
    const leftConcentration = concentrationFromCount(leftCount);
    const rightConcentration = concentrationFromCount(rightCount);
    return {
      t: this.currentTime,
      leftCount,
      rightCount,
      totalCount,
      leftConcentration,
      rightConcentration,
      meanConcentration: concentrationFromCount(totalCount / 2),
      difference: leftConcentration - rightConcentration,
    };
  }

  get windowSeconds(): number {
    return HISTORY_CAPACITY * SAMPLE_EVERY_STEPS * DIFFUSION_DT;
  }

  setParams(params: DiffusionParams): void {
    this.currentParams = clampDiffusionParams(params);
    this.reset();
  }

  reset(): void {
    this.particles = this.makeParticles(this.currentParams);
    this.currentTime = 0;
    this.head = 0;
    this.count = 0;
    this.stepCounter = 0;
    this.recordSample();
    this.revision++;
  }

  step(steps: number): void {
    if (!Number.isFinite(steps) || steps <= 0) return;
    const n = Math.floor(steps);
    for (let i = 0; i < n; i++) {
      this.particles.step(DIFFUSION_DT);
      this.currentTime += DIFFUSION_DT;
      this.stepCounter++;
      if (this.stepCounter % SAMPLE_EVERY_STEPS === 0) this.recordSample();
    }
    this.revision++;
  }

  forEachSample(callback: (t: number, left: number, right: number) => void): void {
    for (let i = 0; i < this.count; i++) {
      const j = (this.head + i) % HISTORY_CAPACITY;
      callback(this.ts[j], this.leftCounts[j], this.rightCounts[j]);
    }
  }

  private makeParticles(p: DiffusionParams): BrownianSystem {
    return new BrownianSystem({
      count: p.leftCount + p.rightCount,
      width: DOMAIN_WIDTH,
      height: DOMAIN_HEIGHT,
      diffusion: p.diffusion,
      seed: FIXED_SEED,
      initial: 'chambers',
      leftCount: p.leftCount,
    });
  }

  private recordSample(): void {
    const left = this.particles.countLeft();
    const right = this.particles.countRight();
    const index = (this.head + this.count) % HISTORY_CAPACITY;
    if (this.count < HISTORY_CAPACITY) this.count++;
    else this.head = (this.head + 1) % HISTORY_CAPACITY;
    this.ts[index] = this.currentTime;
    this.leftCounts[index] = left;
    this.rightCounts[index] = right;
  }
}
