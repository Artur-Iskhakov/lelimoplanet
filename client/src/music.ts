// Generative soundtrack: no audio files. Three moods that crossfade — day (calm), night (mysterious), fight (driving).
export type Mood = 'day' | 'night' | 'fight' | 'glow';

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI -> Hz

interface MoodDef { bpm: number; chords: number[][]; scale: number[]; bass: boolean; drums: boolean; pluckDensity: number; padCutoff: number; }
const MOODS: Record<Mood, MoodDef> = {
  // C major-ish, airy
  day:   { bpm: 84,  chords: [[60, 64, 67, 71], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 64]], scale: [72, 74, 76, 79, 81, 84, 86], bass: false, drums: false, pluckDensity: 0.45, padCutoff: 1800 },
  // A minor, sparse bells
  night: { bpm: 66,  chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], scale: [69, 72, 74, 76, 79, 81], bass: false, drums: false, pluckDensity: 0.2, padCutoff: 900 },
  // 🌗 the other side: F lydian, slow soft bells
  glow:  { bpm: 58,  chords: [[53, 57, 60, 64], [55, 59, 62], [52, 55, 59, 62], [50, 53, 57]], scale: [77, 79, 81, 83, 84, 88], bass: false, drums: false, pluckDensity: 0.32, padCutoff: 1200 },
  // D minor, pulse
  fight: { bpm: 124, chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], scale: [62, 65, 67, 69, 72, 74], bass: true, drums: true, pluckDensity: 0.6, padCutoff: 2400 },
};

export class Music {
  private ctx: AudioContext;
  private out: GainNode;
  private buses: Record<Mood, GainNode>;
  private mood: Mood = 'day';
  private step = 0;
  private nextTime = 0;
  private timer = 0;
  private noiseBuf: AudioBuffer;
  volume = 0.5;

  constructor(ctx: AudioContext, dest: AudioNode) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = this.volume;
    // gentle global reverb-ish echo
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.32;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(dest);
    this.out.connect(dest); this.out.connect(delay);
    this.buses = { day: ctx.createGain(), night: ctx.createGain(), fight: ctx.createGain(), glow: ctx.createGain() };
    for (const k of Object.keys(this.buses) as Mood[]) { this.buses[k].gain.value = k === 'day' ? 1 : 0; this.buses[k].connect(this.out); }
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  start() {
    if (this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  setVolume(v: number) { this.volume = v; this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2); }

  setMood(m: Mood) {
    if (m === this.mood) return;
    this.mood = m;
    const t = this.ctx.currentTime;
    for (const k of Object.keys(this.buses) as Mood[]) this.buses[k].gain.setTargetAtTime(k === m ? 1 : 0, t, k === 'fight' || m === 'fight' ? 0.6 : 2.5);
  }

  private schedule() {
    const def = MOODS[this.mood];
    const sixteenth = 60 / def.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.35) {
      this.playStep(this.mood, def, this.step, this.nextTime, sixteenth);
      this.nextTime += sixteenth;
      this.step = (this.step + 1) % (16 * 4 * 4); // 4 bars per chord × 4 chords
    }
  }

  private playStep(mood: Mood, def: MoodDef, step: number, t: number, s16: number) {
    const bus = this.buses[mood];
    const bar = Math.floor(step / 16);
    const chord = def.chords[Math.floor(bar / 4) % def.chords.length];
    const inBar = step % 16;
    if (step % 64 === 0) for (const n of chord) this.pad(bus, NOTE(n), t, s16 * 64, def.padCutoff);
    if (inBar % 2 === 0 && Math.random() < def.pluckDensity * (inBar % 4 === 0 ? 1 : 0.5)) {
      const n = def.scale[Math.floor(Math.random() * def.scale.length)];
      this.pluck(bus, NOTE(n), t, mood === 'night' || mood === 'glow' ? 1.6 : 0.6, mood === 'night' || mood === 'glow' ? 'sine' : 'triangle');
    }
    if (def.bass && inBar % 2 === 0) this.bass(bus, NOTE(chord[0] - 12), t, s16 * 1.8);
    if (def.drums) {
      if (inBar % 4 === 0) this.kick(bus, t);
      if (inBar % 4 === 2) this.hat(bus, t, 0.12);
      if (inBar === 4 || inBar === 12) this.hat(bus, t, 0.3, 1800);
    }
  }

  private pad(bus: AudioNode, f: number, t: number, dur: number, cutoff: number) {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.5;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + dur * 0.25); g.gain.linearRampToValueAtTime(0.0, t + dur);
    for (const det of [-7, 6]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.05);
    }
    lp.connect(g); g.connect(bus);
  }
  private pluck(bus: AudioNode, f: number, t: number, decay: number, type: OscillatorType) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + decay + 0.05);
  }
  private bass(bus: AudioNode, f: number, t: number, dur: number) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 420;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  private kick(bus: AudioNode, t: number) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.3);
  }
  private hat(bus: AudioNode, t: number, vol: number, hp = 7000) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    s.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol * 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + 0.08);
  }
}
