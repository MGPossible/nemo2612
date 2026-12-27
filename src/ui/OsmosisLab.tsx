import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { FixedStepClock } from '../simulation/clock';
import {
  DEFAULT_OSMOSIS_PARAMS,
  OSMOSIS_DT,
  PARAM_SPECS,
  OsmosisEngine,
  clampOsmosisParams,
  equilibriumOsmosisVolume,
  type OsmosisParamKey,
  type OsmosisParams,
  type OsmosisSnapshot,
} from '../simulation/osmosis';
import { CanvasStage, type FrameInfo } from './CanvasStage';
import { formatNumber } from './format';
import { Badge, InfoSection } from './Info';
import { MetricRow } from './MetricRow';
import { NumberField } from './NumberField';
import { RangeInput, SliderField } from './SliderField';
import { createDirtyGuard, drawOsmosisChart, drawOsmosisScene } from './scenes';

const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
const MAIN_KEY: OsmosisParamKey = 'flowFactor';
const OTHER_KEYS: OsmosisParamKey[] = ['cLeft', 'cRight', 'vLeft', 'vRight', 'temperature'];

function sameMeasurements(a: OsmosisSnapshot, b: OsmosisSnapshot): boolean {
  return a.t === b.t && a.leftVolume === b.leftVolume && a.rightVolume === b.rightVolume && a.flow === b.flow && a.leftConcentration === b.leftConcentration && a.rightConcentration === b.rightConcentration;
}

export default function OsmosisLab() {
  const [engine] = useState(() => new OsmosisEngine(DEFAULT_OSMOSIS_PARAMS));
  const [clock] = useState(() => new FixedStepClock(OSMOSIS_DT));
  const [sceneGuard] = useState(createDirtyGuard);
  const [chartGuard] = useState(createDirtyGuard);
  const [params, setParams] = useState<OsmosisParams>(DEFAULT_OSMOSIS_PARAMS);
  const [running, setRunning] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [speed, setSpeed] = useState<number>(1);
  const [status, setStatus] = useState('');
  const [measurements, setMeasurements] = useState<OsmosisSnapshot>(() => engine.snapshot);
  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  const lastReadoutAt = useRef(0);

  const handleScene = useCallback((frame: FrameInfo) => {
    if (runningRef.current) engine.step(clock.advance(frame.dt, speedRef.current));
    if (sceneGuard(frame, engine.revision)) drawOsmosisScene(frame, engine);
    const now = performance.now();
    if (now - lastReadoutAt.current >= 100) {
      lastReadoutAt.current = now;
      const next = engine.snapshot;
      setMeasurements((previous) => (sameMeasurements(previous, next) ? previous : next));
    }
  }, [engine, clock, sceneGuard]);

  const handleChart = useCallback((frame: FrameInfo) => {
    if (chartGuard(frame, engine.revision)) drawOsmosisChart(frame, engine);
  }, [engine, chartGuard]);

  function setRunningState(next: boolean, message: string) {
    runningRef.current = next;
    setRunning(next);
    setStatus(message);
  }

  function toggle() {
    setRunningState(!running, running ? 'Osmose pausiert.' : 'Osmose gestartet.');
  }

  function reset() {
    engine.reset();
    clock.reset();
    setMeasurements(engine.snapshot);
    setRunningState(false, 'Osmose zurückgesetzt.');
  }

  function restoreDefaults() {
    setParams(DEFAULT_OSMOSIS_PARAMS);
    engine.setParams(DEFAULT_OSMOSIS_PARAMS);
    clock.reset();
    setMeasurements(engine.snapshot);
    setRunningState(false, 'Osmose-Standardwerte wiederhergestellt.');
  }

  function changeParam(key: OsmosisParamKey, value: number) {
    const next = clampOsmosisParams({ ...params, [key]: value });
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
  const nearEquilibrium = Math.abs(snapshot.pressureDifference) <= 0.05;
  const flowLeft = snapshot.flow > 0;
  const stateTitle = nearEquilibrium ? 'Osmotisches Gleichgewicht' : flowLeft ? 'Wasserfluss nach links' : 'Wasserfluss nach rechts';
  const statePill = nearEquilibrium ? 'GLEICHGEWICHT' : 'NETTOFLUSS';
  const stateText = nearEquilibrium
    ? 'Die osmotischen Drücke sind nahezu gleich. Es gibt keinen messbaren Nettowasserfluss; die Teilchenbewegung geht weiter.'
    : flowLeft
      ? 'Die linke Kammer hat den höheren osmotischen Druck. Wasser fließt aus der rechten in die linke Kammer.'
      : 'Die rechte Kammer hat den höheren osmotischen Druck. Wasser fließt aus der linken in die rechte Kammer.';
  const equilibriumVolume = equilibriumOsmosisVolume(params);
  const main = PARAM_SPECS[MAIN_KEY];
  const volumeFraction = snapshot.totalVolume > 0 ? snapshot.leftVolume / snapshot.totalVolume : 0;

  function slider(key: OsmosisParamKey) {
    const spec = PARAM_SPECS[key];
    return (
      <SliderField
        key={key}
        id={`osmose-${key}`}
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
        <section className="panel viewer-card area-viewer" aria-labelledby="osmose-viewer-title">
          <div className="panel-heading">
            <div className="panel-kicker">Simulationsansicht · Osmose</div>
            <h2 id="osmose-viewer-title">Wasser durch eine halb permeable Membran</h2>
          </div>
          <div className="stage-shell">
            <CanvasStage
              className="stage"
              label="Animation: Zwei Kammern mit Wasser und gelöstem Stoff. Wasserpunkte wandern entsprechend dem Nettowasserfluss durch die Membran; Messwerte stehen im Textbereich."
              onFrame={handleScene}
            />
            <div className="stage-badge">t = {formatNumber(snapshot.t, 1)} s · ΔΠ = {formatNumber(snapshot.pressureDifference, 1)} kPa</div>
          </div>
          <div className="legend-row">
            <span><i className="legend-dot round" style={{ '--c': 'var(--mg-teal)' } as CSSProperties} aria-hidden="true" />Wasser (schematisch)</span>
            <span><i className="legend-dot" style={{ '--c': 'var(--mg-gold)' } as CSSProperties} aria-hidden="true" />gelöster Stoff</span>
            <span><i className="legend-line dashed" style={{ '--c': 'var(--mg-violet)' } as CSSProperties} aria-hidden="true" />halb permeable Membran</span>
          </div>
        </section>

        <section className="panel state-card area-state" aria-labelledby="osmose-state-title">
          <div className="panel-kicker">Aktueller Zustand</div>
          <div className="state-title-row">
            <h2 id="osmose-state-title">{stateTitle}</h2>
            <span className={`status-pill status-${nearEquilibrium ? 'cool' : 'mid'}`}>{statePill}</span>
          </div>
          <p className="state-explanation">{stateText}</p>
          <div className="state-stat"><span>Volumen links</span><strong>{formatNumber(snapshot.leftVolume, 1)} mL</strong></div>
          <div className="state-track" aria-hidden="true"><span style={{ width: `${volumeFraction * 100}%` }} /></div>
          <div className="state-track-labels"><span>links</span><span>Gesamt: {formatNumber(snapshot.totalVolume, 0)} mL</span></div>
        </section>

        <section className="panel metrics-card area-metrics" aria-labelledby="osmose-metrics-title">
          <div className="panel-kicker">Messwerte</div>
          <h2 id="osmose-metrics-title" className="sr-only">Messwerte der Osmose</h2>
          <ul className="metric-list">
            <MetricRow label="Zeit t" value={formatNumber(snapshot.t, 1)} unit="s" />
            <MetricRow label="Konzentration links cL" value={formatNumber(snapshot.leftConcentration, 3)} unit="mol/L" fraction={snapshot.leftConcentration / PARAM_SPECS.cLeft.max} color="var(--mg-teal)" />
            <MetricRow label="Konzentration rechts cR" value={formatNumber(snapshot.rightConcentration, 3)} unit="mol/L" fraction={snapshot.rightConcentration / PARAM_SPECS.cRight.max} color="var(--mg-gold)" />
            <MetricRow label="Osmotischer Druck ΠL" value={formatNumber(snapshot.leftPressure, 1)} unit="kPa" fraction={snapshot.leftPressure / Math.max(1, snapshot.leftPressure, snapshot.rightPressure)} color="var(--mg-teal)" />
            <MetricRow label="Osmotischer Druck ΠR" value={formatNumber(snapshot.rightPressure, 1)} unit="kPa" fraction={snapshot.rightPressure / Math.max(1, snapshot.leftPressure, snapshot.rightPressure)} color="var(--mg-gold)" />
            <MetricRow label="Netto-Wasserfluss q" value={formatNumber(snapshot.flow, 3)} unit="mL/s" fraction={Math.min(1, Math.abs(snapshot.flow) / 0.5)} color="var(--mg-blue)" />
            <MetricRow label="Gleichgewichts-VL" value={formatNumber(equilibriumVolume, 1)} unit="mL" />
          </ul>
          <p className="metrics-note">Positives q bedeutet Wasserfluss von rechts nach links. Die Balken sind nur eine Orientierung; die Zahlen sind maßgeblich.</p>
        </section>

        <section className="panel chart-card area-chart" aria-labelledby="osmose-chart-title">
          <div className="panel-kicker">Zeitverlauf</div>
          <h2 id="osmose-chart-title" className="sr-only">Konzentrationen im Zeitverlauf</h2>
          <div className="chart-wrap"><CanvasStage className="chart" label="Diagramm: Konzentration links und rechts in mol/L über der Zeit; die gestrichelte violette Linie markiert das Gleichgewicht." onFrame={handleChart} /></div>
          <div className="legend-row">
            <span><i className="legend-line" style={{ '--c': 'var(--mg-teal)' } as CSSProperties} aria-hidden="true" />links cL</span>
            <span><i className="legend-line dashed" style={{ '--c': 'var(--mg-gold)' } as CSSProperties} aria-hidden="true" />rechts cR</span>
            <span><i className="legend-line dashed" style={{ '--c': 'var(--mg-violet)' } as CSSProperties} aria-hidden="true" />Gleichgewicht</span>
          </div>
        </section>

        <section className="panel control-panel area-control" aria-labelledby="osmose-main-param-title">
          <div className="control-topline">
            <div><div className="panel-kicker">Experiment steuern</div><h2 id="osmose-main-param-title">{main.label} ({main.symbol})</h2></div>
            <NumberField display label={main.label} value={params[MAIN_KEY]} min={main.min} max={main.max} decimals={main.decimals} unit={main.unit} onCommit={(value) => changeParam(MAIN_KEY, value)} />
          </div>
          <div className="slider-wrap">
            <RangeInput id="osmose-main-range" labelledBy="osmose-main-param-title" min={main.min} max={main.max} step={main.step} decimals={main.decimals} unit={main.unit} value={params[MAIN_KEY]} onChange={(value) => changeParam(MAIN_KEY, value)} />
            <div className="range-labels" aria-hidden="true"><span>{formatNumber(main.min, main.decimals)} · langsam</span><span>{formatNumber((main.min + main.max) / 2, main.decimals)} {main.unit}</span><span>{formatNumber(main.max, main.decimals)} · schnell</span></div>
          </div>
          <div className="param-grid"><div className="panel-kicker">Weitere Parameter</div>{OTHER_KEYS.map(slider)}</div>
          <div className="control-bottom">
            <div className="playback-buttons">
              <button type="button" className="primary-action" onClick={toggle}><span aria-hidden="true">{running ? '❚❚' : '▶'}</span> {running ? 'Pause' : 'Start'}</button>
              <button type="button" className="secondary-action" onClick={reset}>Zurücksetzen</button>
              <button type="button" className="secondary-action" onClick={restoreDefaults}>Standardwerte</button>
            </div>
            <label className="speed-control">Animationsgeschwindigkeit
              <select value={speed} onChange={(event) => changeSpeed(Number(event.target.value))}>{SPEEDS.map((value) => <option key={value} value={value}>{formatNumber(value, value < 1 ? 2 : 0)}×</option>)}</select>
            </label>
          </div>
          <p className="direction-hint"><span className="arrow" aria-hidden="true">↗</span>Jede Parameteränderung setzt die Simulation zurück. Läuft sie, startet sie mit den neuen Werten weiter.</p>
        </section>
      </div>

      <div className="science-grid">
        <section aria-labelledby="osmose-science-title">
          <div className="section-heading"><div className="eyebrow"><span>02</span> Hintergrundwissen</div><h2 id="osmose-science-title">Warum wandert Wasser?</h2></div>
          <div className="info-grid">
            <InfoSection title="Worum geht es?" defaultOpen><p>Osmose ist der Netto-Wasserfluss durch eine halb permeable Membran. Der gelöste Stoff bleibt in seinen Kammer; Wasser bewegt sich zur Seite mit dem höheren osmotischen Druck. Verändere einen Parameter und beobachte Richtung und Volumen.</p></InfoSection>
            <InfoSection title="Variablen"><ul className="plain-list">{[MAIN_KEY, ...OTHER_KEYS].map((key) => <li key={key}><strong>{PARAM_SPECS[key].symbol} – {PARAM_SPECS[key].label}</strong> in {PARAM_SPECS[key].unit}: {PARAM_SPECS[key].hint}</li>)}</ul></InfoSection>
            <InfoSection title="Gleichungen und Verfahren">
              <p><code className="eq">Π = i·c·R·T</code> <Badge kind="annahme" /> für ideale, verdünnte Lösungen mit i = 1.</p>
              <p><code className="eq">q = k·(ΠL − ΠR)</code> <Badge kind="didaktik" />; positives q fließt von rechts nach links.</p>
              <p><code className="eq">VL + VR = konstant</code> <Badge kind="annahme" /> und <code className="eq">c = n/V</code>.</p>
              <p>Rechenmethode: RK4 mit festem Δt = 0,002 s <Badge kind="naeherung" />.</p>
            </InfoSection>
            <InfoSection title="Was zeigen die Messwerte?"><p>Steigt ΠL über ΠR, wächst VL. Bei gleichem osmotischen Druck ist das osmotische Gleichgewicht erreicht. Die Kurven zeigen die Konzentrationen, nicht die Zahl der gezeichneten Wasserpunkte.</p></InfoSection>
            <InfoSection title="Modellgrenzen"><p>Ideale verdünnte Lösung und i = 1 sind Annahmen <Badge kind="annahme" />. Der Transportkoeffizient k ist didaktisch gewählt, nicht gemessen. Es gibt keinen Zellkern, keine Zellwand und kein Lysis- oder Plasmolysemodell; Größen und Punktzahlen sind schematisch <Badge kind="didaktik" />.</p></InfoSection>
            <InfoSection title="Experimente"><ol className="plain-list"><li>Erhöhe nur cL. Stelle eine Vermutung zum Wasserfluss auf und prüfe Richtung sowie Volumen.</li><li>Erhöhe T bei sonst gleichen Werten. Vergleiche ΠL, ΠR und q.</li><li>Setze cL = cR. Beobachte den Grenzfall ohne Nettowasserfluss.</li></ol></InfoSection>
          </div>
        </section>
        <aside className="panel source-card" aria-labelledby="osmose-sources-title"><div className="panel-kicker">Wissenschaftliche Basis</div><h3 id="osmose-sources-title">Quellen &amp; Referenzen</h3><ol><li><strong>Van-’t-Hoff’sches Gesetz</strong><span>Standardlehrbuchwissen für ideale verdünnte Lösungen; keine individuelle Parameterquelle.</span></li><li><strong>Modellannahmen</strong><span>Konstante Stoffmengen, konstante Gesamtvolumen und didaktisch gewählter Transportkoeffizient.</span></li></ol><p className="source-caution">Die Simulation beschreibt ein idealisiertes Zweikammermodell, nicht das Verhalten einer realen biologischen Zelle.</p></aside>
      </div>
      <div className="sr-only" role="status" aria-live="polite">{status}</div>
    </>
  );
}
