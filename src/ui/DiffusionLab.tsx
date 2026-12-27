import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { FixedStepClock } from '../simulation/clock';
import {
  DEFAULT_DIFFUSION_PARAMS,
  DIFFUSION_DT,
  PARAM_SPECS,
  DiffusionEngine,
  clampDiffusionParams,
  type DiffusionParamKey,
  type DiffusionParams,
  type DiffusionSnapshot,
} from '../simulation/diffusion';
import { CanvasStage, type FrameInfo } from './CanvasStage';
import { formatNumber } from './format';
import { Badge, InfoSection } from './Info';
import { MetricRow } from './MetricRow';
import { NumberField } from './NumberField';
import { RangeInput, SliderField } from './SliderField';
import { createDirtyGuard, drawDiffusionChart, drawDiffusionScene } from './scenes';

const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
const MAIN_KEY: DiffusionParamKey = 'diffusion';
const OTHER_KEYS: DiffusionParamKey[] = ['leftCount', 'rightCount'];

function sameMeasurements(a: DiffusionSnapshot, b: DiffusionSnapshot): boolean {
  return a.t === b.t && a.leftCount === b.leftCount && a.rightCount === b.rightCount;
}

export default function DiffusionLab() {
  const [engine] = useState(() => new DiffusionEngine(DEFAULT_DIFFUSION_PARAMS));
  const [clock] = useState(() => new FixedStepClock(DIFFUSION_DT));
  const [sceneGuard] = useState(createDirtyGuard);
  const [chartGuard] = useState(createDirtyGuard);
  const [params, setParams] = useState<DiffusionParams>(DEFAULT_DIFFUSION_PARAMS);
  const [running, setRunning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [speed, setSpeed] = useState<number>(1);
  const [status, setStatus] = useState('');
  const [measurements, setMeasurements] = useState<DiffusionSnapshot>(() => engine.snapshot);
  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  const lastReadoutAt = useRef(0);

  const handleScene = useCallback((frame: FrameInfo) => {
    if (runningRef.current) engine.step(clock.advance(frame.dt, speedRef.current));
    if (sceneGuard(frame, engine.revision)) drawDiffusionScene(frame, engine);
    const now = performance.now();
    if (now - lastReadoutAt.current >= 100) {
      lastReadoutAt.current = now;
      const next = engine.snapshot;
      setMeasurements((previous) => (sameMeasurements(previous, next) ? previous : next));
    }
  }, [engine, clock, sceneGuard]);

  const handleChart = useCallback((frame: FrameInfo) => {
    if (chartGuard(frame, engine.revision)) drawDiffusionChart(frame, engine);
  }, [engine, chartGuard]);

  function setRunningState(next: boolean, message: string) {
    runningRef.current = next;
    setRunning(next);
    setStatus(message);
  }

  function toggle() {
    setRunningState(!running, running ? 'Diffusion pausiert.' : 'Diffusion gestartet.');
  }

  function reset() {
    engine.reset();
    clock.reset();
    setMeasurements(engine.snapshot);
    setRunningState(false, 'Diffusion zurückgesetzt.');
  }

  function restoreDefaults() {
    setParams(DEFAULT_DIFFUSION_PARAMS);
    engine.setParams(DEFAULT_DIFFUSION_PARAMS);
    clock.reset();
    setMeasurements(engine.snapshot);
    setRunningState(false, 'Diffusions-Standardwerte wiederhergestellt.');
  }

  function changeParam(key: DiffusionParamKey, value: number) {
    const next = clampDiffusionParams({ ...params, [key]: value });
    setParams(next);
    engine.setParams(next);
    clock.reset();
    setMeasurements(engine.snapshot);
  }

  function changeSpeed(value: number) {
    speedRef.current = value;
    setSpeed(value);
  }

  const snapshot = measurements;
  const empty = snapshot.totalCount === 0;
  const nearEquilibrium = empty || Math.abs(snapshot.leftCount - snapshot.rightCount) <= Math.max(2, snapshot.totalCount * 0.05);
  const netRight = snapshot.leftCount > snapshot.rightCount;
  const stateTitle = empty ? 'Keine Farbstoffteilchen' : nearEquilibrium ? 'Gleichverteilung angenähert' : netRight ? 'Farbstoff diffusiert nach rechts' : 'Farbstoff diffusiert nach links';
  const statePill = empty ? 'LEER' : nearEquilibrium ? 'IM MITTEL GLEICH' : 'DIFFUSION';
  const stateText = empty
    ? 'Es sind keine Farbstoffteilchen vorhanden. Erhöhe eine Startpunktzahl, um die Diffusion zu untersuchen.'
    : nearEquilibrium
      ? 'Die mittleren Konzentrationen sind nahezu gleich. Brownsche Bewegung und zufällige Schwankungen gehen weiter.'
      : netRight
        ? 'Links ist aktuell mehr Farbstoff. Im Mittel diffundiert er von der höheren zur niedrigeren Konzentration, also nach rechts.'
        : 'Rechts ist aktuell mehr Farbstoff. Im Mittel diffundiert er von der höheren zur niedrigeren Konzentration, also nach links.';
  const main = PARAM_SPECS[MAIN_KEY];
  const differenceFraction = snapshot.totalCount > 0 ? Math.abs(snapshot.leftCount - snapshot.rightCount) / snapshot.totalCount : 0;

  function slider(key: DiffusionParamKey) {
    const spec = PARAM_SPECS[key];
    return (
      <SliderField
        key={key}
        id={`diffusion-${key}`}
        label={spec.label}
        symbol={spec.symbol}
        unit={spec.unit}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        decimals={spec.decimals}
        hint={spec.hint}
        value={params[key]}
        onChange={(value) => changeParam(key, value)}
      />
    );
  }

  return (
    <>
      <div className="experiment-grid">
        <section className="panel viewer-card area-viewer" aria-labelledby="diffusion-viewer-title">
          <div className="panel-heading"><div className="panel-kicker">Simulationsansicht · Diffusion</div><h2 id="diffusion-viewer-title">Brownsche Bewegung und Konzentrationsausgleich</h2></div>
          <div className="stage-shell">
            <CanvasStage
              className="stage"
              label="Animation: Farbstoffteilchen bewegen sich zufällig in zwei Kammern. Die Membran ist für den Farbstoff permeabel; aktuelle Konzentrationen stehen im Messwertbereich."
              onFrame={handleScene}
            />
            <div className="stage-badge">t = {formatNumber(snapshot.t, 1)} s · cL = {formatNumber(snapshot.leftConcentration, 0)} mmol/L</div>
          </div>
          <div className="legend-row">
            <span><i className="legend-dot round" style={{ '--c': 'var(--mg-gold)' } as CSSProperties} aria-hidden="true" />Farbstoffteilchen</span>
            <span><i className="legend-line dashed" style={{ '--c': 'var(--mg-violet)' } as CSSProperties} aria-hidden="true" />für Farbstoff permeable Membran</span>
            <span>1 Punkt ≙ 1 mmol/L (didaktisch)</span>
          </div>
        </section>

        <section className="panel state-card area-state" aria-labelledby="diffusion-state-title">
          <div className="panel-kicker">Aktueller Zustand</div>
          <div className="state-title-row"><h2 id="diffusion-state-title">{stateTitle}</h2><span className={`status-pill status-${nearEquilibrium ? 'cool' : 'mid'}`}>{statePill}</span></div>
          <p className="state-explanation">{stateText}</p>
          <div className="state-stat"><span>Konzentrationsdifferenz</span><strong>{formatNumber(Math.abs(snapshot.difference), 0)} mmol/L</strong></div>
          <div className="state-track" aria-hidden="true"><span style={{ width: `${differenceFraction * 100}%` }} /></div>
          <div className="state-track-labels"><span>ungleich</span><span>im Mittel gleich</span></div>
        </section>

        <section className="panel metrics-card area-metrics" aria-labelledby="diffusion-metrics-title">
          <div className="panel-kicker">Messwerte</div><h2 id="diffusion-metrics-title" className="sr-only">Messwerte der Diffusion</h2>
          <ul className="metric-list">
            <MetricRow label="Zeit t" value={formatNumber(snapshot.t, 1)} unit="s" />
            <MetricRow label="Diffusionskoeffizient D" value={formatNumber(params.diffusion, 0)} unit="µm²/s" fraction={params.diffusion / PARAM_SPECS.diffusion.max} color="var(--mg-blue)" />
            <MetricRow label="Konzentration links cL" value={formatNumber(snapshot.leftConcentration, 0)} unit="mmol/L" fraction={snapshot.leftConcentration / Math.max(1, snapshot.totalCount)} color="var(--mg-teal)" />
            <MetricRow label="Konzentration rechts cR" value={formatNumber(snapshot.rightConcentration, 0)} unit="mmol/L" fraction={snapshot.rightConcentration / Math.max(1, snapshot.totalCount)} color="var(--mg-gold)" />
            <MetricRow label="Mittlere Konzentration" value={formatNumber(snapshot.meanConcentration, 1)} unit="mmol/L" />
            <MetricRow label="Differenz cL − cR" value={formatNumber(snapshot.difference, 0)} unit="mmol/L" fraction={differenceFraction} color="var(--mg-violet)" />
            <MetricRow label="Teilchen gesamt" value={formatNumber(snapshot.totalCount, 0)} unit="Punkte" />
          </ul>
          <p className="metrics-note">Einzelne Zählwerte schwanken zufällig. Die gestrichelte Mittellinie zeigt den erwarteten Gleichgewichtswert.</p>
        </section>

        <section className="panel chart-card area-chart" aria-labelledby="diffusion-chart-title">
          <div className="panel-kicker">Zeitverlauf</div><h2 id="diffusion-chart-title" className="sr-only">Konzentrationen im Zeitverlauf</h2>
          <div className="chart-wrap"><CanvasStage className="chart" label="Diagramm: Farbstoffkonzentration links und rechts in mmol/L über der Zeit; die violette Linie markiert den mittleren Gleichgewichtswert." onFrame={handleChart} /></div>
          <div className="legend-row">
            <span><i className="legend-line" style={{ '--c': 'var(--mg-teal)' } as CSSProperties} aria-hidden="true" />links cL</span>
            <span><i className="legend-line dashed" style={{ '--c': 'var(--mg-gold)' } as CSSProperties} aria-hidden="true" />rechts cR</span>
            <span><i className="legend-line dashed" style={{ '--c': 'var(--mg-violet)' } as CSSProperties} aria-hidden="true" />Mittlerer Gleichgewichtswert</span>
          </div>
        </section>

        <section className="panel control-panel area-control" aria-labelledby="diffusion-main-param-title">
          <div className="control-topline"><div><div className="panel-kicker">Experiment steuern</div><h2 id="diffusion-main-param-title">{main.label} ({main.symbol})</h2></div><NumberField display label={main.label} value={params[MAIN_KEY]} min={main.min} max={main.max} decimals={main.decimals} unit={main.unit} onCommit={(value) => changeParam(MAIN_KEY, value)} /></div>
          <div className="slider-wrap">
            <RangeInput id="diffusion-main-range" labelledBy="diffusion-main-param-title" min={main.min} max={main.max} step={main.step} decimals={main.decimals} unit={main.unit} value={params[MAIN_KEY]} onChange={(value) => changeParam(MAIN_KEY, value)} />
            <div className="range-labels" aria-hidden="true"><span>{formatNumber(main.min, 0)} · langsam</span><span>{formatNumber((main.min + main.max) / 2, 0)} {main.unit}</span><span>{formatNumber(main.max, 0)} · schnell</span></div>
          </div>
          <div className="param-grid"><div className="panel-kicker">Startverteilung</div>{OTHER_KEYS.map(slider)}</div>
          <div className="control-bottom">
            <div className="playback-buttons"><button type="button" className="primary-action" onClick={toggle}><span aria-hidden="true">{running ? '❚❚' : '▶'}</span> {running ? 'Pause' : 'Start'}</button><button type="button" className="secondary-action" onClick={reset}>Zurücksetzen</button><button type="button" className="secondary-action" onClick={restoreDefaults}>Standardwerte</button></div>
            <label className="speed-control">Animationsgeschwindigkeit<select value={speed} onChange={(event) => changeSpeed(Number(event.target.value))}>{SPEEDS.map((value) => <option key={value} value={value}>{formatNumber(value, value < 1 ? 2 : 0)}×</option>)}</select></label>
          </div>
          <p className="direction-hint"><span className="arrow" aria-hidden="true">↗</span>Jede Parameteränderung setzt die Simulation mit derselben Zufallsfolge neu zurück.</p>
        </section>
      </div>

      <div className="science-grid">
        <section aria-labelledby="diffusion-science-title">
          <div className="section-heading"><div className="eyebrow"><span>02</span> Hintergrundwissen</div><h2 id="diffusion-science-title">Warum verteilt sich der Farbstoff?</h2></div>
          <div className="info-grid">
            <InfoSection title="Worum geht es?" defaultOpen><p>Diffusion entsteht durch zufällige Teilchenbewegung. Im Mittel wandert Farbstoff von einer höheren zu einer niedrigeren Konzentration; die Membran ist für diesen Farbstoff permeabel. Beobachte die bewegten Punkte und die Zählwerte.</p></InfoSection>
            <InfoSection title="Variablen"><ul className="plain-list">{[MAIN_KEY, ...OTHER_KEYS].map((key) => <li key={key}><strong>{PARAM_SPECS[key].symbol} – {PARAM_SPECS[key].label}</strong> in {PARAM_SPECS[key].unit}: {PARAM_SPECS[key].hint}</li>)}</ul></InfoSection>
            <InfoSection title="Gleichungen und Verfahren">
              <p><code className="eq">Δx = √(2·D·Δt)·N(0,1)</code> <Badge kind="annahme" /> je Achse (Euler–Maruyama).</p>
              <p><code className="eq">⟨r²⟩ = 4·D·t</code> <Badge kind="annahme" /> in 2D und ohne Wandreflexion.</p>
              <p><code className="eq">c ∝ N/A</code> <Badge kind="didaktik" />; hier sind die Kammern gleich groß.</p>
              <p>Fester Zeitschritt Δt = 0,005 s <Badge kind="naeherung" />; fester Seed für reproduzierbare Läufe.</p>
            </InfoSection>
            <InfoSection title="Was zeigen die Messwerte?"><p>Die Kurven zeigen die momentanen Zählwerte in beiden Kammern. Sie schwanken um den mittleren Gleichgewichtswert; eine einzelne Momentaufnahme beweist noch kein endgültiges Gleichgewicht.</p></InfoSection>
            <InfoSection title="Modellgrenzen"><p>Zweidimensionale, nicht wechselwirkende Teilchen und reflektierende Außenwände sind Idealisierungen <Badge kind="annahme" />. Die Einstein-Relation gilt hier nur vor dem Einfluss der Wände. Die Zuordnung 1 Punkt ≙ 1 mmol/L und die Größen sind didaktisch <Badge kind="didaktik" />.</p></InfoSection>
            <InfoSection title="Experimente"><ol className="plain-list"><li>Verändere nur D. Stelle eine Vermutung zur Geschwindigkeit auf und prüfe sie an der Kurve.</li><li>Setze links und rechts gleich viele Startpunkte. Beobachte zufällige Bewegung ohne systematischen Nettotransport.</li><li>Setze rechts auf 0. Verfolge den Konzentrationsausgleich und die konstante Teilchenzahl.</li></ol></InfoSection>
          </div>
        </section>
        <aside className="panel source-card" aria-labelledby="diffusion-sources-title"><div className="panel-kicker">Wissenschaftliche Basis</div><h3 id="diffusion-sources-title">Quellen &amp; Referenzen</h3><ol><li><strong>Einstein–Smoluchowski-Relation</strong><span>Standardlehrbuchwissen für Brownsche Bewegung; die 2D-Grenze ist im Modell genannt.</span></li><li><strong>Seed und Teilchenmodell</strong><span>Reproduzierbarer Zufall, reflektierende Wände und didaktische Punkt-Zuordnung.</span></li></ol><p className="source-caution">Die gezeichneten Punkte sind eine Lernhilfe, keine reale molare Teilchenzahl.</p></aside>
      </div>
      <div className="sr-only" role="status" aria-live="polite">{status}</div>
    </>
  );
}
