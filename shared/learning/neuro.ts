// 🧠 How a Fly Learns: the science behind the 🪰 Neuro Lab (a real fruit-fly brain, FlyWire v783 connectome).
// Numbers are the real ones from docs/FLY_MODE.md: 138,639 neurons; 5,177 Kenyon cells (KC); ~5% of KCs fire per smell
// with the APL brake; 96 MBONs; 307 PAM (reward) + 16 PPL1 (punishment) dopamine neurons. Memory = KC→MBON synapses
// get WEAKER when a smell and dopamine come together (Hige et al. 2015). Weak APL → similar smells blur (Lin et al. 2014).
// T-maze Performance Index PI = (n_A − n_B) / n (Tully & Quinn 1985). The ×0.5-per-pairing synapse is a teaching model.
import type { Level, LessonPart, Task, TopicDef, TrizHint } from './types';

type Rng = () => number;
type Gen = (r: Rng, level: Level) => Task;
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 4 });

/** Real counts from the FlyWire connectome (docs/FLY_MODE.md). */
export const FLY = { neurons: 138_639, kc: 5_177, mbon: 96, pam: 307, ppl1: 16, tau: 1.5, kcActive: 258 } as const;

const H = {
  parts: { principle: 'Segmentation', text: 'Split the big number into groups of 100 and look at ONE group.' },
  inversion: { principle: 'The other way round', text: 'Start from what you know (all the flies) and take away the part you know.' },
  universality: { principle: 'Universality', text: 'Use the rule (the formula) — just put in the new numbers.' },
  nesting: { principle: 'Nesting', text: 'Do the small step again and again: halve, then halve the answer, and so on.' },
  feedback: { principle: 'Feedback', text: 'Guess first, then look at what really happens. A wrong guess that you check teaches you the most.' },
  checkEach: { principle: 'Segmentation', text: 'Check the work one line at a time, from the top. Which is the FIRST line that is not true?' },
  order: { principle: 'Prior action', text: 'What must you know BEFORE you can do each step? That step comes first.' },
  many: { principle: 'Universality', text: 'There is more than one right answer. Write the rules down, then find any design that follows all of them.' },
  takingOut: { principle: 'Taking out', text: 'Take out only the numbers that matter for the question. Ignore the rest.' },
} satisfies Record<string, TrizHint>;

const BOLT = 'Robot Bolt-9 solved this problem, but made a mistake. Tap the line where Bolt-9 FIRST went wrong.';
const base = (level: Level, prompt: string, hint: string, triz: TrizHint) => ({ topic: 'neuro' as const, level, prompt, hint, triz });
function shuffled(r: Rng, steps: string[]) {
  let idx = steps.map((_, i) => i);
  for (let k = 0; k < 10 && idx.every((v, i) => v === i); k++) idx = [...idx].sort(() => r() - 0.5);
  if (idx.every((v, i) => v === i)) idx = [1, 0, ...idx.slice(2)];
  return { items: idx.map(i => steps[i]), answer: steps.map((_, i) => idx.indexOf(i)) };
}
const trace = (t: number) => Math.exp(-t / FLY.tau);
/** typical mistakes without duplicate values (two slips can give the same number) */
const ms = (...xs: { value: number; why: string }[]) => xs.filter((m, i) => xs.findIndex(o => Math.abs(o.value - m.value) < 1e-9) === i);

// ---------------------------------------------------------------- lessons (sim 'neuro': mode 0 Kenyon code, 1 pairings, 2 trace, 3 T-maze)
const LESSON: [LessonPart, LessonPart, LessonPart] = [
  {
    concept: 'A fruit fly has a tiny brain with about 140,000 nerve cells (neurons). Some things it can do from birth — a REFLEX, like jumping away from a shadow. Other things it must LEARN. Smells go to its learning centre, where 5,177 Kenyon cells listen. For each smell only about 5 of every 100 Kenyon cells light up, because one big brake cell, APL, keeps the others quiet. So every smell gets its own small group of cells, and the fly can tell smells apart.',
    formula: '\\text{cells that light up} = 5 \\text{ out of every } 100',
    parts: [{ sym: 'Kenyon cell', means: 'a learning-centre cell that answers smells' }, { sym: 'APL', means: 'one giant brake cell that keeps most Kenyon cells quiet' }, { sym: 'reflex', means: 'something the fly can do from birth, no learning needed' }],
    sim: 'neuro', simParams: { mode: 0, target: 5 },
    simCaption: 'The APL brake is weak: lots of cells light up for 🔵 blue and for 🟠 orange, and many are lit by BOTH (purple). Turn the brake up and watch.',
    realLife: 'Scientists mapped about 139,000 neurons of one fly brain (FlyWire, 2024). Our lab loads 138,639 of them. In the 🪰 Neuro Lab you can switch APL off and watch smells blur together.',
  },
  {
    concept: 'Memories live in synapses, the contact points between cells. Kenyon cells talk to 96 output cells (MBONs) that vote "go towards" or "go away". When a smell and dopamine arrive TOGETHER, the synapses of the lit Kenyon cells get WEAKER. Reward dopamine comes from 307 PAM cells and weakens "go away" votes, so next time the fly walks towards the smell. 16 PPL1 cells do the same for punishment. Scientists test it in a T-maze and score it with the Performance Index.',
    formula: 'w_k = w_0 \\times 0.5^{\\,k} \\qquad PI = \\frac{n_A - n_B}{n}',
    parts: [{ sym: 'w₀', means: 'synapse strength before training', unit: 'units' }, { sym: 'k', means: 'pairings (smell + dopamine together); ×0.5 each is our simple model' }, { sym: 'n_A, n_B', means: 'flies that chose smell A, smell B' }, { sym: 'n', means: 'all flies that chose' }, { sym: 'PI', means: '+1 = all chose A, 0 = half and half, −1 = all chose B' }],
    sim: 'neuro', simParams: { mode: 1 },
    simCaption: 'Each pairing halves the synapse onto the "go away" MBON. Watch the vote tip towards "go towards".',
    realLife: 'Tully & Quinn (1985) made the T-maze smell test for many flies at once. Labs still use it and score memory with PI today. In the 🪰 Neuro Lab your own fly gets a PI.',
  },
  {
    concept: 'Timing matters. A lit Kenyon cell leaves a fading trace (τ = 1.5 s in our model). Dopamine only writes memory where a trace is still left, so reward must come close to the smell — and two training smells need clean air between them. Codes are sparse: if each smell lights a random 5%, two smells share only about 5% × 5% of all cells. A weaker APL lights more cells, similar smells share more of them and the fly confuses them (Lin et al. 2014). To trust a PI, compare it with chance: n random choices wobble by about 1/√n.',
    formula: 'e(t) = e^{-t/\\tau} \\qquad \\text{shared} \\approx N p^2 \\qquad SE_{PI} \\approx \\frac{1}{\\sqrt{n}}',
    parts: [{ sym: 'e(t)', means: 'trace left t seconds after the smell' }, { sym: 'τ', means: 'time constant, 1.5 s in our model', unit: 's' }, { sym: 'N', means: '5,177 Kenyon cells' }, { sym: 'p', means: 'fraction of cells lit by one smell (about 0.05)' }, { sym: 'SE', means: 'how much PI wobbles by pure chance' }],
    sim: 'neuro', simParams: { mode: 2 },
    simCaption: 'Move the dopamine later after the smell. How much of the trace is left to be turned into memory?',
    realLife: 'The fly\'s sparse smell code inspired "FlyHash", a fast computer method for finding similar pictures (Dasgupta, Stevens & Navlakha 2017). Our own dopamine cells also teach by timing.',
  },
];

export const NEURO_TOPIC: TopicDef = {
  id: 'neuro', branch: 'neuro', icon: '🧠', title: 'How a Fly Learns',
  blurb: 'Reflexes, memories and dopamine in a real fly brain.',
  lesson: LESSON,
};

// ---------------------------------------------------------------- calculation tasks (also the worked example)
const REFLEX: { what: string; learned: boolean; why: string }[] = [
  { what: 'jumps and flies away when a shadow swoops over it', learned: false, why: 'The Giant Fiber escape is wired in from birth. It works the very first time.' },
  { what: 'sticks out its tongue (proboscis) when its feet touch sugar', learned: false, why: 'Sugar-taste cells drive the feeding motor neurons through a short chain of neurons — no training needed.' },
  { what: 'cleans its antennae when a puff of air hits them', learned: false, why: 'Grooming is an inborn program: touch on the antenna → grooming neurons.' },
  { what: 'walks towards the 🔵 blue smell, because blue came with sugar before', learned: true, why: 'Blue means nothing to a new fly. Dopamine with blue wrote a memory.' },
  { what: 'stays away from the 🟠 orange smell after a zap came with orange', learned: true, why: 'Punishment dopamine (PPL1) together with orange wrote an "avoid" memory.' },
  { what: 'picks the smell that Molly paired with 🍬 dopamine in the T-maze', learned: true, why: 'That is classical conditioning — learning from smell + dopamine together.' },
];
const RFX_CHOICES = ['Reflex — it was born able to do it', 'Learned — it needed a memory'];

const cadet: Gen[] = [
  (r, l) => { // percent of 100, with the Kenyon-cell picture
    const total = pick(r, [200, 300, 400, 500]), g = total / 100, k = int(r, 2, 6), lit = g * k;
    return { ...base(l, `Molly's model learning centre has ${total} Kenyon cells. The 🔵 blue smell lights up ${lit} of them. How many is that out of every 100? Slide the APL brake to that number.`, `${total} cells are ${g} groups of 100.`, H.parts),
      kind: 'slider', sim: 'neuro', min: 1, max: 20, step: 1, unit: 'per 100', params: { mode: 0 }, answer: k,
      mistakes: ms({ value: lit, why: `${lit} is for all ${total} cells. Share them out between the ${g} groups of 100.` }, { value: g, why: `${g} is the number of groups of 100, not the cells lit in each group.` }),
      steps: [`${total} cells = ${g} groups of 100.`, `${lit} ÷ ${g} = ${k} lit cells in each group of 100.`, `So ${k} out of every 100 light up. A real fly with its APL brake: about 5 out of 100.`] };
  },
  (r, l) => { // read a T-maze tally
    const n = pick(r, [10, 12, 16, 20]), a = int(r, n / 2 + 1, n - 1), b = n - a;
    return { ...base(l, `T-maze test: ${n} flies were tested. ${a} went into the 🔵 blue arm and all the others went into the 🟠 orange arm. Slide to how many flies went to orange.`, 'Start from ALL the flies and take away the ones that went to blue.', H.inversion),
      kind: 'slider', sim: 'neuro', min: 0, max: n, step: 1, unit: 'flies', params: { mode: 3, nA: a, nB: b, slider: 2 }, answer: b,
      mistakes: ms({ value: a, why: `${a} flies went to BLUE. The question asks about orange.` }, { value: n, why: `${n} is ALL the flies. Take away the ${a} that went to blue.` }),
      steps: [`All flies: ${n}.`, `${n} − ${a} = ${b} ${b === 1 ? 'fly' : 'flies'} went to orange.`, `${a} > ${b}: more flies chose blue.`] };
  },
  (r, l) => { // 5 out of every 100
    const total = pick(r, [500, 1000, 2000, 5000]), k = pick(r, [5, 5, 10]), ans = (total / 100) * k;
    return { ...base(l, `A model learning centre has ${total.toLocaleString('en-US')} Kenyon cells (a real fly has 5,177). With ${k === 5 ? 'the APL brake ON' : 'a weak APL brake'}, a smell lights up ${k} of every 100 cells. How many cells light up?`, `How many groups of 100 are in ${total.toLocaleString('en-US')}? Each group has ${k} lit cells.`, H.parts),
      kind: 'number', unit: 'cells', answer: ans,
      mistakes: ms({ value: total / 100, why: `${total / 100} is the number of groups of 100. Each group has ${k} lit cells.` }, { value: k, why: `${k} is for ONE group of 100. There are ${total / 100} groups.` }, { value: total * k, why: `Too many! Only ${k} of every 100 light up, not ${k} for every cell.` }),
      steps: [`${total.toLocaleString('en-US')} = ${total / 100} groups of 100.`, `${total / 100} × ${k} = ${ans.toLocaleString('en-US')} cells light up.`] };
  },
  (r, l) => { // reflex or learning
    const it = pick(r, REFLEX);
    return { ...base(l, `The fly ${it.what}. Is that a reflex or something it learned?`, 'Could a brand-new fly do it the very first time?', H.takingOut),
      kind: 'choice', choices: RFX_CHOICES, answer: it.learned ? 1 : 0, steps: [it.why, it.learned ? 'Learning needs dopamine and a memory in the learning centre.' : 'A reflex works without learning.'] };
  },
];

const engineer: Gen[] = [
  (r, l) => { // p% of 5,177
    const p = pick(r, [5, 5, 10, 16, 2]), exact = (p * FLY.kc) / 100, ans = Math.round(exact);
    const apl = p === 5 ? 'the APL brake on' : p > 5 ? 'a weakened APL brake' : 'a very strong APL brake';
    return { ...base(l, `The fly's learning centre has 5,177 Kenyon cells (FlyWire). With ${apl}, about ${p}% of them fire for one smell. How many cells is that? Round to a whole cell.`, `${p}% means ${p} out of every 100: divide by 100, then multiply by ${p}.`, H.universality),
      kind: 'number', unit: 'cells', answer: ans, tol: 1,
      mistakes: ms({ value: p * FLY.kc, why: 'Percent means "out of 100": divide by 100 as well.' }, { value: round(FLY.kc / p, 0), why: `Don't divide by ${p}: ${p}% = ${p} ÷ 100, so MULTIPLY 5,177 by ${p} ÷ 100.` }),
      steps: [`1% of 5,177 = 51.77 cells.`, `${p}% = 51.77 × ${p} = ${fmt(exact)} ≈ ${ans} cells.`, p === 5 ? 'The real brain model gave 258 of 5,177 — the same!' : 'With APL on, the real model lights only about 258 (5%).'] };
  },
  (r, l) => { // PI from choices
    const n = pick(r, [10, 20]); let a = int(r, 0, n); if (a * 2 === n) a++;
    const b = n - a, pi = round((a - b) / n, 2);
    return { ...base(l, `T-maze: ${n} flies chose. ${a} went to 🔵 blue (A), ${b} to 🟠 orange (B). The Performance Index is PI = (n_A − n_B) ÷ n. Slide to the PI.`, 'Take the difference first, then divide by ALL the flies.', H.universality),
      kind: 'slider', sim: 'neuro', min: -1, max: 1, step: 0.1, params: { mode: 3, nA: a, nB: b, slider: 1 }, answer: pi, tol: 0.01,
      mistakes: ms({ value: round(a / n, 2), why: `${a} ÷ ${n} is the share that chose blue. PI takes away the ones that chose orange first.` }, { value: round((b - a) / n, 2), why: 'Wrong sign: PI = (n_A − n_B), blue minus orange.' }),
      steps: [`n_A − n_B = ${a} − ${b} = ${a - b}.`, `PI = ${a - b} ÷ ${n} = ${pi}.`, pi > 0 ? 'Positive: more flies chose blue.' : 'Negative: more flies chose orange.'] };
  },
  (r, l) => { // synapse weight after k pairings
    const w0 = pick(r, [1, 8, 16]), k = int(r, 2, 4), ans = w0 * 0.5 ** k;
    const halves = Array.from({ length: k }, (_, i) => fmt(w0 * 0.5 ** (i + 1)));
    return { ...base(l, `In Molly's model each pairing (smell + dopamine together) HALVES the synapse from the lit Kenyon cells to a "go away" MBON. It starts at ${w0} unit${w0 === 1 ? '' : 's'}. How strong is it after ${k} pairings?`, 'Halve it once for every pairing.', H.nesting),
      kind: 'number', unit: 'units', answer: ans, tol: '1%',
      mistakes: ms({ value: round(w0 / (2 * k), 4), why: `Not ÷ ${2 * k}: halve ${k} times, that is ÷ 2^${k} = ÷ ${2 ** k}.` }, { value: round(w0 - 0.5 * k, 4), why: '×0.5 means HALF of what is left each time, not "take away 0.5".' }),
      steps: [`${w0} → ${halves.join(' → ')}.`, `w = ${w0} × 0.5^${k} = ${fmt(ans)} unit${ans === 1 ? '' : 's'}.`] };
  },
  (r, l) => { // smallest number of pairings
    const c = pick(r, [{ t: 'at most 0.25 (a quarter)', k: 2 }, { t: 'at most 0.125 (an eighth)', k: 3 }, { t: 'less than 0.1', k: 4 }, { t: 'less than 0.05', k: 5 }]);
    const ws = Array.from({ length: c.k + 1 }, (_, i) => fmt(0.5 ** i));
    return { ...base(l, `The "go away" synapse starts at 1 and each pairing halves it (our model). The fly walks to 🔵 blue once that synapse is ${c.t}. Slide to the SMALLEST number of pairings.`, 'Halve 1 again and again and count the steps.', H.nesting),
      kind: 'slider', sim: 'neuro', min: 0, max: 8, step: 1, unit: 'pairings', params: { mode: 1 }, answer: c.k,
      mistakes: ms({ value: c.k - 1, why: `After ${c.k - 1} pairing${c.k === 2 ? '' : 's'} it is ${fmt(0.5 ** (c.k - 1))} — not small enough yet.` }, { value: c.k + 1, why: `${c.k + 1} works, but ${c.k} is already enough. Find the smallest.` }),
      steps: [`${ws.join(' → ')}.`, `After ${c.k} pairings: ${fmt(0.5 ** c.k)} — ${c.t}. After ${c.k - 1}: ${fmt(0.5 ** (c.k - 1))}, not yet.`] };
  },
];

const PAIRS: [number, number, number, number][] = [[0.6, 10, 0.3, 100], [0.8, 4, 0.4, 64], [0.5, 8, 0.25, 144], [0.7, 6, 0.35, 100], [0.6, 100, 0.8, 4], [0.5, 64, 0.9, 4]];
const scientist: Gen[] = [
  (r, l) => { // overlap probability
    const p = pick(r, [5, 10, 16]), f = p / 100, ans = round(FLY.kc * f * f, 2);
    return { ...base(l, `Two smells each light up a random ${p}% of the 5,177 Kenyon cells, independently of each other. How many cells do you expect to be lit by BOTH smells?`, 'For one cell: the chance to be lit by smell 1 AND by smell 2 is p × p.', H.universality),
      kind: 'number', unit: 'cells', answer: ans, tol: '3%',
      mistakes: ms({ value: round(FLY.kc * f, 2), why: 'That is the cells lit by ONE smell. Both smells at once: multiply by p again.' }, { value: round(FLY.kc * 2 * f, 2), why: '"AND" for independent events means MULTIPLY the chances, not add them.' }),
      steps: [`p = ${f}. Both: p² = ${round(f * f, 4)}.`, `5,177 × ${round(f * f, 4)} ≈ ${fmt(ans)} cells.`, p === 5 ? 'The real wiring gave 16 shared cells (6% of 258) — close to this chance value.' : `That is ${p}% of each smell's cells — a weaker APL makes codes overlap more.`] };
  },
  (r, l) => { // exponential trace
    const t = pick(r, [0.5, 1, 1.5, 2, 3, 4.5]), ans = round(trace(t) * 100, 1);
    return { ...base(l, `A Kenyon cell's trace fades as e^(−t/τ) with τ = 1.5 s. The smell stops and the dopamine arrives ${t} s later. What percent of the trace is left?`, `Work out t/τ first, then e to the minus that.`, H.universality),
      kind: 'number', unit: '%', answer: ans, tol: 1,
      mistakes: ms({ value: round((1 - t / FLY.tau) * 100, 1), why: 'The trace does not fall in a straight line: it falls exponentially, e^(−t/τ).' }, { value: round(Math.exp(-FLY.tau / t) * 100, 1), why: 'Upside down: the exponent is −t/τ, not −τ/t.' }),
      steps: [`t/τ = ${t} ÷ 1.5 = ${round(t / FLY.tau, 3)}.`, `e^(−${round(t / FLY.tau, 3)}) = ${round(trace(t), 3)} → ${ans}%.`] };
  },
  (r, l) => { // shortest clean-air gap
    const leak = pick(r, [10, 5, 1]), tStar = -FLY.tau * Math.log(leak / 100), ans = Math.ceil(tStar * 2) / 2;
    return { ...base(l, `Training in a T-maze: after the 🟠 control smell, clean air must blow until its trace is BELOW ${leak}% — otherwise the next dopamine teaches orange too. Trace = e^(−t/1.5 s). Slide to the shortest gap (in 0.5 s steps).`, 'Solve e^(−t/1.5) = the limit with a logarithm, then round UP to the next 0.5 s.', H.feedback),
      kind: 'slider', sim: 'neuro', min: 0, max: 10, step: 0.5, unit: 's', params: { mode: 2, limit: leak }, answer: ans,
      mistakes: ms({ value: ans - 0.5, why: `At ${ans - 0.5} s the trace is still ${round(trace(ans - 0.5) * 100, 1)}% — above ${leak}%.` }),
      steps: [`t = −1.5 × ln(${leak / 100}) = ${round(tStar, 2)} s.`, `Round UP to a 0.5 s step: ${ans} s (trace ${round(trace(ans) * 100, 2)}%).`, 'This is why real fly labs blow clean air between smells (Molly uses 6 s).'] };
  },
  (r, l) => { // PI with confidence
    const [p1, n1, p2, n2] = pick(r, PAIRS), swap = r() < 0.5;
    const A = swap ? [p2, n2] : [p1, n1], B = swap ? [p1, n1] : [p2, n2];
    const zA = A[0] * Math.sqrt(A[1]), zB = B[0] * Math.sqrt(B[1]);
    return { ...base(l, `Two T-maze experiments. A: PI = ${A[0]} with n = ${A[1]} flies. B: PI = ${B[0]} with n = ${B[1]} flies. By chance alone PI wobbles by about 1/√n. Which result is stronger evidence that the flies learned?`, 'Divide each PI by its chance wobble 1/√n: how many wobbles away from 0 is it?', H.takingOut),
      kind: 'choice', choices: ['Experiment A', 'Experiment B', 'Both are equally strong'], answer: zA > zB ? 0 : 1,
      steps: [`A: 1/√${A[1]} = ${round(1 / Math.sqrt(A[1]), 3)}, so PI is ${round(zA, 2)} wobbles from 0.`, `B: 1/√${B[1]} = ${round(1 / Math.sqrt(B[1]), 3)}, so PI is ${round(zB, 2)} wobbles from 0.`, `${zA > zB ? 'A' : 'B'} is further from chance. A big PI from a few flies can be luck; about 2 or more wobbles is convincing.`] };
  },
];

export const NEURO_CALC: Gen[][] = [cadet, engineer, scientist];

// ---------------------------------------------------------------- thinking tasks (predict, Bolt-9, order, design)
const PREDICT = ['Most go to 🔵 blue', 'Most go to 🟠 orange', 'About half and half'];
const cadetThink: Gen[] = [
  (r, l) => { // predict the T-maze
    const s = pick(r, ['reward', 'punish', 'naive'] as const), big = int(r, 7, 9);
    const [nA, nB] = s === 'reward' ? [big, 10 - big] : s === 'punish' ? [10 - big, big] : pick(r, [[5, 5], [4, 6], [6, 4]]);
    const story = s === 'reward' ? 'every time it smelled 🔵 blue, Molly gave it 🍬 reward dopamine' : s === 'punish' ? 'every time it smelled 🔵 blue, Molly gave it ⚡ punishment dopamine' : 'nothing — these flies are brand new and never trained';
    return { ...base(l, `Training: ${story}. Now 10 such flies go into the T-maze: 🔵 blue on one side, 🟠 orange on the other. What will happen?`, 'What does the fly remember about blue?', H.feedback),
      kind: 'choice', choices: PREDICT, sim: 'neuro', params: { mode: 3, nA, nB }, simValue: 0, answer: s === 'reward' ? 0 : s === 'punish' ? 1 : 2,
      steps: [s === 'reward' ? 'Blue + reward → the "go away" synapses for blue got weaker → the flies walk to blue.' : s === 'punish' ? 'Blue + punishment → the "go towards" synapses for blue got weaker → the flies avoid blue.' : 'No training, no memory: blue and orange mean nothing yet.', `Result: ${nA} blue, ${nB} orange.`] };
  },
  (r, l) => { // Bolt-9 counts a T-maze
    const n = pick(r, [10, 12, 20]), a = int(r, n / 2 + 1, n - 1), b = n - a;
    if (r() < 0.5) return { ...base(l, `${BOLT}\nProblem: ${a} flies went to 🔵 blue and ${b} to 🟠 orange. Which smell did more flies choose, and by how many?`, 'Read each line and check it against the tally.', H.checkEach),
      kind: 'mistake', work: [`${a} flies went to blue.`, `${b} ${b === 1 ? 'fly' : 'flies'} went to orange.`, `Altogether ${a} + ${b} = ${n} flies.`, `${a} − ${b} = ${a - b}, so ${a - b} more flies chose ORANGE.`], answer: 3,
      steps: [`${a} is more than ${b}, so more flies chose BLUE.`, `${a - b} more flies chose blue.`] };
    return { ...base(l, `${BOLT}\nProblem: ${a} flies went to 🔵 blue and ${b} to 🟠 orange. How many flies were tested?`, 'Do the adding yourself.', H.checkEach),
      kind: 'mistake', work: [`${a} flies went to blue.`, `${b} ${b === 1 ? 'fly' : 'flies'} went to orange.`, `Altogether ${a} + ${b} = ${n + 2} flies.`, `So ${n + 2} flies were tested.`], answer: 2,
      steps: [`${a} + ${b} = ${n}, not ${n + 2}.`, `${n} flies were tested.`] };
  },
  (r, l) => { // order the learning steps
    const pun = r() < 0.5;
    const { items, answer } = shuffled(r, ['The fly smells 🔵 blue — a few Kenyon cells light up', `${pun ? '⚡ Punishment' : '🍬 Reward'} dopamine arrives while blue is still in the air`, 'The synapses of those lit cells get weaker', `Next time the fly smells blue, it walks ${pun ? 'away' : 'towards it'}`]);
    return { ...base(l, 'Put the steps of a fly memory in the right order.', 'What has to happen before dopamine can do anything?', H.order),
      kind: 'order', items, answer, steps: ['Smell → lit Kenyon cells.', 'Dopamine while the smell is there.', 'Synapses of the lit cells weaken (the memory).', `The behaviour changes: ${pun ? 'avoid' : 'approach'} blue.`] };
  },
];

const engineerThink: Gen[] = [
  (r, l) => { // Bolt-9: percent or PI
    if (r() < 0.5) {
      const p = pick(r, [5, 10]), wrong = round(51.77 * p * 10, 1);
      return { ...base(l, `${BOLT}\nProblem: ${p}% of the 5,177 Kenyon cells fire for a smell. How many cells is that?`, 'Check each multiplication on paper.', H.checkEach),
        kind: 'mistake', work: [`${p}% means ${p} out of every 100.`, '1% of 5,177 = 5,177 ÷ 100 = 51.77 cells.', `${p}% = 51.77 × ${p} = ${fmt(wrong)} cells.`, `So about ${Math.round(wrong).toLocaleString('en-US')} Kenyon cells fire.`], answer: 2,
        steps: [`51.77 × ${p} = ${fmt(round(51.77 * p, 2))}, not ${fmt(wrong)} (Bolt-9 slipped a decimal place).`, `About ${Math.round(51.77 * p)} cells fire.`] };
    }
    const n = pick(r, [10, 20]), a = int(r, n / 2 + 2, n - 1), b = n - a;
    return { ...base(l, `${BOLT}\nProblem: in the T-maze ${a} flies chose A and ${b} chose B. Find PI = (n_A − n_B) ÷ n.`, 'What is n — the flies that chose B, or ALL the flies?', H.checkEach),
      kind: 'mistake', work: [`n_A = ${a}, n_B = ${b}, so n = ${n}.`, `n_A − n_B = ${a} − ${b} = ${a - b}.`, `PI = ${a - b} ÷ ${b} = ${fmt(round((a - b) / b, 2))}.`, `PI is bigger than 0, so the flies prefer A.`], answer: 2,
      steps: [`Divide by ALL the flies: PI = ${a - b} ÷ ${n} = ${fmt(round((a - b) / n, 2))}.`, 'PI is always between −1 and +1.'] };
  },
  (r, l) => { // predict: similar vs different smells
    const nA = int(r, 6, 7);
    return { ...base(l, 'A fly learned 🔵 blue = treat (APL brake on). Molly tests it twice in the T-maze: (1) blue vs 🟠 orange, a very different smell; (2) blue vs 🩵 teal, a smell very close to blue. In which test will the PI be higher?', 'Which smell lights up many of the SAME Kenyon cells as blue?', H.feedback),
      kind: 'choice', choices: ['Blue vs orange', 'Blue vs teal', 'Both the same'], sim: 'neuro', params: { mode: 3, nA, nB: 10 - nA, teal: 1 }, simValue: 0, answer: 0,
      steps: ['Teal shares many Kenyon cells with blue, so part of the blue memory also works for teal.', 'In Molly\'s model teal gets about 0.4 of blue\'s learned value; orange only about 0.1.', `So the flies split more between blue and teal (picture: ${nA} vs ${10 - nA}) — blue vs orange gives the higher PI.`] };
  },
  (r, l) => { // order a T-maze experiment
    const { items, answer } = shuffled(r, ['Test untrained flies: blue vs orange (the baseline)', 'Train: blue + dopamine, then clean air, then orange alone', 'Test the trained flies in the T-maze', 'Count the choices and work out PI = (n_A − n_B) ÷ n']);
    return { ...base(l, 'Put the steps of a T-maze memory experiment in order.', 'You need a "before" to compare with the "after".', H.order),
      kind: 'order', items, answer, steps: ['Baseline first (what do naive flies do?).', 'Then training.', 'Then the test.', 'Then the numbers: PI.'] };
  },
  (r, l) => { // predict: which MBONs weaken
    const pun = r() < 0.5, k = int(r, 2, 4);
    return { ...base(l, `${pun ? '⚡ Punishment dopamine (16 PPL1 cells)' : '🍬 Reward dopamine (307 PAM cells)'} weakens the lit Kenyon cells' synapses onto the "${pun ? 'go towards' : 'go away'}" MBONs. After ${k} pairings with 🔵 blue, what does the fly do when it smells blue?`, 'If one side of a vote gets weaker, which side wins?', H.feedback),
      kind: 'choice', choices: ['Walks towards blue', 'Walks away from blue', 'Nothing changes'], sim: 'neuro', params: { mode: 1, pun: pun ? 1 : 0 }, simValue: k, answer: pun ? 1 : 0,
      steps: [`The "${pun ? 'go towards' : 'go away'}" vote for blue gets weaker (${fmt(0.5 ** k)} of its start in our model).`, `The other vote now wins: the fly walks ${pun ? 'away from' : 'towards'} blue.`] };
  },
];

const scientistThink: Gen[] = [
  (r, l) => { // Bolt-9: trace or overlap
    if (r() < 0.5) {
      const t = pick(r, [3, 4.5, 2, 0.75]), x = round(t / FLY.tau, 2), wrong = round(Math.exp(-FLY.tau / t), 3);
      return { ...base(l, `${BOLT}\nProblem: the dopamine comes ${t} s after the smell. How much trace is left? (τ = 1.5 s)`, 'Check the exponent: is it t/τ or τ/t?', H.checkEach),
        kind: 'mistake', work: [`Trace left = e^(−t/τ), t = ${t} s, τ = 1.5 s.`, `t/τ = ${t} ÷ 1.5 = ${x}.`, `e^(−${x}) = e^(−1.5/${t}) ≈ ${wrong}.`, `So about ${Math.round(wrong * 100)}% of the trace is left.`], answer: 2,
        steps: [`e^(−${x}) = ${round(trace(t), 3)}, not e^(−1.5/${t}).`, `About ${round(trace(t) * 100, 1)}% is left.`] };
    }
    const p = pick(r, [5, 10]), f = p / 100;
    return { ...base(l, `${BOLT}\nProblem: two smells each light a random ${p}% of 5,177 Kenyon cells. How many cells are lit by both?`, 'For independent events, AND means…?', H.checkEach),
      kind: 'mistake', work: [`One smell lights each cell with chance ${f}.`, `Both smells: ${f} + ${f} = ${round(2 * f, 2)}.`, `5,177 × ${round(2 * f, 2)} = ${fmt(round(FLY.kc * 2 * f, 2))} cells.`, 'So about that many cells are shared.'], answer: 1,
      steps: [`AND for independent chances = multiply: ${f} × ${f} = ${round(f * f, 4)}.`, `5,177 × ${round(f * f, 4)} ≈ ${fmt(round(FLY.kc * f * f, 1))} cells.`] };
  },
  (r, l) => { // design a training protocol
    const leak = pick(r, [5, 2, 1]), build = pick(r, [40, 50, 60]);
    const daMin = Math.ceil(-FLY.tau * Math.log(1 - build / 100) * 2) / 2, da = Math.max(2, daMin);
    const gap = Math.max(0, Math.ceil((-FLY.tau * Math.log(leak / 100) - da) * 2) / 2);
    return { ...base(l, `Design one training round. The 🟠 control smell ends, clean air blows for a GAP, then 🔵 blue is on for 4 s and a 1-s dopamine pulse starts some seconds after blue begins. Rules: blue's trace must be at least ${build}% when dopamine starts (trace builds as 1 − e^(−t/1.5)); orange's trace must be below ${leak}% then (e^(−t/1.5)); the pulse must end before blue stops; the gap is at most 8 s.`, 'Write each rule as an inequality, then pick numbers that keep them all.', H.many),
      kind: 'design', sim: 'neuro', check: 'trainProtocol', params: { mode: 2, tau: FLY.tau, cs: 4, pulse: 1, leak, build, maxGap: 8 },
      sliders: [{ key: 'gap', label: 'Clean air gap', min: 0, max: 10, step: 0.5, unit: 's' }, { key: 'da', label: 'Dopamine starts after blue begins', min: 0, max: 3.5, step: 0.5, unit: 's' }],
      answer: [gap, da],
      steps: [`Blue: 1 − e^(−t/1.5) ≥ ${build / 100} → t ≥ ${round(-FLY.tau * Math.log(1 - build / 100), 2)} s; the pulse must end by 4 s → t ≤ 3 s.`, `Orange: e^(−(gap + t)/1.5) < ${leak / 100} → gap + t > ${round(-FLY.tau * Math.log(leak / 100), 2)} s.`, `For example gap ${gap} s and dopamine at ${da} s. Molly's Neuro Lab uses 6 s of air and dopamine at 2 s.`] };
  },
  (r, l) => { // predict: weaker APL
    const teal = r() < 0.5;
    return { ...base(l, `Molly weakens the APL brake: 16% of Kenyon cells fire per smell instead of 5%. The fly is trained on 🔵 blue, then tested blue vs ${teal ? '🩵 teal (very similar to blue)' : '🟠 orange (very different from blue)'}. Compared with APL on, what happens to the PI?`, 'More lit cells → more cells shared. Does that matter much for similar or for different smells?', H.feedback),
      kind: 'choice', choices: ['It drops a lot — the smells blur together', 'It stays high — the smells are still easy to tell apart', 'It turns negative — the fly now prefers the other smell'], sim: 'neuro', params: { mode: 0 }, simValue: 16, answer: teal ? 0 : 1,
      steps: [teal ? 'Blue and teal already share many cells; with 16% lit they share most of them, so the blue memory spreads to teal.' : 'Blue and orange use different glomeruli, so even with 16% lit they share only a small part.', 'Molly\'s model: teal gets 0.41 of blue\'s value with APL, 0.73 without; orange 0.08 → 0.25.', 'This is what Lin et al. 2014 found in real flies: without APL, flies mix up SIMILAR smells only.'] };
  },
  (r, l) => { // order a scientific experiment
    const { items, answer } = shuffled(r, ['Hypothesis: the APL brake helps flies tell SIMILAR smells apart', 'Train two groups on blue: APL on (the control) and APL weakened', 'Test both groups with blue vs teal in the T-maze, many flies each', 'Compare the PIs, each ± 1/√n, and decide']);
    return { ...base(l, 'Put the steps of a real neuroscience experiment in order.', 'A scientist starts with an idea to test.', H.order),
      kind: 'order', items, answer, steps: ['Hypothesis.', 'Groups with a control.', 'Test with many flies.', 'Compare with the chance wobble before deciding.'] };
  },
];

export const NEURO_THINK: Gen[][] = [cadetThink, engineerThink, scientistThink];
