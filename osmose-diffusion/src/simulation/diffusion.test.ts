import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIFFUSION_PARAMS,
  BrownianSystem,
  DiffusionEngine,
  clampDiffusionParams,
} from './diffusion';

function meanSquareDisplacement(system: BrownianSystem): number {
  let sum = 0;
  for (let i = 0; i < system.count; i++) {
    const dx = system.x[i] - system.width / 2;
    const dy = system.y[i] - system.height / 2;
    sum += dx * dx + dy * dy;
  }
  return sum / system.count;
}

describe('Diffusion: Brownsche Bewegung', () => {
  it('enthält die Einstein-Relation ⟨r²⟩ = 4·D·t im statistischen Mittel', () => {
    const system = new BrownianSystem({ count: 2000, width: 1e6, height: 1e6, diffusion: 20, seed: 42, initial: 'center' });
    for (let i = 0; i < 100; i++) system.step(0.01);
    const measured = meanSquareDisplacement(system);
    const expected = 4 * 20 * 1;
    expect(Math.abs(measured - expected) / expected).toBeLessThan(0.25);
  });

  it('skaliert mit D und bleibt bei gleichem Seed reproduzierbar', () => {
    const options = { count: 100, width: 1e6, height: 1e6, seed: 7, initial: 'center' as const };
    const slow = new BrownianSystem({ ...options, diffusion: 10 });
    const fast = new BrownianSystem({ ...options, diffusion: 20 });
    const same = new BrownianSystem({ ...options, diffusion: 10 });
    for (let i = 0; i < 20; i++) {
      slow.step(0.01);
      fast.step(0.01);
      same.step(0.01);
    }
    expect(meanSquareDisplacement(fast) / meanSquareDisplacement(slow)).toBeCloseTo(2, 6);
    for (let i = 0; i < slow.count; i++) {
      expect(slow.x[i]).toBe(same.x[i]);
      expect(slow.y[i]).toBe(same.y[i]);
    }
  });

  it('bewegt sich bei D = 0 nicht', () => {
    const system = new BrownianSystem({ count: 20, width: 200, height: 100, diffusion: 0, seed: 3, initial: 'chambers', leftCount: 12 });
    const x = system.x[0];
    const y = system.y[0];
    system.step(1);
    expect(system.x[0]).toBe(x);
    expect(system.y[0]).toBe(y);
  });
});

describe('Diffusion: Erhaltungsgrößen und Eingaben', () => {
  it('erhält die Teilchenzahl und die Summe der Konzentrationen', () => {
    const engine = new DiffusionEngine(DEFAULT_DIFFUSION_PARAMS);
    engine.step(1000);
    const snapshot = engine.snapshot;
    expect(snapshot.totalCount).toBe(140);
    expect(snapshot.leftCount + snapshot.rightCount).toBe(140);
    expect(snapshot.leftConcentration + snapshot.rightConcentration).toBe(140);
  });

  it('begrenzt und rundet Eingaben sowie ersetzt ungültige Werte', () => {
    const p = clampDiffusionParams({ diffusion: NaN, leftCount: 12.6, rightCount: 999 });
    expect(p.diffusion).toBe(DEFAULT_DIFFUSION_PARAMS.diffusion);
    expect(p.leftCount).toBe(13);
    expect(p.rightCount).toBe(160);
    expect(clampDiffusionParams({ diffusion: -1, leftCount: -10, rightCount: -10 }).leftCount).toBe(0);
  });

  it('bleibt auch mit leeren Kammern endlich', () => {
    const engine = new DiffusionEngine({ diffusion: 500, leftCount: 0, rightCount: 0 });
    engine.step(100);
    expect(engine.snapshot.totalCount).toBe(0);
    expect(engine.snapshot.leftConcentration).toBe(0);
    expect(engine.snapshot.rightConcentration).toBe(0);
    expect(Number.isFinite(engine.snapshot.t)).toBe(true);
  });

  it('setzt mit demselben Seed reproduzierbar zurück', () => {
    const engine = new DiffusionEngine(DEFAULT_DIFFUSION_PARAMS);
    const first = engine.snapshot.leftCount;
    engine.step(100);
    engine.reset();
    expect(engine.snapshot.leftCount).toBe(first);
    expect(engine.snapshot.t).toBe(0);
  });
});
