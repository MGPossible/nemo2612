/**
 * Osmose zwischen zwei Kammern mit halb permeabler Membran.
 *
 * Ideales, verdünntes Modell: Π = i·c·R·T mit i = 1. Die Stoffmengen
 * bleiben in den Kammern, Wasser kann die Membran passieren.
 * c in mol/L, V in mL, n in mmol; deshalb ist n/V numerisch wieder mol/L.
 * R = 8,314462618 kPa·L/(mol·K). Der Transportkoeffizient k ist didaktisch
 * gewählt und kein messbarer Membranwert.
 */

export interface OsmosisParams {
  cLeft: number;
  cRight: number;
  vLeft: number;
  vRight: number;
  temperature: number;
  flowFactor: number;
}

export interface OsmosisState {
  t: number;
  leftVolume: number;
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
  cLeft: { label: 'Anfangskonzentration links', symbol: 'cL,0', unit: 'mol/L', min: 0.01, max: 0.5, step: 0.01, decimals: 2, initial: 0.12, hint: 'Gelöster Stoff, der die Membran nicht passiert.' },
  cRight: { label: 'Anfangskonzentration rechts', symbol: 'cR,0', unit: 'mol/L', min: 0.01, max: 0.5, step: 0.01, decimals: 2, initial: 0.03, hint: 'Ausgangswert für die rechte Kammer.' },
  vLeft: { label: 'Anfangsvolumen links', symbol: 'VL,0', unit: 'mL', min: 40, max: 160, step: 5, decimals: 0, initial: 100, hint: 'Das Volumen verändert sich durch den Wasserfluss.' },
  vRight: { label: 'Anfangsvolumen rechts', symbol: 'VR,0', unit: 'mL', min: 40, max: 160, step: 5, decimals: 0, initial: 100, hint: 'Summe der beiden Anfangsvolumina bleibt konstant.' },
  temperature: { label: 'Temperatur', symbol: 'T', unit: 'K', min: 278, max: 323, step: 1, decimals: 0, initial: 298, hint: 'Absolute Temperatur in Kelvin.' },
  flowFactor: { label: 'Membran-Transportkoeffizient', symbol: 'k', unit: 'mL/(s·kPa)', min: 0.001, max: 0.02, step: 0.001, decimals: 3, initial: 0.005, hint: 'Didaktisch gewählter Wert für die Flussgeschwindigkeit.' },
} as const satisfies Record<keyof OsmosisParams, ParamSpec>;

export type OsmosisParamKey = keyof OsmosisParams;
export const OSMOSIS_PARAM_KEYS = Object.keys(PARAM_SPECS) as OsmosisParamKey[];

export const DEFAULT_OSMOSIS_PARAMS: OsmosisParams = {
  cLeft: PARAM_SPECS.cLeft.initial,
  cRight: PARAM_SPECS.cRight.initial,
  vLeft: PARAM_SPECS.vLeft.initial,
  vRight: PARAM_SPECS.vRight.initial,
  temperature: PARAM_SPECS.temperature.initial,
  flowFactor: PARAM_SPECS.flowFactor.initial,
};

export const OSMOSIS_DT = 0.002;
export const GAS_CONSTANT = 8.314462618;
const MIN_VOLUME = 1e-6;

export function clampOsmosisParams(p: OsmosisParams): OsmosisParams {
  const out = { ...p };
  for (const key of OSMOSIS_PARAM_KEYS) {
    const spec = PARAM_SPECS[key];
    const value = p[key];
    out[key] = Number.isFinite(value) ? Math.min(spec.max, Math.max(spec.min, value)) : spec.initial;
  }
  return out;
}

export function initialOsmosisState(p: OsmosisParams): OsmosisState {
  return { t: 0, leftVolume: p.vLeft };
}

export function totalOsmosisVolume(p: OsmosisParams): number {
  return p.vLeft + p.vRight;
}

/** Stoffmenge in mmol; mit c in mol/L und V in mL ist das Produkt numerisch mmol. */
export function leftAmount(p: OsmosisParams): number {
  return p.cLeft * p.vLeft;
}

export function rightAmount(p: OsmosisParams): number {
  return p.cRight * p.vRight;
}

export function osmoticPressure(concentration: number, temperature: number): number {
  return GAS_CONSTANT * temperature * concentration;
}

function boundedVolume(value: number, total: number): number {
  if (!Number.isFinite(value)) return total / 2;
  return Math.min(total - MIN_VOLUME, Math.max(MIN_VOLUME, value));
}

export interface OsmosisSnapshot {
  t: number;
  leftVolume: number;
  rightVolume: number;
  totalVolume: number;
  leftAmount: number;
  rightAmount: number;
  leftConcentration: number;
  rightConcentration: number;
  leftPressure: number;
  rightPressure: number;
  pressureDifference: number;
  /** Positiver Wert: Wasserfluss von rechts nach links, in mL/s. */
  flow: number;
}

export function osmosisSnapshot(state: OsmosisState, p: OsmosisParams): OsmosisSnapshot {
  const total = totalOsmosisVolume(p);
  const leftVolume = boundedVolume(state.leftVolume, total);
  const rightVolume = total - leftVolume;
  const nLeft = leftAmount(p);
  const nRight = rightAmount(p);
  const leftConcentration = nLeft / leftVolume;
  const rightConcentration = nRight / rightVolume;
  const leftPressure = osmoticPressure(leftConcentration, p.temperature);
  const rightPressure = osmoticPressure(rightConcentration, p.temperature);
  const pressureDifference = leftPressure - rightPressure;
  return {
    t: Number.isFinite(state.t) ? state.t : 0,
    leftVolume,
    rightVolume,
    totalVolume: total,
    leftAmount: nLeft,
    rightAmount: nRight,
    leftConcentration,
    rightConcentration,
    leftPressure,
    rightPressure,
    pressureDifference,
    flow: p.flowFactor * pressureDifference,
  };
}

function flowAtVolume(leftVolume: number, p: OsmosisParams): number {
  const total = totalOsmosisVolume(p);
  const vLeft = boundedVolume(leftVolume, total);
  const vRight = total - vLeft;
  const cLeft = leftAmount(p) / vLeft;
  const cRight = rightAmount(p) / vRight;
  return p.flowFactor * osmoticPressure(cLeft - cRight, p.temperature);
}

/** RK4 für das linke Volumen; das rechte Volumen ergibt sich aus der Erhaltung. */
export function rk4OsmosisStep(state: OsmosisState, p: OsmosisParams, dt: number): OsmosisState {
  if (!Number.isFinite(dt) || dt <= 0) return state;
  const total = totalOsmosisVolume(p);
  const v0 = boundedVolume(state.leftVolume, total);
  const k1 = flowAtVolume(v0, p);
  const k2 = flowAtVolume(v0 + (dt * k1) / 2, p);
  const k3 = flowAtVolume(v0 + (dt * k2) / 2, p);
  const k4 = flowAtVolume(v0 + dt * k3, p);
  const next = v0 + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  return {
    t: (Number.isFinite(state.t) ? state.t : 0) + dt,
    leftVolume: boundedVolume(Number.isFinite(next) ? next : v0, total),
  };
}

/** Analytisches Gleichgewicht bei cL = cR und konstanter Gesamtvolumen. */
export function equilibriumOsmosisVolume(p: OsmosisParams): number {
  const total = totalOsmosisVolume(p);
  const nLeft = leftAmount(p);
  const nRight = rightAmount(p);
  const sum = nLeft + nRight;
  if (!(sum > 0) || !Number.isFinite(sum)) return total / 2;
  return boundedVolume((total * nLeft) / sum, total);
}

const HISTORY_CAPACITY = 1600;
const SAMPLE_EVERY_STEPS = 50;

/** Rechenkern ohne React oder DOM; die Oberfläche liest nur Zustand und Verlauf. */
export class OsmosisEngine {
  revision = 0;
  private currentParams: OsmosisParams;
  private currentState: OsmosisState;
  private readonly ts = new Float64Array(HISTORY_CAPACITY);
  private readonly leftCs = new Float64Array(HISTORY_CAPACITY);
  private readonly rightCs = new Float64Array(HISTORY_CAPACITY);
  private head = 0;
  private count = 0;
  private stepCounter = 0;

  constructor(params: OsmosisParams) {
    this.currentParams = clampOsmosisParams(params);
    this.currentState = initialOsmosisState(this.currentParams);
    this.recordSample();
  }

  get params(): OsmosisParams {
    return this.currentParams;
  }

  get state(): OsmosisState {
    return this.currentState;
  }

  get snapshot(): OsmosisSnapshot {
    return osmosisSnapshot(this.currentState, this.currentParams);
  }

  get windowSeconds(): number {
    return HISTORY_CAPACITY * SAMPLE_EVERY_STEPS * OSMOSIS_DT;
  }

  setParams(params: OsmosisParams): void {
    this.currentParams = clampOsmosisParams(params);
    this.reset();
  }

  reset(): void {
    this.currentState = initialOsmosisState(this.currentParams);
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
      this.currentState = rk4OsmosisStep(this.currentState, this.currentParams, OSMOSIS_DT);
      this.stepCounter++;
      if (this.stepCounter % SAMPLE_EVERY_STEPS === 0) this.recordSample();
    }
    this.revision++;
  }

  forEachSample(callback: (t: number, left: number, right: number) => void): void {
    for (let i = 0; i < this.count; i++) {
      const j = (this.head + i) % HISTORY_CAPACITY;
      callback(this.ts[j], this.leftCs[j], this.rightCs[j]);
    }
  }

  private recordSample(): void {
    const snapshot = this.snapshot;
    const index = (this.head + this.count) % HISTORY_CAPACITY;
    if (this.count < HISTORY_CAPACITY) this.count++;
    else this.head = (this.head + 1) % HISTORY_CAPACITY;
    this.ts[index] = snapshot.t;
    this.leftCs[index] = snapshot.leftConcentration;
    this.rightCs[index] = snapshot.rightConcentration;
  }
}
