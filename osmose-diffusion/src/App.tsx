import { useState } from 'react';
import { LAB_NAME, SIM_TITLE } from './meta';
import { Logo } from './ui/Logo';
import OsmosisLab from './ui/OsmosisLab';
import DiffusionLab from './ui/DiffusionLab';

type Mode = 'osmose' | 'diffusion';

export default function App() {
  const [mode, setMode] = useState<Mode>('osmose');
  const isOsmosis = mode === 'osmose';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark"><Logo size={45} /></div>
          <div><div className="brand-name">{LAB_NAME}</div><div className="brand-subtitle">{SIM_TITLE}</div></div>
        </div>
        <div className="topbar-chip"><span className="live-dot" aria-hidden="true" />Interaktives Experiment</div>
      </header>

      <main className="page-content">
        <section className="intro-row" aria-labelledby="hero-title">
          <div>
            <h1 id="hero-title">Zwei Kammern.<br /><em>Zwei Transportprozesse.</em></h1>
            <p className="intro-copy">Untersuche Osmose und Diffusion getrennt: Wie wandert Wasser durch eine halb permeable Membran, und wie verteilt sich ein Farbstoff durch zufällige Bewegung? Wähle ein Experiment und verändere die Bedingungen.</p>
          </div>
          <div className="conditions-card">
            <div className="panel-kicker">Versuchsbedingungen</div>
            <dl className="conditions-grid">
              <div><dt>Aktives Experiment</dt><dd>{isOsmosis ? 'Osmose' : 'Diffusion'}</dd></div>
              <div><dt>Verfahren</dt><dd>{isOsmosis ? 'RK4 · Δt 2 ms' : 'Euler–Maruyama · Δt 5 ms'}</dd></div>
              <div><dt>Niveau</dt><dd>Sekundarstufe II</dd></div>
            </dl>
          </div>
        </section>

        <div className="mode-switch" role="group" aria-label="Experiment wählen">
          <button type="button" className={`mode-button${isOsmosis ? ' active' : ''}`} aria-pressed={isOsmosis} onClick={() => setMode('osmose')}>
            <strong>Osmose</strong><span>Wasserfluss · halb permeable Membran</span>
          </button>
          <button type="button" className={`mode-button${!isOsmosis ? ' active' : ''}`} aria-pressed={!isOsmosis} onClick={() => setMode('diffusion')}>
            <strong>Diffusion</strong><span>Brownsche Bewegung · Farbstoff</span>
          </button>
        </div>

        {isOsmosis ? <OsmosisLab /> : <DiffusionLab />}

        <footer className="footer"><span>{LAB_NAME.toUpperCase()}</span><span>LERNSIMULATION · OHNE KONTEN, TRACKING UND COOKIES</span></footer>
      </main>
    </div>
  );
}
