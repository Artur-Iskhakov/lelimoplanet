// 💡 Inventor's Workshop (TRIZ): solve "impossible" problems — contradictions — with inventor's tricks.
// TRIZ (Genrich Altshuller): don't settle for a compromise; find a trick that gives BOTH things you want.
// Every puzzle here comes from life on Leo Planet.
import type { Level, Task, TrizHint } from './types';

type Rng = () => number;
type Gen = (r: Rng, level: Level) => Task;
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

/** Inventor's tricks (a child-friendly subset of the 40 TRIZ principles). */
export const TRICKS = {
  segmentation: { name: 'Break it into parts', n: 1 },
  takingOut: { name: 'Take out the part you need', n: 2 },
  localQuality: { name: 'Make each part different', n: 3 },
  nesting: { name: 'Put one thing inside another', n: 7 },
  priorAction: { name: 'Do it in advance', n: 10 },
  cushion: { name: 'Cushion in advance', n: 11 },
  inversion: { name: 'Do it the other way round', n: 13 },
  dynamics: { name: 'Make it change (fold, move, adapt)', n: 15 },
  feedback: { name: 'Feedback (let it check itself)', n: 23 },
  selfService: { name: 'Let it serve itself', n: 25 },
  copying: { name: 'Use a copy instead', n: 26 },
  phase: { name: 'Change the state (melt, freeze, boil)', n: 36 },
} as const;
export type Trick = keyof typeof TRICKS;

/** Separation: where the two wishes can live apart. */
export const SEPARATIONS = ['in TIME (one now, the other later)', 'in SPACE (one here, the other there)', 'by CONDITION (only for some things)', 'between the PARTS and the WHOLE'] as const;

interface Puzzle {
  /** the thing and the two wishes that fight */
  thing: string; want: string; but: string;
  /** the trick that solves it, the idea, and the separation type (index into SEPARATIONS; -1 = not a clear separation) */
  trick: Trick; idea: string; sep: number;
  /** other tricks that also fit — never shown as wrong answers */
  also?: Trick[];
  /** a compromise Bolt-9 might choose (gives a bit of both — not a solution) */
  compromise: string;
}

export const PUZZLES: Puzzle[] = [
  { thing: 'the Landing Pad', want: 'BIG, so the big ship can land safely', but: 'SMALL, so it leaves room for the base', trick: 'dynamics', idea: 'a pad that unfolds only when a ship comes in', sep: 0, compromise: 'make the pad medium-sized' },
  { thing: 'a Solar Panel', want: 'to give power ALL the time', but: 'the Sun is gone at night', trick: 'priorAction', also: ['cushion'], idea: 'charge a Battery during the day and use it at night', sep: 0, compromise: 'build twice as many panels' },
  { thing: 'a base Wall', want: 'to BLOCK monsters', but: 'to LET your own team walk through', trick: 'feedback', also: ['dynamics'], idea: 'a Gate that opens only for your team', sep: 2, compromise: 'make the wall half as long' },
  { thing: 'the rocket', want: 'to carry LOTS of fuel to fly far', but: 'fuel is heavy, and a heavy rocket needs even more fuel', trick: 'segmentation', idea: 'a rocket in stages: empty tanks drop off', sep: 3, compromise: 'take half the fuel and fly half as far' },
  { thing: 'a space suit', want: 'THICK to protect you', but: 'THIN so you can bend and run', trick: 'localQuality', also: ['segmentation'], idea: 'hard plates on the chest and soft joints at the knees', sep: 1, compromise: 'make the whole suit medium-thick' },
  { thing: 'the Laser Turret', want: 'to SHOOT every intruder', but: 'to NEVER hit your friends', trick: 'feedback', idea: 'a friend-detector that checks each target first', sep: 2, compromise: 'shoot only half the time' },
  { thing: 'the Water Pump', want: 'WATER for the colony', but: 'the water here is frozen ice', trick: 'phase', idea: 'melt the ice with heat from the machines', sep: 0, compromise: 'pump less water' },
  { thing: 'the Greenhouse glass', want: 'to let LIGHT in for the plants', but: 'to stop METEORS from breaking it', trick: 'dynamics', also: ['cushion', 'feedback'], idea: 'a force field that switches on only during storms', sep: 0, compromise: 'make the glass a little darker' },
  { thing: 'the Coin Magnet', want: 'to pull coins from FAR away', but: 'not to pull rocks and bolts too', trick: 'takingOut', also: ['localQuality', 'feedback'], idea: 'a magnet tuned only to Levi Coin metal', sep: 2, compromise: 'make the magnet weaker' },
  { thing: 'the Habitat Dome', want: 'BIG inside for many colonists', but: 'SMALL outside so it is easy to heat and protect', trick: 'nesting', also: ['localQuality'], idea: 'rooms dug under the dome — big inside, small outside', sep: 1, compromise: 'make it medium and colder' },
  { thing: 'the Fuel Plant', want: 'to make fuel FAST', but: 'it needs a person to fill the ice in all the time', trick: 'selfService', idea: 'the Mine pushes ice straight into the plant by itself', sep: -1, compromise: 'make fuel only when someone is there' },
  { thing: 'a new building', want: 'to TEST it in a monster siege', but: 'not to lose a real building', trick: 'copying', idea: 'test a model in Dr. Molly\'s computer first', sep: -1, compromise: 'test it only a little' },
  { thing: 'the Command Beacon', want: 'to be EASY for your team to reach', but: 'HARD for raiders to reach', trick: 'nesting', also: ['inversion', 'localQuality'], idea: 'put it in the middle and the walls outside — the raiders must get through everything', sep: 1, compromise: 'put it half-way to the edge' },
];

const HINT: TrizHint = { principle: 'Contradiction', text: 'Don\'t pick "a bit of both" (a compromise). Look for a trick that gives you BOTH wishes fully.' };
const base = (level: Level, prompt: string, hint: string) => ({ topic: 'triz' as const, level, prompt, hint, triz: HINT });

/** 3 wrong tricks + the right one, in a random order. */
function trickChoices(r: Rng, right: Trick, also: Trick[] = []) {
  const others = (Object.keys(TRICKS) as Trick[]).filter(t => t !== right && !also.includes(t)).sort(() => r() - 0.5).slice(0, 3);
  const all = [right, ...others].sort(() => r() - 0.5);
  return { choices: all.map(t => TRICKS[t].name), answer: all.indexOf(right) };
}
function shuffled(r: Rng, steps: string[]) {
  let idx = steps.map((_, i) => i);
  for (let k = 0; k < 10 && idx.every((v, i) => v === i); k++) idx = [...idx].sort(() => r() - 0.5);
  return { items: idx.map(i => steps[i]), answer: steps.map((_, i) => idx.indexOf(i)) };
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const contradiction = (p: Puzzle) => `${cap(p.thing)}: we want it ${p.want} — but ${p.but}.`;

// calculation-style tasks (also used for the worked example in the lesson)
export const TRIZ_CALC: Gen[][] = [
  [ // Cadet: pick the trick
    (r, l) => {
      const p = pick(r, PUZZLES), c = trickChoices(r, p.trick, p.also);
      return { ...base(l, `Inventor's puzzle: ${contradiction(p)} Which inventor's trick solves it?`, 'Find the trick that gives BOTH wishes.'), kind: 'choice', ...c,
        steps: [`The fight: ${p.want} ⚔️ ${p.but}.`, `A compromise ("${p.compromise}") gives only a bit of each.`, `Trick: ${TRICKS[p.trick].name} → ${p.idea}. Both wishes come true!`] };
    },
    (r, l) => {
      const p = pick(r, PUZZLES);
      const others = PUZZLES.filter(q => q !== p).sort(() => r() - 0.5).slice(0, 2).map(q => q.idea);
      const all = [p.idea, p.compromise, ...others].sort(() => r() - 0.5);
      return { ...base(l, `${contradiction(p)} Which is a real INVENTOR's solution (not a compromise)?`, 'A compromise gives a bit of both. A solution gives both fully.'), kind: 'choice', choices: all, answer: all.indexOf(p.idea),
        mistakes: [{ value: all.indexOf(p.compromise), why: `"${p.compromise}" is a compromise: a bit of each wish, but neither is fully true.` }],
        steps: [`"${p.compromise}" is a compromise — half good, half bad.`, `"${p.idea}" gives both wishes: that is the inventor's way.`] };
    },
  ],
  [ // Engineer: name the contradiction, pick the trick
    (r, l) => {
      const p = pick(r, PUZZLES), c = trickChoices(r, p.trick, p.also);
      return { ...base(l, `Technical contradiction: if we improve one thing, another gets worse. ${contradiction(p)} Which TRIZ principle fits best?`, 'Ask: what if each part, or each moment, could be different?'), kind: 'choice', ...c,
        steps: [`Improve: ${p.want}. Gets worse: ${p.but}.`, `Principle #${TRICKS[p.trick].n} "${TRICKS[p.trick].name}": ${p.idea}.`] };
    },
    (r, l) => {
      const p = pick(r, PUZZLES);
      const choices = [`${p.want.split(',')[0]} vs ${p.but.split(',')[0]}`, `${p.thing} vs its price`, `${p.thing} vs its colour`, 'there is no contradiction'];
      const all = [...choices].sort(() => r() - 0.5);
      return { ...base(l, `${contradiction(p)} What are the two wishes that FIGHT each other?`, 'Find the two wishes that cannot both be true in a normal design.'), kind: 'choice', choices: all, answer: all.indexOf(choices[0]),
        steps: [`The two wishes: ${choices[0]}.`, `A TRIZ trick then removes the fight: ${p.idea}.`] };
    },
  ],
  [ // Scientist: separation principles
    (r, l) => {
      const p = pick(r, PUZZLES.filter(q => q.sep >= 0));
      const all = [...SEPARATIONS].map((s, i) => ({ s, i })).sort(() => r() - 0.5);
      return { ...base(l, `Physical contradiction: ${contradiction(p)} The solution "${p.idea}" separates the two wishes… how?`, 'Do the two wishes live at different TIMES, in different PLACES, for different THINGS, or in parts vs the whole?'), kind: 'choice', choices: all.map(x => `Separation ${x.s}`), answer: all.findIndex(x => x.i === p.sep),
        steps: [`"${p.idea}"`, `→ separation ${SEPARATIONS[p.sep]}.`] };
    },
    (r, l) => {
      const p = pick(r, PUZZLES), c = trickChoices(r, p.trick, p.also);
      return { ...base(l, `Ideal Final Result: the best system does the job by itself, with nothing extra. ${contradiction(p)} Which principle leads closest to the ideal?`, 'Ideal = all the good, none of the cost.'), kind: 'choice', ...c,
        steps: [`Ideal: ${p.want} AND not ${p.but.replace(/^.*?(,|—)/, '').trim() || 'the problem'}.`, `#${TRICKS[p.trick].n} ${TRICKS[p.trick].name}: ${p.idea}.`] };
    },
  ],
];

const BOLT = 'Robot Bolt-9 solved this problem, but made a mistake. Tap the line where Bolt-9 FIRST went wrong.';
const ORDER: TrizHint = { principle: 'Prior action', text: 'What must you know BEFORE you can do each step? That step comes first.' };

// "think" tasks: find Bolt's compromise, put the inventor's method in order
export const TRIZ_THINK: Gen[][] = [
  [
    (r, l) => {
      const p = pick(r, PUZZLES);
      const work = [`We want it ${p.want.split(',')[0]}.`, `But: ${p.but.split(',')[0]}.`, `Bolt's answer: ${p.compromise}. Done!`];
      return { ...base(l, `${BOLT}\nProblem: ${contradiction(p)}`, 'Is the last idea really an invention — or only a bit of both?'), triz: ORDER, kind: 'mistake', work, answer: 2,
        steps: [`Line 3 is a compromise: neither wish is fully true.`, `Inventor's answer: ${p.idea}.`] };
    },
    (r, l) => {
      const steps = ['Say what is wrong', 'Find the two wishes that fight', 'Think of a trick that gives both'];
      const { items, answer } = shuffled(r, steps);
      return { ...base(l, 'How does an inventor think? Put the steps in order.', 'First you must know the problem.'), triz: ORDER, kind: 'order', items, answer, steps: [steps.join(' → ')] };
    },
  ],
  [
    (r, l) => {
      const p = pick(r, PUZZLES);
      const work = [`We want: ${p.want.split(',')[0]}. But: ${p.but.split(',')[0]}.`, `That is a technical contradiction.`, `Solution: ${p.compromise} — the best we can do.`, `Principle used: none needed.`];
      return { ...base(l, `${BOLT}\nProblem: ${contradiction(p)}`, 'TRIZ never accepts "the best we can do" too early.'), triz: ORDER, kind: 'mistake', work, answer: 2,
        steps: [`Line 3 settles for a compromise.`, `Principle #${TRICKS[p.trick].n} "${TRICKS[p.trick].name}": ${p.idea}.`] };
    },
    (r, l) => {
      const steps = ['Write the problem in one sentence', 'Find the two wishes that fight', 'Imagine the ideal result (both wishes, nothing extra)', 'Try inventor\'s tricks', 'Check the idea really gives both wishes'];
      const { items, answer } = shuffled(r, steps);
      return { ...base(l, 'Put the inventor\'s method (TRIZ) in order.', 'You can only find the fight after you know the problem.'), triz: ORDER, kind: 'order', items, answer, steps: [steps.join(' → ')] };
    },
  ],
  [
    (r, l) => {
      const steps = ['State the technical contradiction (improve A, B gets worse)', 'Turn it into a physical contradiction (the part must be X and not-X)', 'Choose a separation: time, space, condition or parts', 'Apply a matching principle', 'Compare with the Ideal Final Result'];
      const { items, answer } = shuffled(r, steps);
      return { ...base(l, 'Order the steps of solving a contradiction (a short ARIZ).', 'A physical contradiction comes from a technical one.'), triz: ORDER, kind: 'order', items, answer, steps: [steps.join(' → ')] };
    },
    (r, l) => {
      const p = pick(r, PUZZLES.filter(q => q.sep > 0));
      const work = [`Physical contradiction in ${p.thing}: ${p.want.split(',')[0]} AND ${p.but.split(',')[0]}.`, `Idea: ${p.idea}.`, `This separates the wishes in TIME.`, `So the Ideal Final Result is reached.`];
      return { ...base(l, `${BOLT}\nProblem: ${contradiction(p)}`, 'Where or when does each wish live in this idea?'), triz: ORDER, kind: 'mistake', work, answer: 2,
        steps: [`Line 3 is wrong: "${p.idea}" separates the wishes ${SEPARATIONS[p.sep]}.`] };
    },
  ],
];
