// Tiny synthesized sound effects (no audio files needed).
import { Music } from './music';
import { limiterCurve } from '../../shared/calm';
import { nextVariant } from '../../shared/juice';
import { isMuted, onCalmChange } from './calm';
export let music: Music | null = null;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const MASTER_GAIN = 0.35;
export const muted = () => isMuted();
export function initAudio() {
  if (ctx) return;
  try {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = isMuted() ? 0 : MASTER_GAIN;
    // U16 master bus: compressor (tames loud cues) then a soft clip whose curve never exceeds -12 dBFS (shared/calm.ts)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.25;
    const clip = ctx.createWaveShaper(); clip.curve = limiterCurve() as Float32Array<ArrayBuffer>; clip.oversample = '2x';
    master.connect(comp); comp.connect(clip); clip.connect(ctx.destination);
    music = new Music(ctx, master);
  } catch { ctx = null; }
}
onCalmChange(() => { if (master) master.gain.value = isMuted() ? 0 : MASTER_GAIN; });

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.5, slideTo?: number, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol = 0.4, cutoff = 900) {
  if (!ctx || !master) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}
/** One of n variants, never the same twice in a row. */
const lastVar: Record<string, number> = {};
const variant = (name: string, n: number) => (lastVar[name] = nextVariant(n, lastVar[name] ?? -1));
export const sfx = {
  coin: () => { tone(988, 0.08, 'square', 0.18); tone(1319, 0.18, 'square', 0.18, undefined, 0.07); },
  big: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.3, undefined, i * 0.07)); },
  zap: () => { const k = [1, 0.92, 1.09, 1.18][variant('zap', 4)]; tone(1400 * k, 0.18, 'sawtooth', 0.22, 180 * k); },
  hit: () => { noise(0.15, 0.5); tone(220, 0.15, 'square', 0.2, 90); },
  hurt: () => { const k = [1, 0.88, 1.12][variant('hurt', 3)]; tone(300 * k, 0.25, 'triangle', 0.5, 80 * k); noise(0.2, 0.3); },
  buy: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, 'sine', 0.35, undefined, i * 0.08)); },
  jump: (air = false) => { const k = [1, 0.94, 1.07][variant('jump', 3)] * (air ? 1.35 : 1); tone(330 * k, 0.15, 'sine', 0.25, 660 * k); },
  poof: () => { noise(0.3, 0.4); tone(600, 0.3, 'sine', 0.2, 1500); },
  revive: () => { [523, 784, 1047].forEach((f, i) => tone(f, 0.3, 'sine', 0.35, undefined, i * 0.1)); },
  err: () => tone(160, 0.2, 'square', 0.2),
  thunder: (v = 1) => { noise(1.6, 0.6 * v); tone(55, 1.4, 'sine', 0.5 * v, 30); },
  whoosh: () => { noise(2.5, 0.25); tone(900, 2.5, 'sine', 0.12, 120); },
  boom: (v = 1) => { noise(1.2, 0.9 * v); tone(70, 1.0, 'sine', 0.8 * v, 25); tone(140, 0.4, 'square', 0.2 * v, 40); },
  freeze: () => { tone(2200, 0.25, 'sine', 0.2, 900); tone(3300, 0.3, 'triangle', 0.1, 1500, 0.05); },
  teleport: () => { tone(300, 0.4, 'sine', 0.3, 1800); tone(450, 0.4, 'triangle', 0.15, 2400, 0.05); },
  cloak: () => tone(800, 0.5, 'sine', 0.2, 200),
  diamond: () => { [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.3, 'triangle', 0.3, undefined, i * 0.06)); },
  radio: () => { tone(1200, 0.06, 'square', 0.12); tone(1600, 0.06, 'square', 0.12, undefined, 0.08); },
  /** v 0..1: how hard the landing is */
  land: (v = 0.5) => { const k = [1, 0.85, 1.15][variant('land', 3)]; noise(0.08, 0.1 + v * 0.12, 900 * k); tone(120 * k, 0.09, 'sine', 0.12 + v * 0.25, 55); },
  tapGlass: () => { tone(1900, 0.07, 'sine', 0.22, 1500); tone(2850, 0.05, 'sine', 0.1); },
  dash: () => { noise(0.18, 0.3); tone(500, 0.15, 'sine', 0.12, 1400); },
  hitBot: (v = 1) => {
    const i = variant('hitBot', 4), k = [1, 0.84, 1.14, 1.3][i];
    tone(520 * k, 0.08, i % 2 ? 'triangle' : 'square', (i % 2 ? 0.3 : 0.18) * v, 260 * k); noise(0.06, 0.25 * v, 900 + i * 300); tone(150 * k, 0.09, 'sine', 0.3 * v, 60);
  },
  /** A monster is beaten: a low pop, then a small happy "ta-da". Big monsters sound lower. */
  defeat: (v = 1, big = false) => {
    const k = [1, 0.94, 1.06][variant('defeat', 3)] * (big ? 0.7 : 1);
    tone(210 * k, big ? 0.3 : 0.18, 'sine', 0.55 * v, 50); noise(big ? 0.25 : 0.12, 0.35 * v, 1400);
    tone(587 * k, 0.1, 'triangle', 0.3 * v, undefined, 0.07); tone(880 * k, 0.2, 'triangle', 0.3 * v, undefined, 0.15);
  },
  alarm: () => { [880, 660, 880, 660].forEach((f, i) => tone(f, 0.16, 'square', 0.2, undefined, i * 0.18)); },
  ping: (danger = false) => { tone(danger ? 740 : 1175, 0.12, 'sine', 0.3); tone(danger ? 554 : 1568, 0.2, 'sine', 0.25, undefined, 0.12); },
  /** Fly School yuck drop: a soft, silly "bloop-blep" (safety S12: comic, quiet, no buzz, no noise burst) */
  yuck: () => { tone(420, 0.16, 'sine', 0.22, 210); tone(260, 0.2, 'sine', 0.2, 390, 0.17); },
  mission: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.3, undefined, i * 0.09)); },
  /** 🌗 the flip: a soft slide up (there) or down (home). Quiet on purpose. */
  flip: (there: boolean) => { tone(there ? 330 : 660, 0.5, 'sine', 0.2, there ? 660 : 330); tone(there ? 495 : 990, 0.6, 'sine', 0.1, there ? 990 : 495, 0.06); },
  /** 👁 the peek lens opens: one very quiet drop */
  peek: () => tone(620, 0.22, 'sine', 0.07, 760),
  /** 🌗 the next light · a flower opens · somebody sleepy looks out: quiet notes */
  glowLight: () => tone(440, 0.25, 'sine', 0.09, 550),
  glowBloom: () => { tone(523, 0.4, 'sine', 0.12); tone(784, 0.5, 'sine', 0.09, undefined, 0.12); },
  glowPeep: () => { tone(300, 0.16, 'sine', 0.12, 380); tone(380, 0.2, 'sine', 0.1, 330, 0.18); },
  /** 🌗 the places of Glowside: a note of a five-note scale, a soft whoosh, a warm low hum, a small "clop". All quiet. */
  glowNote: (i: number) => { const f = 262 * 2 ** (Math.floor(i / 5) + [0, 2, 4, 7, 9][i % 5] / 12); tone(f, 0.7, 'sine', 0.2); tone(f * 2, 0.4, 'sine', 0.06); },
  glowPuff: () => noise(0.5, 0.08, 500),
  glowLava: () => { tone(98, 0.6, 'sine', 0.22, 130); tone(196, 0.5, 'sine', 0.08, 260); },
  glowOpen: () => { tone(220, 0.09, 'triangle', 0.2, 160); tone(523, 0.3, 'sine', 0.1, undefined, 0.12); },
  /** 🐚 Tide Shore: one soft chime when something is seen or found; a quiet echo under the Sea Arch (three fading drops) */
  shoreChime: () => { tone(1319, 0.5, 'sine', 0.16); tone(1976, 0.7, 'sine', 0.1, undefined, 0.12); },
  shoreEcho: () => { [0, 0.24, 0.48, 0.72].forEach((d, i) => tone(392 - i * 6, 0.32, 'sine', 0.16 * 0.55 ** i, 330, d)); },
};
