import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OSMOSIS_PARAMS,
  OSMOSIS_DT,
  clampOsmosisParams,
  equilibriumOsmosisVolume,
  initialOsmosisState,
  osmoticPressure,
  osmosisSnapshot,
  rk4OsmosisStep,
  type OsmosisParams,
  type OsmosisState,
} from './osmosis';

function run(p: OsmosisParams, seconds: number): OsmosisState {
  let state = initialOsmosisState(p);
  const steps = Math.round(seconds / OSMOSIS_DT);
  for (let i = 0; i < steps; i++) state = rk4OsmosisStep(state, p, OSMOSIS_DT);
  return state;
}

describe('Osmose: physikalische Kontrollen', () => {
  it('van-’t-Hoff skaliert mit Konzentration und absoluter Temperatur', () => {
    const p = DEFAULT_OSMOSIS_PARAMS;
    const state = initialOsmosisState(p);
    const base = osmosisSnapshot(state, p).leftPressure;
    const warmer = osmosisSnapshot(state, { ...p, temperature: p.temperature * 2 }).leftPressure;
    const concentrated = osmosisSnapshot(state, { ...p, cLeft: p.cLeft * 2 }).leftPressure;
    expect(warmer).toBeCloseTo(base * 2, 8);
    expect(concentrated).toBeCloseTo(base * 2, 8);
    expect(osmoticPressure(0.1, 300)).toBeCloseTo(8.314462618 * 300 * 0.1, 8);
  });

  it('Wasser fließt zur Kammer mit höherem osmotischem Druck', () => {
    const p = { ...DEFAULT_OSMOSIS_PARAMS, cLeft: 0.2, cRight: 0.02 };
    const initial = initialOsmosisState(p);
    expect(osmosisSnapshot(initial, p).flow).toBeGreaterThan(0);
    expect(rk4OsmosisStep(initial, p, OSMOSIS_DT).leftVolume).toBeGreaterThan(p.vLeft);
    const reverse = { ...p, cLeft: 0.02, cRight: 0.2 };
    expect(osmosisSnapshot(initialOsmosisState(reverse), reverse).flow).toBeLessThan(0);
  });

  it('erhält Gesamtvolumen und beide Stoffmengen', () => {
    const p = { ...DEFAULT_OSMOSIS_PARAMS, flowFactor: 0.01 };
    const state = run(p, 20);
    const snapshot = osmosisSnapshot(state, p);
    expect(snapshot.totalVolume).toBeCloseTo(p.vLeft + p.vRight, 8);
    expect(snapshot.leftVolume + snapshot.rightVolume).toBeCloseTo(p.vLeft + p.vRight, 8);
    expect(snapshot.leftAmount).toBeCloseTo(p.cLeft * p.vLeft, 8);
    expect(snapshot.rightAmount).toBeCloseTo(p.cRight * p.vRight, 8);
  });

  it('bleibt bei gleichem Ausgangsdruck unverändert', () => {
    const p = { ...DEFAULT_OSMOSIS_PARAMS, cLeft: 0.1, cRight: 0.1, vLeft: 80, vRight: 120 };
    const state = run(p, 10);
    expect(state.leftVolume).toBe(p.vLeft);
    expect(osmosisSnapshot(state, p).flow).toBe(0);
  });

  it('konvergiert zum analytischen Gleichgewicht', () => {
    const p = { ...DEFAULT_OSMOSIS_PARAMS, cLeft: 0.12, cRight: 0.03, flowFactor: 0.01 };
    const state = run(p, 400);
    const snapshot = osmosisSnapshot(state, p);
    expect(Math.abs(state.leftVolume - equilibriumOsmosisVolume(p))).toBeLessThan(0.05);
    expect(Math.abs(snapshot.leftConcentration - snapshot.rightConcentration)).toBeLessThan(0.0001);
  });
});

describe('Osmose: Eingaben und Sonderfälle', () => {
  it('begrenzt Werte und ersetzt NaN beziehungsweise Infinity', () => {
    const p = clampOsmosisParams({ ...DEFAULT_OSMOSIS_PARAMS, cLeft: NaN, cRight: Infinity, vLeft: -5, vRight: 1e9, temperature: NaN, flowFactor: -1 });
    expect(p.cLeft).toBe(DEFAULT_OSMOSIS_PARAMS.cLeft);
    expect(p.cRight).toBe(DEFAULT_OSMOSIS_PARAMS.cRight);
    expect(p.vLeft).toBe(40);
    expect(p.vRight).toBe(160);
    expect(p.temperature).toBe(DEFAULT_OSMOSIS_PARAMS.temperature);
    expect(p.flowFactor).toBe(0.001);
  });

  it('bleibt in Extremfällen endlich und positiv', () => {
    for (const cLeft of [0.01, 0.5]) {
      for (const cRight of [0.01, 0.5]) {
        for (const flowFactor of [0.001, 0.02]) {
          const p = { ...DEFAULT_OSMOSIS_PARAMS, cLeft, cRight, vLeft: 40, vRight: 160, flowFactor };
          const snapshot = osmosisSnapshot(run(p, 2), p);
          expect(Number.isFinite(snapshot.leftVolume)).toBe(true);
          expect(Number.isFinite(snapshot.rightVolume)).toBe(true);
          expect(snapshot.leftVolume).toBeGreaterThan(0);
          expect(snapshot.rightVolume).toBeGreaterThan(0);
          expect(Number.isFinite(snapshot.flow)).toBe(true);
        }
      }
    }
  });
});
