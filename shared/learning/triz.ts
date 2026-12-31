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
  thing: string;
  /** the contradiction as a whole sentence after "Thing: " */
  story: string;
  /** what we want (after "We want: "), what goes wrong (after "The trouble: "), the two sides ("A vs B") and the ideal result (after "Ideal: ").
   *  Every sentence is written out by hand: gluing halves of sentences together made nonsense. */
  want: string; trouble: string; fight: string; ideal: string;
  /** the trick that solves it, the idea, and the separation type (index into SEPARATIONS; -1 = not a clear separation) */
  trick: Trick; idea: string; sep: number;
  /** other tricks that also fit — never shown as wrong answers */
  also?: Trick[];
  /** a compromise Bolt-9 might choose (gives a bit of both — not a solution) */
  compromise: string;
}

export const PUZZLES: Puzzle[] = [
  { thing: 'the Landing Pad', story: 'it must be BIG, so the big ship can land safely — but it must be SMALL, so there is room for the base.',
    want: 'a BIG pad, so the big ship can land safely', trouble: 'a big pad leaves no room for the base', fight: 'BIG for the ship vs SMALL for the base', ideal: 'a pad that is big when a ship lands and takes no room the rest of the time',
    trick: 'dynamics', idea: 'a pad that unfolds only when a ship comes in', sep: 0, compromise: 'make the pad medium-sized' },
  { thing: 'a Solar Panel', story: 'it must give power ALL the time — but at night the Sun is gone.',
    want: 'power ALL the time', trouble: 'at night there is no Sun', fight: 'power at NIGHT vs a panel that needs the SUN', ideal: 'power day and night from the same sunlight',
    trick: 'priorAction', also: ['cushion'], idea: 'charge a Battery during the day and use it at night', sep: 0, compromise: 'build twice as many panels' },
  { thing: 'a base Wall', story: 'it must BLOCK monsters — but it must LET your own team walk through.',
    want: 'a wall that BLOCKS monsters', trouble: 'a closed wall also stops your own team', fight: 'BLOCK monsters vs LET your team through', ideal: 'monsters stay out and your team walks through, with no guard at the wall',
    trick: 'feedback', also: ['dynamics'], idea: 'a Gate that opens only for your team', sep: 2, compromise: 'make the wall half as long' },
  { thing: 'the rocket', story: 'it must carry LOTS of fuel to fly far — but fuel is heavy, and a heavy rocket needs even more fuel.',
    want: 'LOTS of fuel to fly far', trouble: 'fuel is heavy, and a heavy rocket needs even more fuel', fight: 'LOTS of fuel vs a LIGHT rocket', ideal: 'the rocket flies far and never carries weight it does not need',
    trick: 'segmentation', idea: 'a rocket in stages: empty tanks drop off', sep: 3, compromise: 'take half the fuel and fly half as far' },
  { thing: 'a space suit', story: 'it must be THICK to protect you — but it must be THIN so you can bend and run.',
    want: 'a THICK suit that protects you', trouble: 'in a thick suit you cannot bend and run', fight: 'THICK to protect vs THIN to bend', ideal: 'a suit that protects you fully and still bends easily',
    trick: 'localQuality', also: ['segmentation'], idea: 'hard plates on the chest and soft joints at the knees', sep: 1, compromise: 'make the whole suit medium-thick' },
  { thing: 'the Laser Turret', story: 'it must SHOOT every intruder — but it must NEVER hit your friends.',
    want: 'a turret that SHOOTS every intruder', trouble: 'a turret that shoots at everything also hits your friends', fight: 'SHOOT every intruder vs NEVER hit a friend', ideal: 'every intruder is hit and no friend ever is — the turret tells them apart by itself',
    trick: 'feedback', idea: 'a friend-detector that checks each target first', sep: 2, compromise: 'shoot only half the time' },
  { thing: 'the Water Pump', story: 'it must pump WATER for the colony — but the water here is frozen: hard ice.',
    want: 'WATER for the colony', trouble: 'the water here is frozen, and a pump cannot pump ice', fight: 'liquid WATER to pump vs only frozen ICE here', ideal: 'the ice turns into water by itself, with heat that was going to waste',
    trick: 'phase', idea: 'melt the ice with heat from the machines', sep: 0, compromise: 'pump less water' },
  { thing: 'the Greenhouse glass', story: 'it must let LIGHT in for the plants — but it must stop METEORS from breaking it.',
    want: 'clear glass that lets LIGHT in', trouble: 'clear glass breaks when METEORS hit it', fight: 'let LIGHT in vs keep METEORS out', ideal: 'full light for the plants, and no meteor ever breaks the glass',
    trick: 'dynamics', also: ['cushion', 'feedback'], idea: 'a force field that switches on only during storms', sep: 0, compromise: 'make the glass thicker and a little darker' },
  { thing: 'the Coin Magnet', story: 'it must pull coins from FAR away — but it must not pull rocks and bolts too.',
    want: 'a STRONG magnet that pulls coins from far away', trouble: 'a strong magnet pulls rocks and bolts too', fight: 'pull coins from FAR away vs pull NOTHING else', ideal: 'every coin comes to you, and nothing else moves',
    trick: 'takingOut', also: ['localQuality', 'feedback'], idea: 'a magnet tuned only to Levi Coin metal', sep: 2, compromise: 'make the magnet weaker' },
  { thing: 'the Habitat Dome', story: 'it must be BIG inside for many colonists — but SMALL outside, so it is easy to heat and protect.',
    want: 'a dome that is BIG inside for many colonists', trouble: 'a big dome is hard to heat and protect', fight: 'BIG inside vs SMALL outside', ideal: 'room for everyone, and nothing more to heat and protect',
    trick: 'nesting', also: ['localQuality'], idea: 'rooms dug under the dome — big inside, small outside', sep: 1, compromise: 'make it medium and colder' },
  { thing: 'the Fuel Plant', story: 'it must make fuel FAST — but a person has to fill in the ice all the time.',
    want: 'fuel made FAST, all the time', trouble: 'a person has to fill in the ice all the time', fight: 'fuel ALL the time vs NOBODY there to fill it', ideal: 'the plant gets its ice by itself — fuel all the time, and nobody has to stand there',
    trick: 'selfService', idea: 'the Mine pushes ice straight into the plant by itself', sep: -1, compromise: 'make fuel only when someone is there' },
  { thing: 'a new building', story: 'we must TEST it in a monster siege — but we must not lose a real building.',
    want: 'to TEST the building in a monster siege', trouble: 'a real siege can destroy the real building', fight: 'a REAL test vs NO lost building', ideal: 'we learn everything from the test, and nothing real gets broken',
    trick: 'copying', idea: 'test a model in Dr. Molly\'s computer first', sep: -1, compromise: 'test it only a little' },
  { thing: 'the Command Beacon', story: 'it must be EASY for your team to reach — but HARD for raiders to reach.',
    want: 'a Beacon that is EASY for your team to reach', trouble: 'what is easy to reach is easy for raiders too', fight: 'EASY to reach for your team vs HARD to reach for raiders', ideal: 'your team is always close to it, and raiders must get through everything first',
    trick: 'nesting', also: ['inversion', 'localQuality'], idea: 'put it in the middle and the walls outside — the raiders must get through everything', sep: 1, compromise: 'put it half-way to the edge' },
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
const contradiction = (p: Puzzle) => `${cap(p.thing)}: ${p.story}`;

// calculation-style tasks (also used for the worked example in the lesson)
export const TRIZ_CALC: Gen[][] = [
  [ // Cadet: pick the trick
    (r, l) => {
      const p = pick(r, PUZZLES), c = trickChoices(r, p.trick, p.also);
      return { ...base(l, `Inventor's puzzle: ${contradiction(p)} Which inventor's trick solves it?`, 'Find the trick that gives BOTH wishes.'), kind: 'choice', ...c,
        steps: [`The fight: ${p.fight}.`, `A compromise ("${p.compromise}") gives only a bit of each.`, `Trick: ${TRICKS[p.trick].name} → ${p.idea}. Both wishes come true!`] };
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
        steps: [`We want: ${p.want}. The trouble: ${p.trouble}.`, `Principle #${TRICKS[p.trick].n} "${TRICKS[p.trick].name}": ${p.idea}.`] };
    },
    (r, l) => {
      const p = pick(r, PUZZLES);
      const choices = [p.fight, `${p.thing} vs its price`, `${p.thing} vs its colour`, 'there is no contradiction'];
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
        steps: [`Ideal: ${p.ideal}.`, `#${TRICKS[p.trick].n} ${TRICKS[p.trick].name}: ${p.idea}.`] };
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
      const work = [`We want: ${p.want}.`, `The trouble: ${p.trouble}.`, `Bolt's answer: ${p.compromise}. Done!`];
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
      const work = [`We want: ${p.want}. The trouble: ${p.trouble}.`, `That is a technical contradiction.`, `Solution: ${p.compromise} — the best we can do.`, `Principle used: none needed.`];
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
      const work = [`Physical contradiction in ${p.thing}: ${p.fight}.`, `Idea: ${p.idea}.`, `This separates the wishes in TIME.`, `So the Ideal Final Result is reached.`];
      return { ...base(l, `${BOLT}\nProblem: ${contradiction(p)}`, 'Where or when does each wish live in this idea?'), triz: ORDER, kind: 'mistake', work, answer: 2,
        steps: [`Line 3 is wrong: "${p.idea}" separates the wishes ${SEPARATIONS[p.sep]}.`] };
    },
  ],
];
