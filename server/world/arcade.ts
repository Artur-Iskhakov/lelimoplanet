// World system: ⚡ Molly Arcade — a 60-second maths race against Molly's ghost, checked on the server.
import { ARCADE_SECONDS, ARCADE_STAR_WINS_PER_DAY, ARCADE_WIN_STARS, arcadeSet, dayKey, mollyTarget } from '../../shared/arcade';
import type { World } from '../room';
import type { Player } from './common';

const REVEAL = process.env.LEO_TEST_REVEAL_ANSWERS === '1'; // automated tests only
const MIN_GAP = 0.25; // seconds between answers (nobody types faster; stops scripts)

function arcadeState(p: Player) {
  const A = (p.profile.arcade ??= { best: [0, 0, 0], day: dayKey(), wins: 0, played: 0 });
  if (A.day !== dayKey()) { A.day = dayKey(); A.wins = 0; }
  return A;
}

function onArcade(this: World, p: Player, act: 'start' | 'answer' | 'end' | 'quit', a?: number) {
  const t = this.time;
  if (act === 'start') {
    if (!p.studying) return this.err(p, 'The Arcade is in the Math & Engineering Lab of the Molly Institute.');
    const level = (Math.max(0, p.profile.learn.level) as 0 | 1 | 2), A = arcadeState(p);
    const qs = arcadeSet(level, Math.floor(Math.random() * 2 ** 31));
    p.arcade = { qs, i: 0, right: 0, endsAt: t + ARCADE_SECONDS, level, target: mollyTarget(A.best[level] ?? 0, level), lastAt: 0 };
    this.send(p, { t: 'arcade', state: 'q', q: qs[0].q, ans: REVEAL ? qs[0].a : undefined, i: 0, right: 0, secsLeft: ARCADE_SECONDS, molly: p.arcade.target });
    return;
  }
  const R = p.arcade; if (!R) return;
  if (act === 'quit') { p.arcade = undefined; return; }
  if (t > R.endsAt + 1.5 || act === 'end') {
    if (t < R.endsAt - 1) return; // "end" only when the time is really up
    return this.arcadeFinish(p);
  }
  if (act !== 'answer' || a === undefined || t - R.lastAt < MIN_GAP) return;
  R.lastAt = t;
  const q = R.qs[R.i], ok = Math.abs(a - q.a) < 1e-6;
  if (ok) R.right++;
  R.i++;
  if (R.i >= R.qs.length) return this.arcadeFinish(p);
  this.send(p, { t: 'arcade', state: 'q', q: R.qs[R.i].q, ans: REVEAL ? R.qs[R.i].a : undefined, i: R.i, right: R.right, secsLeft: Math.max(0, Math.ceil(R.endsAt - t)), molly: R.target, last: { ok, answer: q.a } });
}

function arcadeFinish(this: World, p: Player) {
  const R = p.arcade!; p.arcade = undefined;
  const A = arcadeState(p), L = p.profile.learn;
  const win = R.right > R.target;
  const newBest = R.right > (A.best[R.level] ?? 0);
  if (newBest) A.best[R.level] = R.right;
  A.played++;
  let stars = 0;
  if (win && A.wins < ARCADE_STAR_WINS_PER_DAY) { A.wins++; stars = ARCADE_WIN_STARS; L.stars += stars; L.starsTotal += stars; }
  // 🏆 the family board: best scores at this level
  const top = this.store.all().filter(x => (x.arcade?.best?.[R.level] ?? 0) > 0)
    .map(x => ({ name: x.name, best: x.arcade!.best[R.level] })).sort((a, b) => b.best - a.best).slice(0, 5);
  this.send(p, { t: 'arcade', state: 'done', right: R.right, secsLeft: 0, molly: R.target, win, stars, best: A.best[R.level], newBest, top, starsLeft: Math.max(0, ARCADE_STAR_WINS_PER_DAY - A.wins) });
  if (newBest && R.right >= 10) this.sys(`⚡ ${p.profile.name} set a new Molly Arcade record: ${R.right} answers in a minute!`);
  this.metric(p, 'arcade', R.right, `L${R.level} ${win ? 'win' : 'lose'} vs ${R.target}`);
  this.metric(p, 'arcade_race', 1);
  this.store.markDirty(p.profile.name);
  this.sendYou(p);
}

declare module '../room' { interface World { onArcade: typeof onArcade; arcadeFinish: typeof arcadeFinish } }
export const arcadeMethods = { onArcade, arcadeFinish };
