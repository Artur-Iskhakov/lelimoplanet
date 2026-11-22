// 🪰 Neuro Lab: small charts in Canvas 2D (no libraries), crisp on retina.
// LearningCurve (trials → time to food or PI, dashed chance line), MotorBars, SpikeRaster (scrolling).
import type { MotorKey } from './types';
import { hexA } from './mbView';

const INK = '#e9f1ff';
const DIM = '#8fa3c4';
const GRID = 'rgba(120,190,255,0.12)';
const FONT = (w: number, px: number) => `${w} ${px}px Rajdhani, system-ui, sans-serif`;

/** Size the canvas backing store to its CSS box × devicePixelRatio. Returns false when it is not visible. */
function fitCanvas(c: HTMLCanvasElement): { x: CanvasRenderingContext2D; W: number; H: number } | null {
  const W = c.clientWidth, H = c.clientHeight;
  if (W < 4 || H < 4) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(W * dpr), bh = Math.round(H * dpr);
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
  const x = c.getContext('2d')!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { x, W, H };
}

// ------------------------------------------------------------------ learning curve
export interface CurvePoint { trial: number; value: number; ok?: boolean }
export interface CurveOpts {
  metric: 'time' | 'pi';
  chance?: number;
  yLabel: string;
  xLabel: string;
  chanceLabel: string;
  empty: string;
  color?: string;
}

export function drawLearningCurve(c: HTMLCanvasElement, pts: readonly CurvePoint[], o: CurveOpts) {
  const f = fitCanvas(c); if (!f) return;
  const { x, W, H } = f;
  x.clearRect(0, 0, W, H);
  x.font = FONT(600, 11);
  const padL = Math.max(34, Math.ceil(x.measureText(o.xLabel).width) + 12), padR = 10, padT = 10, padB = 22;
  const pw = W - padL - padR, ph = H - padT - padB;
  const col = o.color ?? '#38e0ff';
  // y range
  let y0: number, y1: number;
  if (o.metric === 'pi') { y0 = -1; y1 = 1; }
  else {
    y0 = 0; y1 = 10;
    for (const p of pts) y1 = Math.max(y1, p.value * 1.15);
    if (o.chance !== undefined) y1 = Math.max(y1, o.chance * 1.15);
    y1 = niceCeil(y1);
  }
  const nT = Math.max(5, pts.length ? pts[pts.length - 1].trial : 0);
  const X = (t: number) => padL + ((t - 0.5) / nT) * pw;
  const Y = (v: number) => padT + (1 - (v - y0) / (y1 - y0)) * ph;
  // grid + axes
  x.font = FONT(600, 11); x.fillStyle = DIM; x.strokeStyle = GRID; x.lineWidth = 1;
  const ticks = o.metric === 'pi' ? [-1, 0, 1] : [0, y1 / 2, y1];
  x.textAlign = 'right'; x.textBaseline = 'middle';
  for (const v of ticks) {
    x.beginPath(); x.moveTo(padL, Y(v) + 0.5); x.lineTo(W - padR, Y(v) + 0.5); x.stroke();
    x.fillText(o.metric === 'pi' ? (v > 0 ? '+1' : String(v)) : String(Math.round(v)), padL - 6, Y(v));
  }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.fillText(o.yLabel, padL + 2, padT + 9);
  x.textAlign = 'right';
  x.fillText(o.xLabel, padL - 6, H - 5);
  x.textAlign = 'left';
  for (let t = 1; t <= nT; t += nT > 12 ? 5 : nT > 6 ? 2 : 1) x.fillText(String(t), X(t) - 3, H - 5);
  // chance line
  const ch = o.chance ?? (o.metric === 'pi' ? 0 : undefined);
  if (ch !== undefined && Number.isFinite(ch)) {
    x.setLineDash([5, 5]); x.strokeStyle = 'rgba(233,241,255,0.45)';
    x.beginPath(); x.moveTo(padL, Y(ch)); x.lineTo(W - padR, Y(ch)); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(233,241,255,0.6)'; x.textAlign = 'right';
    x.fillText(o.chanceLabel, W - padR - 2, Y(ch) - 4);
  }
  if (!pts.length) {
    x.fillStyle = DIM; x.textAlign = 'center'; x.font = FONT(600, 13);
    wrap(x, o.empty, padL + pw / 2, padT + ph * 0.28, pw - 20, 16);
    return;
  }
  // area + line + dots
  x.beginPath();
  pts.forEach((p, i) => (i ? x.lineTo(X(p.trial), Y(p.value)) : x.moveTo(X(p.trial), Y(p.value))));
  x.strokeStyle = col; x.lineWidth = 2; x.stroke();
  for (const p of pts) {
    x.beginPath(); x.arc(X(p.trial), Y(p.value), 4, 0, Math.PI * 2);
    x.fillStyle = p.ok === false ? '#ff4f6a' : col; x.fill();
    x.strokeStyle = '#05070f'; x.lineWidth = 1.5; x.stroke();
  }
}
const niceCeil = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 5 ? 5 : 10) * p; };
function wrap(x: CanvasRenderingContext2D, s: string, cx: number, y: number, maxW: number, lh: number) {
  const words = s.split(' '); let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (x.measureText(t).width > maxW && line) { x.fillText(line, cx, y); line = w; y += lh; } else line = t;
  }
  if (line) x.fillText(line, cx, y);
}

// ------------------------------------------------------------------ motor bars
export interface MotorRow { key: string; label: string; color: string; max: number; /** driven by our navigation glue (MODEL), not by the senses */ model?: boolean }
export const MOTOR_ROWS = (L: (k: 'motorWalk' | 'motorTurnL' | 'motorTurnR' | 'motorFeed' | 'motorGroom' | 'motorEscape' | 'motorBack') => string): MotorRow[] => [
  { key: 'walk', label: L('motorWalk'), color: '#38e0ff', max: 120, model: true },
  { key: 'turnL', label: L('motorTurnL'), color: '#7aa2ff', max: 80, model: true },
  { key: 'turnR', label: L('motorTurnR'), color: '#7aa2ff', max: 80, model: true },
  { key: 'mn9', label: L('motorFeed'), color: '#ffc23d', max: 100 },
  { key: 'groom', label: L('motorGroom'), color: '#b48cff', max: 60 },
  { key: 'gf', label: L('motorEscape'), color: '#ff4f6a', max: 150 },
  { key: 'back', label: L('motorBack'), color: '#ff9f6b', max: 60 },
];

/** text of the small model tag on motor rows (set by the page for the language) */
export let MODEL_TAG = 'model';
export const setModelTag = (s: string) => { MODEL_TAG = s; };

export class MotorBars {
  private shown = new Float32Array(8);
  private peak = new Float32Array(8);
  constructor(readonly canvas: HTMLCanvasElement) {}
  draw(rows: MotorRow[], hz: Record<MotorKey, number>, dtMs: number) {
    const f = fitCanvas(this.canvas); if (!f) return;
    const { x, W, H } = f;
    x.clearRect(0, 0, W, H);
    const n = rows.length, rowH = H / n, labW = Math.min(128, W * 0.42), valW = 44;
    const k = 1 - Math.exp(-dtMs / 120), kp = Math.exp(-dtMs / 900);
    rows.forEach((r, i) => {
      const v = r.key === 'walk' ? ((hz.walkL ?? 0) + (hz.walkR ?? 0)) / 2 : (hz[r.key as MotorKey] ?? 0);
      this.shown[i] += (v - this.shown[i]) * k;
      this.peak[i] = Math.max(this.shown[i], this.peak[i] * kp);
      const y = i * rowH, cy = y + rowH / 2, bh = Math.min(9, rowH * 0.42);
      x.font = FONT(600, rowH < 17 ? 12 : 13); x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = INK;
      x.fillText(r.label, 0, cy);
      if (r.model) { // a small dashed "model" tag: the drive of these neurons comes from our navigation glue
        const lw = x.measureText(r.label).width + 6, tw = 30, th = 13;
        x.setLineDash([2, 2]); x.strokeStyle = 'rgba(180,140,255,0.7)'; x.lineWidth = 1;
        rr(x, lw, cy - th / 2, tw, th, 6); x.stroke(); x.setLineDash([]);
        x.font = FONT(700, 9); x.fillStyle = '#d0c3ff'; x.textAlign = 'center'; x.fillText(MODEL_TAG, lw + tw / 2, cy + 0.5); x.textAlign = 'left';
      }
      const bx = labW, bw = W - labW - valW;
      x.fillStyle = 'rgba(255,255,255,0.07)'; rr(x, bx, cy - bh / 2, bw, bh, bh / 2); x.fill();
      const u = Math.min(1, this.shown[i] / r.max);
      if (u > 0.003) {
        x.fillStyle = r.color; x.shadowColor = r.color; x.shadowBlur = u > 0.5 ? 10 : 4;
        rr(x, bx, cy - bh / 2, Math.max(bh, bw * u), bh, bh / 2); x.fill(); x.shadowBlur = 0;
      }
      const pu = Math.min(1, this.peak[i] / r.max);
      if (pu > 0.02) { x.fillStyle = hexA(r.color, 0.8); x.fillRect(bx + bw * pu - 1, cy - bh / 2 - 2, 2, bh + 4); }
      x.textAlign = 'right'; x.font = FONT(600, 12); x.fillStyle = DIM;
      x.fillText(`${Math.round(this.shown[i])} Hz`, W, cy);
    });
  }
}
function rr(x: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, r: number) {
  x.beginPath(); x.roundRect(X, Y, W, H, r);
}

// ------------------------------------------------------------------ spike raster
export interface RasterGroup { label: string; color: string; idx: number[] }

export class SpikeRaster {
  private rowOf: Int16Array;
  private rows = 0;
  private groups: { label: string; color: string; r0: number; n: number }[] = [];
  /** each group gets an equal band; its neurons share the band (fractions of the height) */
  private rowY = new Float32Array(0);
  private rowH = new Float32Array(0);
  private buf: HTMLCanvasElement;
  private bx: CanvasRenderingContext2D;
  private col: Uint8Array; // spikes of each row in the current column
  private acc = 0;
  private colors: string[] = [];
  private labW = 96;
  constructor(readonly canvas: HTMLCanvasElement, N: number) {
    this.rowOf = new Int16Array(N).fill(-1);
    this.buf = document.createElement('canvas');
    this.bx = this.buf.getContext('2d')!;
    this.col = new Uint8Array(0);
  }
  setGroups(gs: RasterGroup[], perGroup = 6) {
    this.rowOf.fill(-1);
    this.groups = []; this.colors = [];
    const ys: number[] = [], hs: number[] = [];
    const live = gs.filter(g => g.idx.length);
    const band = 1 / Math.max(1, live.length);
    let r = 0;
    live.forEach((g, gi) => {
      const n = Math.min(perGroup, g.idx.length);
      // spread the chosen neurons across the group (evenly sampled)
      for (let i = 0; i < n; i++) {
        const j = g.idx[Math.floor((i * g.idx.length) / n)];
        this.rowOf[j] = r + i; this.colors.push(g.color);
        ys.push(gi * band + (i / n) * band); hs.push(band / n);
      }
      this.groups.push({ label: g.label, color: g.color, r0: gi, n });
      r += n;
    });
    this.rows = r;
    this.rowY = Float32Array.from(ys); this.rowH = Float32Array.from(hs);
    this.col = new Uint8Array(r);
    this.buf.width = 0; // reset history
  }
  /** spikes since the last call (global indices) */
  push(spikes: Uint32Array) {
    const ro = this.rowOf;
    for (let s = 0; s < spikes.length; s++) { const r = ro[spikes[s]]; if (r >= 0) this.col[r] = 1; }
  }
  draw(dtMs: number) {
    const f = fitCanvas(this.canvas); if (!f) return;
    const { x, W, H } = f;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round((W - this.labW) * dpr), ph = Math.round(H * dpr);
    if (this.buf.width !== pw || this.buf.height !== ph) { this.buf.width = pw; this.buf.height = ph; }
    // scroll 70 px per second (wall time)
    this.acc += (dtMs / 1000) * 70 * dpr;
    const dx = Math.floor(this.acc);
    if (dx > 0) {
      this.acc -= dx;
      const b = this.bx;
      b.globalCompositeOperation = 'copy';
      b.drawImage(this.buf, -dx, 0);
      b.globalCompositeOperation = 'source-over';
      b.clearRect(pw - dx, 0, dx, ph);
      for (let r = 0; r < this.rows; r++) {
        if (!this.col[r]) continue;
        const y = this.rowY[r] * ph, h = this.rowH[r] * ph;
        b.fillStyle = this.colors[r];
        b.fillRect(pw - Math.max(2, dx), y + h * 0.15, Math.max(1.5 * dpr, Math.min(dx, 2 * dpr)), Math.max(1, h * 0.7));
      }
      this.col.fill(0);
    }
    x.clearRect(0, 0, W, H);
    x.font = FONT(600, 12); x.textBaseline = 'middle'; x.textAlign = 'left';
    const band = H / Math.max(1, this.groups.length);
    for (const g of this.groups) {
      x.fillStyle = g.r0 % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.05)';
      x.fillRect(this.labW, g.r0 * band, W - this.labW, band - 1);
      x.fillStyle = g.color;
      x.fillText(g.label, 0, (g.r0 + 0.5) * band);
    }
    x.drawImage(this.buf, this.labW, 0, W - this.labW, H);
  }
}
