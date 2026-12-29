// 🪱 Worm Lab: three tiny tones, so a tap is answered at once for a child who does not read. Quiet, and silent when muted.
import { isMuted } from '../calm';
let ctx: AudioContext | null = null;
function tone(from: number, to: number, ms: number, at = 0) {
  if (isMuted() || typeof AudioContext === 'undefined') return;
  try {
    ctx ??= new AudioContext(); void ctx.resume();
    const t = ctx.currentTime + at / 1000, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
  } catch { /* no sound device */ }
}
export const sound = {
  touch: () => tone(420, 620, 110),
  zap: () => tone(880, 330, 260),
  win: () => { tone(523, 523, 130); tone(659, 659, 130, 130); tone(784, 784, 240, 260); },
};
