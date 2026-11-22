// 🪰 Neuro Lab: the learning centre (mushroom body) as a live circuit diagram. Canvas 2D: legibility first.
//
//   smell → 53 glomeruli → PN wires → 5,177 Kenyon cells → KC→MBON synapses → MBONs (go towards ↑ / go away ↓) ← dopamine (PPL1 ⚡ / PAM 🍬)
//
// Everything drawn comes from the real FlyWire wiring in mb.json, or from the worker's MBFrame:
// - which KCs are active (kcActive), MBON output (mbon), dopamine per compartment (da), mean plastic weight (wMean).
// - the "naive" MBON drive y0 for the current active KCs is recomputed here from the real KC→MBON synapse counts,
//   so mbon / y0 = the mean plastic weight of exactly the synapses in use right now (1 = new, < 1 = memory).
import type { MBData, MBFrame, Reinforce } from './types';
import { tr, type Lang } from './i18n';

const TAU = Math.PI * 2;
const GOLD = '#ffc23d';
const GREEN = '#4dff8f';
const RED = '#ff4d6a';
const VIOLET = '#c472ff';
const INK = '#e9f1ff';
const DIM = '#8fa3c4';

interface Pt { x: number; y: number }
interface Layout {
  W: number; H: number;
  al: Pt & { r: number };
  glom: Pt[];
  field: { x: number; y: number; w: number; h: number; cols: number; cell: number };
  kc: Float32Array; // x,y per local KC
  mbon: Float32Array; // x,y per MBON
  mbonR: number;
  groups: { go: Pt & { w: number; h: number }; away: Pt & { w: number; h: number } };
  ppl1: Pt & { w: number; h: number };
  pam: Pt & { w: number; h: number };
  dan: Float32Array; // x,y per DAN
  meter: { x: number; y: number; w: number; h: number };
  colX: { smell: number; kc: number; mbon: number; dan: number };
}

/** Pre-computed wiring tables (built once from mb.json). */
export class MBWiring {
  readonly nG: number; readonly nPN: number; readonly nKC: number; readonly nM: number; readonly nD: number;
  /** KC → MBON CSR */
  readonly kmStart: Int32Array; readonly kmTo: Uint16Array; readonly kmW: Float32Array;
  /** Σ_k W_km per MBON */
  readonly mbonWin: Float32Array;
  /** valence of each MBON from the DAN wiring: +1 approach (PPL1-innervated) … −1 avoid (PAM-innervated); 0 = unclassified */
  readonly valence: Float32Array;
  readonly pamIn: Float32Array; readonly ppl1In: Float32Array;
  /** glomerulus → PN CSR (by PN) for PN activation */
  readonly pnStart: Int32Array; readonly pnFrom: Uint16Array; readonly pnW: Float32Array;
  /** KC display order (by type family, then side) */
  readonly kcOrder: Int32Array;
  readonly kcFamily: Uint8Array; // 0 γ, 1 α'β', 2 αβ
  readonly familyCount = [0, 0, 0];
  readonly goCount: number; readonly awayCount: number;

  constructor(readonly mb: MBData) {
    this.nG = mb.glomeruli.length; this.nPN = mb.pn.length; this.nKC = mb.kc.length; this.nM = mb.mbon.length; this.nD = mb.dan.length;
    const km = mb.km, nKC = this.nKC, nM = this.nM;
    const deg = new Int32Array(nKC + 1);
    for (let i = 0; i < km.length; i += 3) deg[km[i] + 1]++;
    for (let i = 0; i < nKC; i++) deg[i + 1] += deg[i];
    this.kmStart = deg.slice();
    this.kmTo = new Uint16Array(km.length / 3); this.kmW = new Float32Array(km.length / 3);
    const fill = deg.slice();
    this.mbonWin = new Float32Array(nM);
    for (let i = 0; i < km.length; i += 3) {
      const k = km[i], m = km[i + 1], w = km[i + 2], q = fill[k]++;
      this.kmTo[q] = m; this.kmW[q] = w; this.mbonWin[m] += w;
    }
    this.pamIn = new Float32Array(nM); this.ppl1In = new Float32Array(nM);
    for (let i = 0; i < mb.dm.length; i += 3) {
      const d = mb.dm[i], m = mb.dm[i + 1], w = mb.dm[i + 2];
      if (mb.danCluster[d] === 0) this.pamIn[m] += w; else this.ppl1In[m] += w;
    }
    this.valence = new Float32Array(nM);
    let go = 0, away = 0;
    for (let m = 0; m < nM; m++) {
      const a = this.pamIn[m], b = this.ppl1In[m];
      this.valence[m] = a + b < 10 ? 0 : (b - a) / (a + b);
      if (this.valence[m] > 0) go++; else if (this.valence[m] < 0) away++;
    }
    this.goCount = go; this.awayCount = away;
    // glomerulus → PN
    const nPN = this.nPN, gp = mb.gp;
    const pd = new Int32Array(nPN + 1);
    for (let i = 0; i < gp.length; i += 3) pd[gp[i + 1] + 1]++;
    for (let i = 0; i < nPN; i++) pd[i + 1] += pd[i];
    this.pnStart = pd.slice();
    const pf = pd.slice();
    this.pnFrom = new Uint16Array(gp.length / 3); this.pnW = new Float32Array(gp.length / 3);
    for (let i = 0; i < gp.length; i += 3) { const q = pf[gp[i + 1]]++; this.pnFrom[q] = gp[i]; this.pnW[q] = gp[i + 2]; }
    // KC families from the cell type names
    const fam = (name: string) => (name.startsWith('KCg') ? 0 : name.startsWith("KCa'b'") || name.startsWith('KCapbp') ? 1 : 2);
    this.kcFamily = new Uint8Array(nKC);
    for (let k = 0; k < nKC; k++) { const f = fam(mb.kcType.names[mb.kcType.idx[k]] ?? ''); this.kcFamily[k] = f; this.familyCount[f]++; }
    const order = Array.from({ length: nKC }, (_, k) => k);
    order.sort((a, b) => this.kcFamily[a] - this.kcFamily[b] || (mb.side.kc[a] ?? 0) - (mb.side.kc[b] ?? 0) || a - b);
    this.kcOrder = Int32Array.from(order);
  }

  /** naive MBON drive (all plastic weights = 1) for a set of active KCs, same normalisation as the model: 20·Σ W·y / Σ W */
  naive(kcActive: Uint16Array, out: Float32Array) {
    out.fill(0);
    for (let q = 0; q < kcActive.length; q++) {
      const k = kcActive[q];
      for (let e = this.kmStart[k]; e < this.kmStart[k + 1]; e++) out[this.kmTo[e]] += this.kmW[e];
    }
    for (let m = 0; m < out.length; m++) out[m] = this.mbonWin[m] > 0 ? (20 * out[m]) / this.mbonWin[m] : 0;
  }
}

export interface MBViewInput {
  frame: MBFrame | null;
  /** glomerular activation that was sent to the brain (0..1) */
  odor: Float32Array;
  /** the smell mix the fly is in: colour + emoji for the label */
  smell: { color: string; emoji: string; name: string } | null;
  reinforce: Reinforce;
}

const P = 260; // dopamine particles in the pool

export class MBView {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement; // static layer
  private L: Layout | null = null;
  private dpr = 1;
  private y0: Float32Array;
  private ratio: Float32Array; // displayed (smoothed) mbon / y0 per MBON
  private mbonS: Float32Array; // smoothed outputs
  private daS: Float32Array;
  private kcHeat: Float32Array;
  private valS = 0;
  private pamS = 0; private ppl1S = 0;
  // particles: x, y, vx, vy, life, kind (0 pam, 1 ppl1), target mbon
  private px = new Float32Array(P); private py = new Float32Array(P);
  private pt = new Float32Array(P); private pl = new Float32Array(P);
  private pk = new Uint8Array(P); private pm = new Int16Array(P); private pd = new Int16Array(P);
  private pNext = 0;
  private memFlash = 0; private memKind = 0;
  private lastWMean: Float32Array;
  private time = 0;
  lang: Lang = 'en';

  constructor(readonly canvas: HTMLCanvasElement, readonly wiring: MBWiring) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.bg = document.createElement('canvas');
    const nM = wiring.nM;
    this.y0 = new Float32Array(nM); this.ratio = new Float32Array(nM).fill(1); this.mbonS = new Float32Array(nM);
    this.daS = new Float32Array(nM); this.lastWMean = new Float32Array(nM).fill(1);
    this.kcHeat = new Float32Array(wiring.nKC);
    this.pl.fill(0);
  }

  setLang(l: Lang) { this.lang = l; this.L = null; }

  // ------------------------------------------------------------------ layout
  private layout(W: number, H: number): Layout {
    const w = this.wiring, mb = w.mb;
    const top = 36, bottom = H - 48;
    const midY = (top + bottom) / 2;
    // column x positions
    const smellX = 46;
    const alR = Math.min(34, (bottom - top) * 0.2);
    this.ctx.font = '700 14px Rajdhani, system-ui, sans-serif';
    const headW = this.ctx.measureText(tr(this.lang, 'mbGlom')).width;
    const fieldX = Math.round(Math.max(118, W * 0.165, headW + 30));
    const danW = Math.max(84, W * 0.1);
    const mbonW = Math.max(78, W * 0.11);
    const danX = W - danW - 8;
    const mbonX = danX - mbonW - 18;
    const fieldW = Math.round(Math.max(160, (mbonX - fieldX) * 0.62));
    const fieldH = Math.round(bottom - top - 18);
    // KC grid: fit nKC cells in fieldW × fieldH
    const nKC = w.nKC;
    const aspect = fieldW / fieldH;
    let rows = Math.ceil(Math.sqrt(nKC / aspect));
    let cols = Math.ceil(nKC / rows);
    let cell = Math.min(fieldW / cols, fieldH / rows);
    cols = Math.floor(fieldW / cell); rows = Math.ceil(nKC / cols);
    cell = Math.min(fieldW / cols, fieldH / rows);
    const fieldY = Math.round(midY - (rows * cell) / 2) + 2;
    const kc = new Float32Array(nKC * 2);
    for (let q = 0; q < nKC; q++) {
      const k = w.kcOrder[q], c = q % cols, r = Math.floor(q / cols);
      kc[k * 2] = fieldX + (c + 0.5) * cell; kc[k * 2 + 1] = fieldY + (r + 0.5) * cell;
    }
    // glomeruli: a ball of 53 dots (sunflower packing), like the real antennal lobe
    const al = { x: smellX + 4, y: midY + 16, r: alR };
    const glom: Pt[] = [];
    for (let g = 0; g < w.nG; g++) {
      const t = (g + 0.5) / w.nG, a = g * 2.39996, rr = Math.sqrt(t) * alR * 0.92;
      glom.push({ x: al.x + Math.cos(a) * rr, y: al.y + Math.sin(a) * rr });
    }
    // MBON clusters: approach on top, avoid at the bottom, unclassified in a thin middle row
    const gap = 16;
    const halfH = (bottom - top - gap) / 2;
    const goBox = { x: mbonX, y: top + 4, w: mbonW, h: halfH - 10 };
    const awayBox = { x: mbonX, y: top + halfH + gap + 6, w: mbonW, h: halfH - 10 };
    const mbon = new Float32Array(w.nM * 2);
    const place = (ids: number[], box: { x: number; y: number; w: number; h: number }) => {
      const n = ids.length; if (!n) return 4;
      const c = Math.max(1, Math.round(Math.sqrt((n * box.w) / box.h)));
      const r = Math.ceil(n / c), sx = box.w / c, sy = box.h / r;
      ids.forEach((m, i) => { mbon[m * 2] = box.x + (i % c + 0.5) * sx; mbon[m * 2 + 1] = box.y + (Math.floor(i / c) + 0.5) * sy; });
      return Math.min(sx, sy) * 0.34;
    };
    const goIds: number[] = [], awayIds: number[] = [], otherIds: number[] = [];
    for (let m = 0; m < w.nM; m++) (w.valence[m] > 0 ? goIds : w.valence[m] < 0 ? awayIds : otherIds).push(m);
    goIds.sort((a, b) => w.valence[b] - w.valence[a]);
    awayIds.sort((a, b) => w.valence[a] - w.valence[b]);
    const r1 = place(goIds, goBox), r2 = place(awayIds, awayBox);
    otherIds.forEach((m, i) => { mbon[m * 2] = mbonX + ((i + 0.5) / otherIds.length) * mbonW; mbon[m * 2 + 1] = top + halfH + gap / 2 + 2; });
    // dopamine banks: PPL1 ⚡ beside the approach cluster, PAM 🍬 beside the avoid cluster (that is where their axons go)
    const ppl1 = { x: danX, y: goBox.y + 14, w: danW, h: goBox.h - 18 };
    const pam = { x: danX, y: awayBox.y + 14, w: danW, h: awayBox.h - 18 };
    const dan = new Float32Array(w.nD * 2);
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let d = 0; d < w.nD; d++) {
      const b = mb.danCluster[d] === 0 ? pam : ppl1;
      dan[d * 2] = b.x + 8 + rnd() * (b.w - 16); dan[d * 2 + 1] = b.y + 6 + rnd() * (b.h - 12);
    }
    const meter = { x: fieldX + 70, y: H - 19, w: danX + danW - fieldX - 170, h: 9 };
    return {
      W, H, al, glom, field: { x: fieldX, y: fieldY, w: cols * cell, h: rows * cell, cols, cell }, kc, mbon, mbonR: Math.max(2.2, Math.min(5, Math.min(r1, r2))),
      groups: { go: goBox, away: awayBox }, ppl1, pam, dan, meter,
      colX: { smell: smellX, kc: fieldX, mbon: mbonX, dan: danX },
    };
  }

  private buildStatic(L: Layout) {
    const c = this.bg, dpr = this.dpr;
    c.width = Math.round(L.W * dpr); c.height = Math.round(L.H * dpr);
    const x = c.getContext('2d')!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, L.W, L.H);
    const t = (k: Parameters<typeof tr>[1], v?: Record<string, string | number>) => tr(this.lang, k, v);
    // column headings
    x.textBaseline = 'alphabetic';
    const head = (s: string, sub: string, cx: number, align: CanvasTextAlign) => {
      x.textAlign = align;
      x.font = '700 14px Rajdhani, system-ui, sans-serif'; x.fillStyle = INK; x.fillText(s, cx, 15);
      const w0 = x.measureText(s).width;
      if (sub) {
        x.font = '500 12px Rajdhani, system-ui, sans-serif'; x.fillStyle = DIM;
        const sx = align === 'left' ? cx + w0 + 6 : align === 'center' ? cx + w0 / 2 + 6 : cx;
        if (align !== 'right') { x.textAlign = 'left'; x.fillText(sub, sx, 15); }
      }
    };
    head(t('mbGlom'), '', 2, 'left');
    head(t('mbKC'), '', L.field.x, 'left');
    x.font = '500 12px Rajdhani, system-ui, sans-serif'; x.fillStyle = DIM; x.textAlign = 'left';
    const kcLabel = `${w5177(this.wiring.nKC, this.lang)} ${t('mbKCsci')}`;
    if (x.measureText(kcLabel).width + 110 < L.field.w) x.fillText(kcLabel, L.field.x, L.field.y + L.field.h + 19);
    head(`${t('mbMBON')} (MBON)`, '', L.colX.mbon - 4, 'left');

    // antennal lobe ball
    x.fillStyle = 'rgba(120,190,255,0.05)'; x.strokeStyle = 'rgba(120,190,255,0.22)'; x.lineWidth = 1;
    x.beginPath(); x.arc(L.al.x, L.al.y, L.al.r + 5, 0, TAU); x.fill(); x.stroke();
    for (const g of L.glom) { x.fillStyle = 'rgba(160,190,240,0.22)'; x.beginPath(); x.arc(g.x, g.y, 2.1, 0, TAU); x.fill(); }
    // KC field
    const f = L.field;
    roundRect(x, f.x - 6, f.y - 6, f.w + 12, f.h + 12, 10);
    x.fillStyle = 'rgba(255,194,61,0.035)'; x.fill(); x.strokeStyle = 'rgba(255,194,61,0.22)'; x.stroke();
    const cs = Math.max(1, f.cell * 0.62);
    x.fillStyle = 'rgba(255,214,140,0.2)';
    for (let k = 0; k < this.wiring.nKC; k++) x.fillRect(L.kc[k * 2] - cs / 2, L.kc[k * 2 + 1] - cs / 2, cs, cs);
    // KC family bands (γ, α'β', αβ), tiny labels inside the field edge
    const fams = ['γ', "α'β'", 'αβ'];
    let acc = 0;
    x.font = '600 11px Rajdhani, system-ui, sans-serif'; x.textAlign = 'right';
    for (let i = 0; i < 3; i++) {
      const n = this.wiring.familyCount[i]; if (!n) continue;
      const rowMid = Math.floor((acc + n / 2) / f.cols);
      x.fillStyle = 'rgba(255,214,140,0.55)';
      x.fillText(fams[i], f.x - 9, f.y + (rowMid + 0.5) * f.cell + 4);
      acc += n;
    }
    // MBON group boxes
    const box = (b: { x: number; y: number; w: number; h: number }, col: string, label: string, arrow: string, below: boolean) => {
      roundRect(x, b.x - 6, b.y - 4, b.w + 12, b.h + 8, 9);
      x.fillStyle = hexA(col, 0.05); x.fill(); x.strokeStyle = hexA(col, 0.35); x.stroke();
      x.font = '700 13px Rajdhani, system-ui, sans-serif'; x.fillStyle = col; x.textAlign = 'left';
      x.fillText(`${arrow} ${label}`, b.x - 4, below ? b.y + b.h + 17 : b.y - 8);
    };
    box(L.groups.go, GREEN, t('mbGo'), '↑', false);
    box(L.groups.away, RED, t('mbAway'), '↓', true);
    // dopamine banks
    const bank = (b: { x: number; y: number; w: number; h: number }, col: string, emoji: string, label: string, sci: string) => {
      roundRect(x, b.x, b.y, b.w, b.h, 9);
      x.fillStyle = hexA(col, 0.06); x.fill(); x.strokeStyle = hexA(col, 0.4); x.stroke();
      x.font = '700 12px Rajdhani, system-ui, sans-serif'; x.fillStyle = col; x.textAlign = 'right';
      x.fillText(`${emoji} ${label}`, b.x + b.w, b.y - 5);
      x.font = '600 11px Rajdhani, system-ui, sans-serif'; x.fillStyle = hexA(col, 0.7);
      x.fillText(sci, b.x + b.w, b.y + b.h + 12);
    };
    bank(L.ppl1, VIOLET, '⚡', t('mbPPL1'), `PPL1 · ${t('mbDA').toLowerCase()}`);
    bank(L.pam, GOLD, '🍬', t('mbPAM'), `PAM · ${t('mbDA').toLowerCase()}`);
    for (let d = 0; d < this.wiring.nD; d++) {
      const col = this.wiring.mb.danCluster[d] === 0 ? GOLD : VIOLET;
      x.fillStyle = hexA(col, 0.25); x.beginPath(); x.arc(L.dan[d * 2], L.dan[d * 2 + 1], 1.4, 0, TAU); x.fill();
    }
    // arrows from the banks to their compartments
    x.strokeStyle = hexA(VIOLET, 0.35); x.lineWidth = 1.5;
    arrow(x, L.ppl1.x - 2, L.ppl1.y + L.ppl1.h / 2, L.groups.go.x + L.groups.go.w + 8, L.ppl1.y + L.ppl1.h / 2);
    x.strokeStyle = hexA(GOLD, 0.35);
    arrow(x, L.pam.x - 2, L.pam.y + L.pam.h / 2, L.groups.away.x + L.groups.away.w + 8, L.pam.y + L.pam.h / 2);
    // meter track
    const m = L.meter;
    const g = x.createLinearGradient(m.x, 0, m.x + m.w, 0);
    g.addColorStop(0, hexA(RED, 0.55)); g.addColorStop(0.5, 'rgba(160,180,220,0.18)'); g.addColorStop(1, hexA(GREEN, 0.55));
    roundRect(x, m.x, m.y, m.w, m.h, 6); x.fillStyle = g; x.fill();
    x.fillStyle = 'rgba(233,241,255,0.5)'; x.fillRect(m.x + m.w / 2 - 0.5, m.y - 3, 1, m.h + 6);
    x.font = '700 13px Rajdhani, system-ui, sans-serif'; x.textBaseline = 'middle';
    x.textAlign = 'right'; x.fillStyle = RED; x.fillText(`😖 ${t('mbMeterAway')}`, m.x - 12, m.y + m.h / 2 + 1);
    x.textAlign = 'left'; x.fillStyle = GREEN; x.fillText(`${t('mbMeterTo')} 😋`, m.x + m.w + 12, m.y + m.h / 2 + 1);
    x.textBaseline = 'alphabetic';
  }

  // ------------------------------------------------------------------ frame
  draw(inp: MBViewInput, dtMs: number) {
    const c = this.canvas;
    const W = c.clientWidth, H = c.clientHeight;
    if (W < 10 || H < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!this.L || this.L.W !== W || this.L.H !== H || this.dpr !== dpr) {
      this.dpr = dpr;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      this.L = this.layout(W, H);
      this.buildStatic(this.L);
    }
    const L = this.L, x = this.ctx, w = this.wiring, f = inp.frame;
    this.time += dtMs;
    const kS = 1 - Math.exp(-dtMs / 160), kSlow = 1 - Math.exp(-dtMs / 420);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(this.bg, 0, 0);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);

    // ---- state
    if (f) {
      w.naive(f.kcActive, this.y0);
      for (let m = 0; m < w.nM; m++) {
        const y = f.mbon[m] ?? 0, y0 = this.y0[m];
        const r = f.wActive ? (f.wActive[m] ?? 1) : y0 > 0.02 ? Math.min(1.5, y / y0) : (f.wMean[m] ?? 1);
        this.ratio[m] += (r - this.ratio[m]) * kS;
        this.mbonS[m] += (y - this.mbonS[m]) * kS;
        this.daS[m] += ((f.da[m] ?? 0) - this.daS[m]) * kS;
      }
      // a memory is being written: dopamine + active KCs + weights going down
      let drop = 0;
      const wa = f.wActive ?? f.wMean;
      for (let m = 0; m < w.nM; m++) { const d = this.lastWMean[m] - (wa[m] ?? 1); if (d > 0) drop += d; this.lastWMean[m] = wa[m] ?? 1; }
      if (drop > 1e-3 && f.kcActive.length > 0 && inp.reinforce.pam + inp.reinforce.ppl1 > 0.05) { this.memFlash = Math.min(1, this.memFlash + drop * 20); this.memKind = inp.reinforce.ppl1 > inp.reinforce.pam ? 1 : 0; }
      this.valS += (f.valence - this.valS) * kSlow; // already squashed (tanh) by the model
    }
    this.memFlash = Math.max(0, this.memFlash - dtMs / 1800);
    // dopamine level per cluster = the strongest DA in the compartments that cluster feeds (from the learning model;
    // PPL1 is not driven in the spiking model, so its wave comes from here), or the button level if higher
    let daPam = 0, daPpl = 0;
    if (f) for (let m = 0; m < w.nM; m++) { const d = f.da[m] ?? 0, v = w.valence[m]; if (v < -0.3) daPam = Math.max(daPam, d); else if (v > 0.3) daPpl = Math.max(daPpl, d); }
    this.pamS += (Math.max(inp.reinforce.pam, daPam) - this.pamS) * kS;
    this.ppl1S += (Math.max(inp.reinforce.ppl1, daPpl) - this.ppl1S) * kS;
    const kcDecay = Math.exp(-dtMs / 140);
    const kh = this.kcHeat;
    for (let k = 0; k < kh.length; k++) kh[k] *= kcDecay;
    if (f) for (let q = 0; q < f.kcActive.length; q++) kh[f.kcActive[q]] = 1;

    const smellCol = inp.smell?.color ?? '#9fb6dd';
    x.globalCompositeOperation = 'lighter';

    // ---- smell → glomeruli
    const od = inp.odor;
    let odSum = 0;
    for (let g = 0; g < w.nG && g < od.length; g++) {
      const a = od[g]; odSum += a;
      if (a < 0.03) continue;
      const p = L.glom[g];
      this.sprite(p.x, p.y, 7 + a * 7, smellCol, 0.25 + a * 0.75);
    }
    // PN wires: glomerulus → calyx (left edge of the KC field)
    if (odSum > 0.05) {
      x.lineWidth = 1;
      for (let g = 0; g < w.nG && g < od.length; g++) {
        const a = od[g]; if (a < 0.05) continue;
        const p = L.glom[g];
        const ty = L.field.y + ((g + 0.5) / w.nG) * L.field.h;
        x.strokeStyle = hexA(smellCol, 0.12 + a * 0.5);
        x.beginPath(); x.moveTo(p.x, p.y);
        x.bezierCurveTo(p.x + 40, p.y, L.field.x - 40, ty, L.field.x - 6, ty);
        x.stroke();
        // a travelling pulse along the wire
        const u = ((this.time / 700 + g * 0.13) % 1);
        const qx = bez(p.x, p.x + 40, L.field.x - 40, L.field.x - 6, u), qy = bez(p.y, p.y, ty, ty, u);
        this.sprite(qx, qy, 5, smellCol, 0.5 * a);
      }
    }

    // ---- KC → MBON synapse fan (only from active KCs). Brightness = plastic weight of exactly these synapses.
    if (f?.kcActive.length) {
      // lines are grouped into (group × brightness) buckets so each bucket is one stroke; no allocations per frame
      const nb = 6, cols = [GREEN, RED, '#9fb0cc'];
      const act = f.kcActive, dense = act.length > 900;
      const areaK = Math.min(1, (L.W * L.H) / (820 * 240));
      x.lineWidth = dense ? 0.4 : 0.6;
      for (let grp = 0; grp < 3; grp++) {
        for (let bi = 0; bi < nb; bi++) {
          const wgt = bi / (nb - 1);
          x.strokeStyle = hexA(cols[grp], ((grp === 2 ? 0.008 : 0.016) + 0.052 * wgt * wgt) * (dense ? 0.3 : 1) * areaK);
          x.beginPath();
          let any = false;
          for (let q = 0; q < act.length; q++) {
            const k = act[q];
            const kx = L.kc[k * 2], ky = L.kc[k * 2 + 1];
            for (let e = w.kmStart[k]; e < w.kmStart[k + 1]; e++) {
              const m = w.kmTo[e], v = w.valence[m];
              if ((v > 0 ? 0 : v < 0 ? 1 : 2) !== grp) continue;
              const b = Math.max(0, Math.min(nb - 1, Math.floor(this.ratio[m] * (nb - 1) + 0.5)));
              if (b !== bi) continue;
              const mx = L.mbon[m * 2], my = L.mbon[m * 2 + 1];
              x.moveTo(kx, ky);
              x.quadraticCurveTo(kx + (mx - kx) * 0.7, ky, mx, my);
              any = true;
            }
          }
          if (any) x.stroke();
        }
      }
    }

    // ---- active KCs glow gold
    const cs = Math.max(1.2, L.field.cell * 0.75);
    for (let k = 0; k < kh.length; k++) {
      const v = kh[k]; if (v < 0.05) continue;
      const px = L.kc[k * 2], py = L.kc[k * 2 + 1];
      x.fillStyle = `rgba(255,236,170,${(0.35 + 0.65 * v).toFixed(3)})`;
      x.fillRect(px - cs / 2, py - cs / 2, cs, cs);
      if (v > 0.6) this.sprite(px, py, 7, GOLD, 0.22 * v);
    }

    // ---- dopamine: banks glow, particles flow into their compartments
    this.bankGlow(L.ppl1, VIOLET, this.ppl1S);
    this.bankGlow(L.pam, GOLD, this.pamS);
    this.spawn(L, dtMs);
    this.stepParticles(L, dtMs);

    // ---- MBON nodes: ring = what a NEW fly would feel for this smell, disc = what this fly feels (memory makes it smaller)
    x.globalCompositeOperation = 'source-over';
    const R = L.mbonR;
    for (let m = 0; m < w.nM; m++) {
      const mx = L.mbon[m * 2], my = L.mbon[m * 2 + 1], v = w.valence[m];
      const col = v > 0 ? GREEN : v < 0 ? RED : '#9fb0cc';
      const da = this.daS[m];
      if (da > 0.03) {
        x.globalCompositeOperation = 'lighter';
        this.sprite(mx, my, R * 5 + da * R * 4, this.wiring.pamIn[m] >= this.wiring.ppl1In[m] ? GOLD : VIOLET, 0.25 + 0.6 * da);
        x.globalCompositeOperation = 'source-over';
      }
      const y0 = this.y0[m], y = this.mbonS[m];
      const rr = v === 0 ? R * 0.55 : R;
      x.fillStyle = hexA(col, 0.12); x.beginPath(); x.arc(mx, my, rr, 0, TAU); x.fill();
      if (y0 > 0.02) {
        x.strokeStyle = hexA(col, 0.55); x.lineWidth = 1;
        x.beginPath(); x.arc(mx, my, rr + 1.5, 0, TAU); x.stroke();
      }
      const lvl = Math.min(1, y / 1.2);
      if (lvl > 0.01) {
        x.fillStyle = hexA(col, 0.35 + 0.65 * lvl);
        x.beginPath(); x.arc(mx, my, rr * (0.35 + 0.65 * Math.min(1, this.ratio[m])), 0, TAU); x.fill();
      }
    }

    // ---- memory flash
    if (this.memFlash > 0.02) {
      const b = this.memKind === 1 ? L.groups.go : L.groups.away;
      const col = this.memKind === 1 ? VIOLET : GOLD;
      x.globalCompositeOperation = 'lighter';
      x.strokeStyle = hexA(col, 0.9 * this.memFlash); x.lineWidth = 2;
      roundRect(x, b.x - 8, b.y - 6, b.w + 16, b.h + 12, 11); x.stroke();
      x.globalCompositeOperation = 'source-over';
      x.font = '800 14px "Exo 2", Rajdhani, sans-serif'; x.textAlign = 'center';
      x.fillStyle = hexA(col, Math.min(1, this.memFlash * 1.6));
      x.fillText(`✨ ${tr(this.lang, 'mbMemory')}`, (L.field.x + L.field.w + L.colX.mbon) / 2, this.memKind === 1 ? L.groups.go.y + 12 : L.groups.away.y + L.groups.away.h - 2);
    }

    // ---- smell label + KC count
    x.textAlign = 'center'; x.font = '700 13px Rajdhani, system-ui, sans-serif';
    if (inp.smell && odSum > 0.05) {
      x.font = '20px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      x.fillText(inp.smell.emoji, L.al.x, L.al.y - L.al.r - 20);
      x.font = '700 12px Rajdhani, system-ui, sans-serif'; x.fillStyle = smellCol;
      x.fillText(inp.smell.name, L.al.x, L.al.y + L.al.r + 20);
    } else {
      x.fillStyle = DIM; x.font = '600 12px Rajdhani, system-ui, sans-serif';
      x.fillText(tr(this.lang, 'mbNoSmell'), L.al.x, L.al.y + L.al.r + 20);
    }
    if (f) {
      x.textAlign = 'right'; x.fillStyle = hexA(GOLD, 0.9); x.font = '600 12px Rajdhani, system-ui, sans-serif';
      x.fillText(tr(this.lang, 'mbActive', { n: f.kcActive.length.toLocaleString(this.lang === 'ru' ? 'ru-RU' : 'en-US'), p: (f.sparseness * 100).toFixed(1) }), L.field.x + L.field.w, L.field.y + L.field.h + 19);
    }

    // ---- balance meter (learned valence of the current smell)
    const m = L.meter, v = Math.max(-1, Math.min(1, this.valS));
    const nx = m.x + m.w / 2 + (v * m.w) / 2;
    x.globalCompositeOperation = 'lighter';
    this.sprite(nx, m.y + m.h / 2, 18, v >= 0 ? GREEN : RED, 0.35 + Math.abs(v) * 0.6);
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#fff'; x.strokeStyle = v >= 0 ? GREEN : RED; x.lineWidth = 2.5;
    x.beginPath(); x.arc(nx, m.y + m.h / 2, 7.5, 0, TAU); x.fill(); x.stroke();
  }

  private bankGlow(b: { x: number; y: number; w: number; h: number }, col: string, amt: number) {
    if (amt < 0.02) return;
    const x = this.ctx;
    this.sprite(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * 0.9, col, 0.25 + 0.55 * amt);
    x.strokeStyle = hexA(col, 0.4 + 0.6 * amt); x.lineWidth = 1.5 + amt * 1.5;
    roundRect(x, b.x, b.y, b.w, b.h, 9); x.stroke();
  }

  private spawn(L: Layout, dtMs: number) {
    const w = this.wiring, mb = w.mb;
    for (const kind of [0, 1] as const) {
      const amt = kind === 0 ? this.pamS : this.ppl1S;
      if (amt < 0.03) continue;
      let n = amt * dtMs * 0.22;
      while (n > 0) {
        if (n < 1 && Math.random() > n) break;
        n -= 1;
        // pick a random DAN of this cluster and one of its MBON targets
        let d = Math.floor(Math.random() * w.nD), tries = 0;
        while (mb.danCluster[d] !== kind && tries++ < 20) d = Math.floor(Math.random() * w.nD);
        if (mb.danCluster[d] !== kind) continue;
        const target = this.danTarget(d, kind);
        if (target < 0) continue;
        const i = this.pNext; this.pNext = (this.pNext + 1) % P;
        this.px[i] = L.dan[d * 2]; this.py[i] = L.dan[d * 2 + 1];
        this.pt[i] = 0; this.pl[i] = 700 + Math.random() * 500; this.pk[i] = kind; this.pm[i] = target; this.pd[i] = d;
      }
    }
  }
  private danTargets: Int16Array[] | null = null;
  private danTarget(d: number, kind: number): number {
    if (!this.danTargets) {
      const mb = this.wiring.mb, lists: number[][] = Array.from({ length: this.wiring.nD }, () => []);
      for (let i = 0; i < mb.dm.length; i += 3) lists[mb.dm[i]].push(mb.dm[i + 1]);
      this.danTargets = lists.map(l => Int16Array.from(l));
    }
    const l = this.danTargets[d];
    if (l.length) return l[Math.floor(Math.random() * l.length)];
    // DANs without MBON synapses in this dataset: fly to the compartment they belong to
    const v = this.wiring.valence;
    for (let tries = 0; tries < 30; tries++) { const m = Math.floor(Math.random() * v.length); if ((kind === 0 && v[m] < 0) || (kind === 1 && v[m] > 0)) return m; }
    return -1;
  }
  private stepParticles(L: Layout, dtMs: number) {
    for (let i = 0; i < P; i++) {
      if (this.pl[i] <= 0) continue;
      this.pt[i] += dtMs;
      const u = Math.min(1, this.pt[i] / this.pl[i]);
      const m = this.pm[i], d = this.pd[i];
      const sx = L.dan[d * 2], sy = L.dan[d * 2 + 1], tx = L.mbon[m * 2], ty = L.mbon[m * 2 + 1];
      const e = u * u * (3 - 2 * u);
      const x = sx + (tx - sx) * e, y = sy + (ty - sy) * e + Math.sin(u * Math.PI) * (this.pk[i] === 0 ? 10 : -10);
      const a = u < 0.15 ? u / 0.15 : u > 0.85 ? (1 - u) / 0.15 : 1;
      this.sprite(x, y, 6, this.pk[i] === 0 ? GOLD : VIOLET, 0.85 * a);
      if (u >= 1) this.pl[i] = 0;
    }
  }

  private tint = new Map<string, HTMLCanvasElement>();
  private sprite(cx: number, cy: number, r: number, col: string, a: number) {
    let s = this.tint.get(col);
    if (!s) { s = makeGlow(col); this.tint.set(col, s); }
    const x = this.ctx;
    x.globalAlpha = Math.max(0, Math.min(1, a));
    x.drawImage(s, cx - r, cy - r, r * 2, r * 2);
    x.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ helpers
function makeGlow(col = '#ffffff'): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, hexA(col, 1)); g.addColorStop(0.25, hexA(col, 0.55)); g.addColorStop(1, hexA(col, 0));
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}
export function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
function roundRect(x: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, r: number) {
  x.beginPath();
  x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
}
function arrow(x: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  x.beginPath(); x.moveTo(x1, y1); x.lineTo(x1 - 7 * Math.cos(a - 0.45), y1 - 7 * Math.sin(a - 0.45));
  x.moveTo(x1, y1); x.lineTo(x1 - 7 * Math.cos(a + 0.45), y1 - 7 * Math.sin(a + 0.45)); x.stroke();
}
const bez = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
const w5177 = (n: number, lang: Lang) => n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US');
