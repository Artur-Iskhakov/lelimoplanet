// Tiny synthesized sound effects (no audio files needed).
import { Music } from './music';
import { limiterCurve } from '../../shared/calm';
import { isMuted, onCalmChange, setMuted } from './calm';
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
export function toggleMute() { setMuted(!isMuted()); return isMuted(); }

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.5, slideTo?: number, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol = 0.4) {
  if (!ctx || !master) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}
export const sfx = {
  coin: () => { tone(988, 0.08, 'square', 0.18); tone(1319, 0.18, 'square', 0.18, undefined, 0.07); },
  big: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.3, undefined, i * 0.07)); },
  zap: () => tone(1400, 0.18, 'sawtooth', 0.22, 180),
  hit: () => { noise(0.15, 0.5); tone(220, 0.15, 'square', 0.2, 90); },
  hurt: () => { tone(300, 0.25, 'triangle', 0.5, 80); noise(0.2, 0.3); },
  buy: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, 'sine', 0.35, undefined, i * 0.08)); },
  jump: () => tone(330, 0.15, 'sine', 0.25, 660),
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
  land: () => noise(0.08, 0.15),
  tapGlass: () => { tone(1900, 0.07, 'sine', 0.22, 1500); tone(2850, 0.05, 'sine', 0.1); },
  dash: () => { noise(0.18, 0.3); tone(500, 0.15, 'sine', 0.12, 1400); },
  hitBot: () => { tone(520, 0.08, 'square', 0.18, 260); noise(0.06, 0.25); },
  alarm: () => { [880, 660, 880, 660].forEach((f, i) => tone(f, 0.16, 'square', 0.2, undefined, i * 0.18)); },
  ping: (danger = false) => { tone(danger ? 740 : 1175, 0.12, 'sine', 0.3); tone(danger ? 554 : 1568, 0.2, 'sine', 0.25, undefined, 0.12); },
  /** Fly School yuck drop: a soft, silly "bloop-blep" (safety S12: comic, quiet, no buzz, no noise burst) */
  yuck: () => { tone(420, 0.16, 'sine', 0.22, 210); tone(260, 0.2, 'sine', 0.2, 390, 0.17); },
  mission: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.3, undefined, i * 0.09)); },
};
