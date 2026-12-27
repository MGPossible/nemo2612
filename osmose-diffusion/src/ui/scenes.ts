import type { FrameInfo } from './CanvasStage';
import type { OsmosisEngine } from '../simulation/osmosis';
import type { DiffusionEngine } from '../simulation/diffusion';
import { DOMAIN_HEIGHT, DOMAIN_WIDTH } from '../simulation/diffusion';
import { formatNumber } from './format';

/** Liefert true, wenn Daten oder Canvasgröße geändert wurden. */
export function createDirtyGuard() {
  let revision = -1;
  let width = 0;
  let height = 0;
  return (f: FrameInfo, currentRevision: number): boolean => {
    const dirty = currentRevision !== revision || f.width !== width || f.height !== height;
    revision = currentRevision;
    width = f.width;
    height = f.height;
    return dirty;
  };
}

function hash01(n: number): number {
  const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Zwei Kammern; Wasserpunkte und Solute-Punkte sind ausdrücklich schematisch. */
export function drawOsmosisScene(f: FrameInfo, engine: OsmosisEngine): void {
  const { ctx, width: w, height: h, theme } = f;
  const snapshot = engine.snapshot;
  ctx.clearRect(0, 0, w, h);

  const outer = Math.max(12, w * 0.035);
  const gap = Math.max(14, Math.min(24, w * 0.035));
  const chamberW = Math.max(30, (w - 2 * outer - gap) / 2);
  const chamberH = Math.max(80, h * 0.58);
  const top = Math.max(24, (h - chamberH) / 2);
  const leftX = outer;
  const rightX = outer + chamberW + gap;
  const membraneX = leftX + chamberW + gap / 2;
  const halfTotal = Math.max(1, snapshot.totalVolume / 2);

  const chambers = [
    { x: leftX, volume: snapshot.leftVolume, amount: snapshot.leftAmount, side: 0 },
    { x: rightX, volume: snapshot.rightVolume, amount: snapshot.rightAmount, side: 1 },
  ];

  for (const chamber of chambers) {
    const fillH = chamberH * Math.min(1, Math.max(0, chamber.volume / halfTotal));
    const liquidY = top + chamberH - fillH;
    ctx.fillStyle = theme.surface;
    ctx.fillRect(chamber.x, top, chamberW, chamberH);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = theme.blue;
    ctx.fillRect(chamber.x, liquidY, chamberW, fillH);
    ctx.globalAlpha = 1;

    // Feste Solute-Menge: die Punkte bleiben in ihrer Kammer und werden nicht durch die Membran gezeichnet.
    const soluteCount = Math.max(1, Math.round(chamber.amount / 5));
    ctx.fillStyle = theme.gold;
    for (let i = 0; i < soluteCount; i++) {
      const fx = hash01(i + chamber.side * 101);
      const fy = hash01(i + chamber.side * 101 + 31);
      const x = chamber.x + 5 + fx * Math.max(1, chamberW - 10);
      const y = liquidY + fillH * (0.12 + fy * 0.76);
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }

    // Wasserpunkte jiggeln innerhalb der Flüssigkeit; bei Pause steht die Simulationszeit still.
    ctx.fillStyle = theme.teal;
    for (let i = 0; i < 14; i++) {
      const fx = hash01(i + chamber.side * 201 + 7);
      const fy = hash01(i + chamber.side * 201 + 77);
      const jiggleX = Math.sin(snapshot.t * 1.7 + i) * 1.5;
      const jiggleY = Math.cos(snapshot.t * 1.3 + i) * 1.5;
      const x = Math.min(chamber.x + chamberW - 3, Math.max(chamber.x + 3, chamber.x + 4 + fx * (chamberW - 8) + jiggleX));
      const y = Math.min(top + chamberH - 3, Math.max(liquidY + 3, liquidY + 3 + fy * Math.max(1, fillH - 6) + jiggleY));
      circle(ctx, x, y, 2.2);
    }
  }

  // Sichtbarer Netto-Wasserfluss als wandernde Punkte, nicht nur als Pfeil.
  if (Math.abs(snapshot.flow) > 1e-8) {
    const direction = snapshot.flow > 0 ? 1 : -1;
    const travel = chamberW * 0.45 + gap + 20;
    const cycles = Math.min(0.9, 0.08 + Math.abs(snapshot.flow) * 0.12);
    ctx.fillStyle = theme.teal;
    for (let i = 0; i < 6; i++) {
      const cycle = ((snapshot.t * cycles + i / 6) % 1 + 1) % 1;
      const x = direction > 0 ? membraneX + gap / 2 + 8 - cycle * travel : membraneX - gap / 2 - 8 + cycle * travel;
      const y = top + chamberH * (0.25 + 0.5 * hash01(i + 500));
      circle(ctx, x, y, 2.8);
    }
  }

  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 1.5;
  for (const chamber of chambers) ctx.strokeRect(chamber.x, top, chamberW, chamberH);
  ctx.strokeStyle = theme.violet;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(membraneX, top - 7);
  ctx.lineTo(membraneX, top + chamberH + 7);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = theme.muted;
  ctx.font = `12px ${theme.fontMono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('links', leftX + chamberW / 2, top + 7);
  ctx.fillText('rechts', rightX + chamberW / 2, top + 7);
  ctx.fillText('Membran', membraneX, Math.max(3, top - 21));
  ctx.fillText(`${formatNumber(snapshot.leftVolume, 0)} mL`, leftX + chamberW / 2, top + chamberH - 20);
  ctx.fillText(`${formatNumber(snapshot.rightVolume, 0)} mL`, rightX + chamberW / 2, top + chamberH - 20);
  ctx.fillText('Füllstand und Punkte schematisch', w / 2, h - 17);
  ctx.textAlign = 'left';
}

/** Farbstoffteilchen in einem 200 × 100 µm langen, zweiteiligen Bereich. */
export function drawDiffusionScene(f: FrameInfo, engine: DiffusionEngine): void {
  const { ctx, width: w, height: h, theme } = f;
  ctx.clearRect(0, 0, w, h);
  const outer = Math.max(12, w * 0.035);
  const top = 25;
  const domainW = w - 2 * outer;
  const domainH = h - 65;
  if (domainW < 30 || domainH < 40) return;
  const scaleX = domainW / DOMAIN_WIDTH;
  const scaleY = domainH / DOMAIN_HEIGHT;
  const membraneX = outer + domainW / 2;

  ctx.fillStyle = theme.surface;
  ctx.fillRect(outer, top, domainW, domainH);
  ctx.save();
  ctx.beginPath();
  ctx.rect(outer, top, domainW, domainH);
  ctx.clip();
  const particles = engine.particleSystem;
  const radius = Math.max(2, Math.min(4, domainW / 90));
  ctx.fillStyle = theme.gold;
  for (let i = 0; i < particles.count; i++) {
    circle(ctx, outer + particles.x[i] * scaleX, top + particles.y[i] * scaleY, radius);
  }
  ctx.restore();

  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(outer, top, domainW, domainH);
  ctx.strokeStyle = theme.violet;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(membraneX, top);
  ctx.lineTo(membraneX, top + domainH);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = theme.muted;
  ctx.font = `12px ${theme.fontMono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('links', outer + domainW / 4, top + 7);
  ctx.fillText('rechts', outer + domainW * 0.75, top + 7);
  ctx.fillText('Membran permeabel', membraneX, Math.max(3, top - 21));
  ctx.fillText('200 µm × 100 µm · Punkte schematisch', w / 2, h - 17);
  ctx.textAlign = 'left';
}

interface ChartOptions {
  windowSeconds: number;
  currentTime: number;
  maxY: number;
  equilibrium: number;
  unit: string;
  decimals: number;
  forEachSample: (callback: (t: number, left: number, right: number) => void) => void;
}

function drawConcentrationChart(f: FrameInfo, options: ChartOptions): void {
  const { ctx, width: w, height: h, theme } = f;
  ctx.clearRect(0, 0, w, h);
  const padL = w < 420 ? 42 : 54;
  const padR = 14;
  const padT = 25;
  const padB = 32;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  if (pw < 40 || ph < 40) return;
  const tEnd = Math.max(options.currentTime, options.windowSeconds);
  const tStart = tEnd - options.windowSeconds;
  const maxY = Math.max(0.001, options.maxY);
  const X = (t: number) => padL + ((t - tStart) / options.windowSeconds) * pw;
  const Y = (value: number) => padT + (1 - value / maxY) * ph;

  ctx.font = `12px ${theme.fontMono}`;
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const value = (maxY * i) / 4;
    const y = Y(value);
    ctx.strokeStyle = i === 0 ? theme.lineStrong : theme.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + pw, y);
    ctx.stroke();
    ctx.fillText(formatNumber(value, options.decimals), padL - 8, y);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= 4; i++) {
    const t = tStart + (options.windowSeconds * i) / 4;
    const x = X(t);
    ctx.strokeStyle = theme.line;
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + ph);
    ctx.stroke();
    ctx.fillText(formatNumber(t, 0), x, padT + ph + 8);
  }
  ctx.textAlign = 'left';
  ctx.fillText(options.unit, 6, 2);
  ctx.textAlign = 'right';
  ctx.fillText('t in s', w - padR, 2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, pw, ph);
  ctx.clip();

  ctx.strokeStyle = theme.violet;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(padL, Y(options.equilibrium));
  ctx.lineTo(padL + pw, Y(options.equilibrium));
  ctx.stroke();
  ctx.setLineDash([]);

  const drawSeries = (side: 0 | 1, color: string, dash: number[]): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = side === 0 ? 2.5 : 2;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    options.forEachSample((t, left, right) => {
      if (t < tStart) return;
      const value = side === 0 ? left : right;
      if (!started) {
        ctx.moveTo(X(t), Y(value));
        started = true;
      } else ctx.lineTo(X(t), Y(value));
    });
    ctx.stroke();
  };
  drawSeries(0, theme.teal, []);
  drawSeries(1, theme.gold, [7, 5]);
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawOsmosisChart(f: FrameInfo, engine: OsmosisEngine): void {
  const snapshot = engine.snapshot;
  const equilibrium = (snapshot.leftAmount + snapshot.rightAmount) / Math.max(1, snapshot.totalVolume);
  const maxY = Math.max(0.2, snapshot.leftConcentration, snapshot.rightConcentration, equilibrium) * 1.15;
  drawConcentrationChart(f, {
    windowSeconds: engine.windowSeconds,
    currentTime: snapshot.t,
    maxY,
    equilibrium,
    unit: 'c in mol/L',
    decimals: 2,
    forEachSample: (callback) => engine.forEachSample(callback),
  });
}

export function drawDiffusionChart(f: FrameInfo, engine: DiffusionEngine): void {
  const snapshot = engine.snapshot;
  const maxY = Math.max(10, snapshot.totalCount, engine.params.leftCount, engine.params.rightCount) * 1.1;
  drawConcentrationChart(f, {
    windowSeconds: engine.windowSeconds,
    currentTime: snapshot.t,
    maxY,
    equilibrium: snapshot.meanConcentration,
    unit: 'c in mmol/L',
    decimals: 0,
    forEachSample: (callback) => engine.forEachSample(callback),
  });
}
