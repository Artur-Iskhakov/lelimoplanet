// 🪱🪰 Worm Lab, "Fly or worm?": the same question to two animals, side by side. Pure rules + the one round that runs on two live models.
// The smell lesson: the worm answer comes from smell.ts, the fly answer from the Neuro Lab learning centre (neuro/mushroom.ts) on
// the real FlyWire wiring. The other three rounds are drawings of known facts (science/claims.json), not models, and the page says so.
import { ODORS, odorVector } from '../neuro/odors';
import { MushroomBody } from '../neuro/mushroom';
import type { MBData } from '../neuro/types';
import type { WormData } from './brain';
import { SmellBrain } from './smell';

export const ROUNDS = ['shadow', 'cells', 'lesson', 'sleep'] as const;
export type Round = (typeof ROUNDS)[number];
export const WHO = ['fly', 'both', 'worm'] as const;
export type Who = (typeof WHO)[number];
export const ANSWER: Record<Round, Who> = { shadow: 'fly', cells: 'worm', lesson: 'both', sleep: 'both' };

export class Duel {
  i = 0; picked: Who | null = null; hits: boolean[] = [];
  start() { this.i = 0; this.picked = null; this.hits = []; }
  get round(): Round { return ROUNDS[this.i]; }
  get done() { return this.hits.length >= ROUNDS.length; }
  pick(w: Who): boolean { if (this.picked) return false; this.picked = w; this.hits.push(w === ANSWER[this.round]); return true; }
  next(): boolean { if (!this.picked || this.done) return false; this.i++; this.picked = null; return true; }
}

/** how much each model likes the lesson smell before and after the same lesson, -1 … 1 */
export interface LessonResult { fly: [number, number]; worm: [number, number] }
export function bothLearn(fly: MBData, worm: WormData): LessonResult {
  const mb = new MushroomBody(fly), smell = odorVector(mb.data.glomeruli, { blue: 1 }), air = new Float32Array(smell.length), none = { pam: 0, ppl1: 0 };
  const run = (s: number, o: Float32Array, r: typeof none) => { for (let t = 0; t < s * 1000; t += 20) mb.step(20, o, r); };
  const f0 = mb.probe(smell).valence;
  for (let k = 0; k < 3; k++) { run(0.5, smell, none); run(1, smell, { pam: 0, ppl1: 1 }); run(4, air, none); }
  const w = new SmellBrain(worm), w0 = w.likes; w.lesson();
  return { fly: [f0, mb.probe(smell).valence], worm: [w0, w.likes] };
}
export const LESSON_SMELL = ODORS.find(o => o.id === 'blue')!;
