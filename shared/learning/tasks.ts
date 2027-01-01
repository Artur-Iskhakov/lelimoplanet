// Task generators: every call makes a new task with fresh numbers.
// Numbers are chosen so answers come out clean for the level (whole numbers for Cadet).
// Mix per topic ≈ 70% interactive (slider / tiles), 25% number input, 5% multiple choice.
import { mulberry32 } from '../rng';
import { checkDesign } from './design';
import { cannonHit, cannonRange } from './physics';
import { THINKING } from './thinking';
import { NEURO_CALC } from './neuro';
import { TRIZ_CALC } from './triz';
import type { Answer, Level, Task, TopicId, TrizHint } from './types';

type Rng = () => number;
type Gen = (r: Rng, level: Level) => Task;
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** TRIZ thinking tricks used as hints ("how to look for the answer"). */
export const TRIZ: Record<string, TrizHint> = {
  segmentation: { principle: 'Segmentation', text: 'Break the big problem into small parts and solve one part at a time.' },
  takingOut: { principle: 'Taking out', text: 'Take out only the numbers that matter. Ignore the rest.' },
  priorAction: { principle: 'Prior action', text: 'Before you start, write down what you know and what you need to find.' },
  inversion: { principle: 'The other way round', text: 'Work backwards: start from what you want and go back to what you have.' },
  feedback: { principle: 'Feedback', text: 'Try a value, look at the result, and adjust. Each try teaches you something.' },
  universality: { principle: 'Universality', text: 'Use one rule (the formula) for every case — just put in the new numbers.' },
  equipotentiality: { principle: 'Balance', text: 'Keep both sides equal: whatever is on the left must also be on the right.' },
  merging: { principle: 'Merging', text: 'Join the same things together and count them in one go (multiply instead of adding many times).' },
  nesting: { principle: 'Nesting', text: 'One thing inside another: find the small inner answer first, then use it for the outer one.' },
  phase: { principle: 'Phase change', text: 'Something new happens when a material changes state (ice → water). Count that step separately.' },
};

const base = (topic: TopicId, level: Level, prompt: string, hint: string, triz: TrizHint) => ({ topic, level, prompt, hint, triz });

// ---------------- ⚡ Electric Power ----------------
const power: Gen[][] = [
  [ // Cadet
    (r, l) => {
      const per = int(r, 2, 5), need = int(r, 2, 4), n = int(r, 2, 5);
      const ans = Math.ceil((need * n) / per);
      return { ...base('power', l, `Each solar panel makes ${per} power units. You have ${n} machines and each needs ${need} units. Slide to the SMALLEST number of panels that runs all machines.`, `First find how much power all machines need together.`, TRIZ.segmentation),
        kind: 'slider', sim: 'circuit', min: 0, max: 12, step: 1, unit: 'panels', params: { perPanel: per, need, machines: n },
        answer: ans, mistakes: [{ value: Math.floor((need * n) / per), why: 'You rounded DOWN — then a machine stays off. For panels always round UP.' }, { value: need * n, why: 'That is how much power the machines need, not how many panels.' }], steps: [`All machines need ${n} × ${need} = ${need * n} units.`, `Panels make ${per} each: try ${ans} panel${ans === 1 ? '' : 's'} → ${ans * per} units${ans * per >= need * n ? ' ✔' : ''}.`, `${ans - 1} panel${ans === 2 ? '' : 's'} would make only ${(ans - 1) * per} units — not enough. So the answer is ${ans}.`] };
    },
    (r, l) => {
      const per = int(r, 2, 9), k = int(r, 2, 9);
      return { ...base('power', l, `One solar panel makes ${per} power units. How many units do ${k} panels make?`, `${k} panels each making ${per} — that is ${k} groups of ${per}.`, TRIZ.merging),
        kind: 'number', unit: 'units', answer: per * k, mistakes: [{ value: per + k, why: `You added. ${k} panels that each make ${per} → multiply: ${k} × ${per}.` }], steps: [`${k} × ${per} = ${per * k} units.`] };
    },
  ],
  [ // Engineer
    (r, l) => {
      const per = pick(r, [100, 150, 200, 250]), need = pick(r, [60, 80, 120, 150, 200]), n = int(r, 3, 8);
      const ans = Math.ceil((need * n) / per);
      return { ...base('power', l, `Each panel gives ${per} W. Your base has ${n} machines of ${need} W each. Set the smallest number of panels.`, `Total power needed = machines × watts each. Then divide by watts per panel and round UP.`, TRIZ.segmentation),
        kind: 'slider', sim: 'circuit', min: 0, max: 20, step: 1, unit: 'panels', params: { perPanel: per, need, machines: n },
        answer: ans, mistakes: [{ value: Math.floor((need * n) / per), why: 'Rounded down — the last machine would have no power. Round UP.' }], steps: [`Total: ${n} × ${need} W = ${n * need} W.`, `${n * need} ÷ ${per} = ${round((n * need) / per)}.`, `Round up → ${ans} panel${ans === 1 ? '' : 's'}.`] };
    },
    (r, l) => {
      const V = pick(r, [12, 24, 48]), I = int(r, 2, 10);
      return { ...base('power', l, `A machine runs at ${V} V and takes a current of ${I} A. What is its power?`, `Use P = V × I.`, TRIZ.universality),
        kind: 'number', unit: 'W', answer: V * I, mistakes: [{ value: V + I, why: 'Power is voltage TIMES current (P = V × I), not plus.' }, { value: V / I, why: 'Multiply, don\'t divide: P = V × I.' }], steps: [`P = V × I = ${V} × ${I} = ${V * I} W.`] };
    },
    (r, l) => {
      const P = pick(r, [20, 40, 60, 100, 150]), t = int(r, 2, 8);
      return { ...base('power', l, `A ${P} W lamp is on for ${t} hours. How much energy does it use?`, `Energy = power × time.`, TRIZ.universality),
        kind: 'number', unit: 'Wh', answer: P * t, mistakes: [{ value: P + t, why: 'Energy is power TIMES time (E = P × t).' }], steps: [`E = P × t = ${P} W × ${t} h = ${P * t} Wh.`] };
    },
  ],
  [ // Scientist
    (r, l) => {
      const sun = pick(r, [800, 1000, 1200]), eta = pick(r, [15, 20, 25]), need = pick(r, [250, 300, 400]), n = int(r, 4, 9);
      const per = (sun * eta) / 100, ans = Math.ceil((need * n) / per);
      return { ...base('power', l, `Sunlight on one panel is ${sun} W and the panel efficiency is ${eta}%. You must run ${n} machines of ${need} W. Set the number of panels.`, `First find the real power of one panel (efficiency × sunlight). Then total need ÷ panel power, rounded up.`, TRIZ.nesting),
        kind: 'slider', sim: 'circuit', min: 0, max: 30, step: 1, unit: 'panels', params: { perPanel: per, need, machines: n },
        answer: ans, mistakes: [{ value: Math.ceil((need * n) / sun), why: `You forgot the efficiency: a panel gives only ${eta}% of the sunlight.` }, { value: Math.floor((need * n) / per), why: 'Round UP, or some machines have no power.' }], steps: [`One panel: ${eta}% of ${sun} W = ${per} W.`, `Need: ${n} × ${need} = ${n * need} W.`, `${n * need} ÷ ${per} = ${round((n * need) / per)} → round up to ${ans}.`] };
    },
    (r, l) => {
      const P = pick(r, [300, 450, 600, 900]), min = pick(r, [120, 160, 200, 240]);
      const ans = (P * min) / 60;
      return { ...base('power', l, `A dust storm hides the sun for ${min} minutes. Your base uses ${P} W the whole time. How much energy (in Wh) must the battery store?`, `Convert minutes to hours, then E = P × t.`, TRIZ.priorAction),
        kind: 'number', unit: 'Wh', answer: ans, tol: '1%', mistakes: [{ value: P * min, why: 'Minutes must be changed to hours first (÷ 60).' }, { value: (P * min) / 100, why: 'An hour has 60 minutes, not 100.' }], steps: [`t = ${min} min = ${min} ÷ 60 h ≈ ${round(min / 60)} h.`, `E = ${P} W × ${min} ÷ 60 h = ${ans} Wh.`] };
    },
  ],
];

// ---------------- 🫧 Making Oxygen ----------------
const oxygen: Gen[][] = [
  [
    (r, l) => {
      const k = int(r, 2, 6);
      return { ...base('oxygen', l, `Build ${k} water molecules (H₂O). How many H atoms and how many O atoms do you need?`, `One water molecule = 2 H + 1 O. You need ${k} of them.`, TRIZ.merging),
        kind: 'tiles', labels: ['H atoms', 'O atoms'], max: 20, answer: [2 * k, k], mistakes: [{ value: [k, k], why: 'Each water molecule has TWO hydrogen atoms (H₂O).' }, { value: [k + 2, k], why: `Multiply, don't add: ${k} × 2 hydrogens.` }], steps: [`Each H₂O has 2 H and 1 O.`, `${k} molecules: H = ${k} × 2 = ${2 * k}, O = ${k} × 1 = ${k}.`] };
    },
    (r, l) => {
      const k = pick(r, [2, 4, 6, 8]);
      return { ...base('oxygen', l, `You split ${k} water molecules. Every 2 water molecules give 1 oxygen molecule (O₂). How many O₂ molecules do you get?`, `Make pairs of water molecules.`, TRIZ.segmentation),
        kind: 'slider', sim: 'molecules', min: 0, max: 10, step: 1, unit: 'O₂', params: { water: k }, answer: k / 2, mistakes: [{ value: k, why: 'Two water molecules are needed for ONE O₂ — make pairs.' }, { value: 2 * k, why: 'That is the number of H atoms. O₂ comes in pairs of O atoms: one O₂ per two waters.' }], steps: [`${k} water molecules make ${k / 2} pair${k === 2 ? '' : 's'}.`, `Each pair gives 1 O₂ → ${k / 2} O₂.`] };
    },
    (r, l) => ({ ...base('oxygen', l, 'Which gas do people and animals need to breathe?', 'It is the gas the Oxygen Generator makes.', TRIZ.takingOut),
      kind: 'choice', choices: ['Hydrogen (H₂)', 'Oxygen (O₂)', 'Carbon dioxide (CO₂)'], answer: 1, steps: ['We breathe in oxygen (O₂) and breathe out carbon dioxide.'] }),
  ],
  [
    (r, l) => {
      const eq = pick(r, [
        { left: ['H₂O'], right: ['H₂', 'O₂'], ans: [2, 2, 1], why: 'Left: 2 H₂O = 4 H + 2 O. Right: 2 H₂ = 4 H, 1 O₂ = 2 O. Balanced.' },
        { left: ['H₂', 'O₂'], right: ['H₂O'], ans: [2, 1, 2], why: 'Left: 2 H₂ = 4 H, O₂ = 2 O. Right: 2 H₂O = 4 H + 2 O. Balanced.' },
        { left: ['C', 'O₂'], right: ['CO₂'], ans: [1, 1, 1], why: 'One C and two O on each side.' },
      ]);
      return { ...base('oxygen', l, `Balance the equation ${eq.left.join(' + ')} → ${eq.right.join(' + ')}: set the number in front of each molecule (smallest whole numbers).`, `Count each kind of atom on the left and on the right. Change only the big numbers in front.`, TRIZ.equipotentiality),
        kind: 'tiles', labels: [...eq.left, ...eq.right], max: 6, equation: { left: eq.left, right: eq.right }, answer: eq.ans, steps: [eq.why] };
    },
    (r, l) => {
      const k = pick(r, [4, 6, 8, 10, 12]);
      return { ...base('oxygen', l, `2H₂O → 2H₂ + O₂. How many hydrogen molecules (H₂) do you get from ${k} water molecules?`, `Read the equation: 2 water give 2 hydrogen.`, TRIZ.universality),
        kind: 'number', unit: 'H₂', answer: k, mistakes: [{ value: k / 2, why: 'Look at the equation again: 2 H₂O gives 2 H₂ — the same number, not half.' }], steps: [`2 H₂O give 2 H₂, so the numbers are equal: ${k} H₂O → ${k} H₂.`] };
    },
  ],
  [
    (r, l) => {
      const m = pick(r, [9, 18, 27, 36, 45, 72]);
      const ans = (m * 32) / 36;
      return { ...base('oxygen', l, `How many grams of oxygen (O₂) do you get by splitting ${m} g of water? (H = 1, O = 16 g/mol)`, `2 mol of water (36 g) gives 1 mol of O₂ (32 g). Use the same ratio.`, TRIZ.priorAction),
        kind: 'number', unit: 'g', answer: ans, tol: '1%', mistakes: [{ value: round((m * 32) / 18), why: 'Ratio: 2 H₂O (36 g) gives 1 O₂ (32 g). You used only one water molecule (18 g).' }, { value: round((m * 16) / 36), why: 'O₂ has TWO oxygen atoms: 32 g/mol, not 16.' }], steps: [`M(H₂O) = 18 g/mol, M(O₂) = 32 g/mol.`, `36 g water → 32 g O₂, so the ratio is 32/36 = 8/9.`, `${m} × 8/9 = ${round(ans)} g.`] };
    },
    (r, l) => ({ ...base('oxygen', l, 'Balance: CH₄ + O₂ → CO₂ + H₂O (methane burning). Smallest whole numbers.', 'Balance C first, then H, and O last.', TRIZ.segmentation),
      kind: 'tiles', labels: ['CH₄', 'O₂', 'CO₂', 'H₂O'], max: 6, equation: { left: ['CH₄', 'O₂'], right: ['CO₂', 'H₂O'] }, answer: [1, 2, 1, 2],
      steps: ['C: 1 on each side → 1 CO₂.', 'H: 4 on the left → 2 H₂O.', 'O: right side has 2 + 2 = 4 → 2 O₂.'] }),
  ],
];

// ---------------- 🌱 How Plants Grow ----------------
const plants: Gen[][] = [
  [
    (r, l) => {
      const light = int(r, 3, 9), co2 = int(r, 3, 9), ans = Math.min(light, co2);
      return { ...base('plants', l, `Your greenhouse has light ${light}/10 and CO₂ ${co2}/10. Set the water so the plant grows as fast as it can WITHOUT wasting water.`, `The plant grows only as fast as its smallest need. More water than that does not help.`, TRIZ.feedback),
        kind: 'slider', sim: 'growth', min: 0, max: 10, step: 1, unit: 'water', params: { light, co2 }, mistakes: [{ value: Math.max(light, co2), why: 'Water above the smallest of the other two is wasted: the plant can\'t grow faster than its smallest need.' }], answer: ans,
        steps: [`Growth = the smallest of light (${light}), water and CO₂ (${co2}).`, `Water above ${ans} does not help, below ${ans} slows the plant.`, `Best water = ${ans}.`] };
    },
    (r, l) => {
      const k = int(r, 2, 9), h = int(r, 2, 6);
      return { ...base('plants', l, `A plant makes ${k} oxygen bubbles every hour. How many bubbles in ${h} hours?`, `${h} hours of ${k} bubbles each.`, TRIZ.merging),
        kind: 'number', unit: 'bubbles', answer: k * h, mistakes: [{ value: k + h, why: `${h} hours × ${k} bubbles — multiply.` }], steps: [`${h} × ${k} = ${k * h}.`] };
    },
  ],
  [
    (r, l) => ({ ...base('plants', l, 'Count the atoms in one glucose molecule, C₆H₁₂O₆.', 'The small number after each letter tells how many of that atom.', TRIZ.takingOut),
      kind: 'tiles', labels: ['C atoms', 'H atoms', 'O atoms'], max: 15, answer: [6, 12, 6], steps: ['C₆ → 6 carbon, H₁₂ → 12 hydrogen, O₆ → 6 oxygen.'] }),
    (r, l) => {
      const per = pick(r, [20, 25, 40, 50]), make = per * int(r, 3, 9) + int(r, 0, per - 1);
      return { ...base('plants', l, `A greenhouse makes ${make} litres of oxygen per hour. One colonist needs ${per} litres per hour. How many colonists can it support?`, `Divide, then round DOWN — you can't have part of a colonist.`, TRIZ.inversion),
        kind: 'number', unit: 'colonists', answer: Math.floor(make / per), mistakes: [{ value: Math.ceil(make / per), why: 'Round DOWN: the last colonist would not get enough oxygen.' }], steps: [`${make} ÷ ${per} = ${round(make / per)}.`, `Round down → ${Math.floor(make / per)} colonists.`] };
    },
    (r, l) => {
      const light = int(r, 2, 9), water = int(r, 2, 9);
      const ans = Math.min(light, water);
      return { ...base('plants', l, `Light is ${light}/10 and water is ${water}/10. Find the CO₂ level that is just enough (the most growth for the least CO₂).`, `Find the limiting factor among the other two.`, TRIZ.feedback),
        kind: 'slider', sim: 'growth', min: 0, max: 10, step: 1, unit: 'CO₂', params: { light, water }, answer: ans, mistakes: [{ value: Math.max(light, water), why: 'CO₂ above the limiting factor is wasted.' }], steps: [`The other limits are ${light} and ${water}; the smaller is ${ans}.`, `CO₂ above ${ans} is wasted.`] };
    },
  ],
  [
    (r, l) => ({ ...base('plants', l, 'Balance photosynthesis: CO₂ + H₂O → C₆H₁₂O₆ + O₂ (smallest whole numbers).', 'Glucose has 6 C → you need 6 CO₂. Then balance H, then O.', TRIZ.segmentation),
      kind: 'tiles', labels: ['CO₂', 'H₂O', 'C₆H₁₂O₆', 'O₂'], max: 9, equation: { left: ['CO₂', 'H₂O'], right: ['C₆H₁₂O₆', 'O₂'] }, answer: [6, 6, 1, 6],
      steps: ['C: 6 in glucose → 6 CO₂.', 'H: 12 in glucose → 6 H₂O.', 'O: left 12 + 6 = 18; glucose has 6, so 12 more → 6 O₂.'] }),
    (r, l) => {
      const g = int(r, 2, 9);
      return { ...base('plants', l, `How many oxygen molecules are released when a plant makes ${g} glucose molecules?`, `Use the balanced equation: 1 glucose comes with 6 O₂.`, TRIZ.universality),
        kind: 'number', unit: 'O₂', answer: 6 * g, mistakes: [{ value: g, why: 'The balanced equation gives 6 O₂ for every glucose.' }], steps: [`1 C₆H₁₂O₆ ↔ 6 O₂, so ${g} → ${6 * g} O₂.`] };
    },
  ],
];

// ---------------- 🔥 Heat & Melting ----------------
const heat: Gen[][] = [
  [
    (r, l) => {
      const t = -int(r, 2, 12);
      return { ...base('heat', l, `The ice is at ${t} °C. Slide the heater to warm it EXACTLY to 0 °C, where it starts to melt. How many degrees do you add?`, `Count up on the number line from ${t} to 0.`, TRIZ.inversion),
        kind: 'slider', sim: 'thermo', min: 0, max: 20, step: 1, unit: '°C', params: { start: t, mass: 1 }, answer: -t, steps: [`From ${t} °C to 0 °C is ${-t} degrees.`] };
    },
    (r, l) => {
      const a = int(r, -9, 5), b = int(r, 3, 12);
      return { ...base('heat', l, `The air in the airlock was ${a} °C. It got ${b} degrees warmer. What is the temperature now?`, `Start at ${a} on the number line and count ${b} steps up.`, TRIZ.feedback),
        kind: 'number', unit: '°C', answer: a + b, mistakes: [{ value: a - b, why: 'Warmer means going UP the number line: add.' }, { value: Math.abs(a) + b, why: 'Careful with the minus sign: start at ' + a + ', not at ' + Math.abs(a) + '.' }], steps: [`${a} + ${b} = ${a + b} °C.`] };
    },
    (r, l) => ({ ...base('heat', l, 'At what temperature does ice melt?', 'It is also the temperature where water freezes.', TRIZ.takingOut),
      kind: 'choice', choices: ['100 °C', '0 °C', '10 °C'], answer: 1, steps: ['Ice melts (and water freezes) at 0 °C.'] }),
  ],
  [
    (r, l) => {
      const m = int(r, 1, 5), dT = pick(r, [5, 10, 20, 25]);
      return { ...base('heat', l, `How much heat warms ${m} kg of water by ${dT} °C? (c = 4.2 kJ per kg per °C)`, `Q = m × c × ΔT.`, TRIZ.universality),
        kind: 'number', unit: 'kJ', answer: round(m * 4.2 * dT), tol: '1%', mistakes: [{ value: m * dT, why: 'Don\'t forget c: Q = m × c × ΔT.' }, { value: round(m * 2.1 * dT), why: 'That is c for ICE. Water has c = 4.2.' }], steps: [`Q = ${m} × 4.2 × ${dT} = ${round(m * 4.2 * dT)} kJ.`] };
    },
    (r, l) => {
      const m = int(r, 1, 4), t = -pick(r, [5, 10, 20]);
      const ans = round(m * 2.1 * -t);
      return { ...base('heat', l, `Warm ${m} kg of ice from ${t} °C to 0 °C. Set the heater energy. (ice: c = 2.1 kJ per kg per °C)`, `ΔT is from ${t} to 0. Then Q = m × c × ΔT.`, TRIZ.priorAction),
        kind: 'slider', sim: 'thermo', min: 0, max: 200, step: 1, unit: 'kJ', params: { start: t, mass: m }, answer: ans, tol: 1, mistakes: [{ value: round(m * 4.2 * -t), why: 'That uses c of WATER (4.2). Ice has c = 2.1.' }, { value: m * -t, why: 'Don\'t forget c: Q = m × c × ΔT.' }], steps: [`ΔT = 0 − (${t}) = ${-t} °C.`, `Q = ${m} × 2.1 × ${-t} = ${ans} kJ.`] };
    },
  ],
  [
    (r, l) => {
      const m = int(r, 1, 3), t = -pick(r, [5, 10, 15, 20]);
      const ans = round(m * 2.1 * -t + m * 334);
      return { ...base('heat', l, `How much energy turns ${m} kg of ice at ${t} °C into water at 0 °C? (c_ice = 2.1 kJ/(kg·°C), L = 334 kJ/kg)`, `Two steps: warm the ice to 0 °C, then melt it.`, TRIZ.phase),
        kind: 'number', unit: 'kJ', answer: ans, tol: '1%', mistakes: [{ value: round(m * 2.1 * -t), why: 'That only WARMS the ice to 0 °C. Melting needs m × 334 kJ more.' }, { value: m * 334, why: 'That only MELTS it. First the ice must warm up to 0 °C.' }], steps: [`Warm: ${m} × 2.1 × ${-t} = ${round(m * 2.1 * -t)} kJ.`, `Melt: ${m} × 334 = ${m * 334} kJ.`, `Total: ${ans} kJ.`] };
    },
    (r, l) => {
      const m = int(r, 1, 3), t = -pick(r, [10, 20, 30]);
      const ans = round(m * 2.1 * -t + m * 334);
      return { ...base('heat', l, `Set the melter energy for ${m} kg of ice at ${t} °C so it ALL melts (but no more).`, `Warming + melting. The temperature stays at 0 °C while melting.`, TRIZ.phase),
        kind: 'slider', sim: 'thermo', min: 0, max: 1200, step: 1, unit: 'kJ', params: { start: t, mass: m, melt: 1 }, answer: ans, tol: '2%', mistakes: [{ value: round(m * 2.1 * -t), why: 'That only warms the ice. Melting needs m × 334 kJ more.' }], steps: [`Warm: ${round(m * 2.1 * -t)} kJ.`, `Melt: ${m * 334} kJ.`, `Total ≈ ${ans} kJ.`] };
    },
  ],
];

// ---------------- 📐 Area & Volume ----------------
const area: Gen[][] = [
  [
    (r, l) => {
      const w = int(r, 2, 6), len = int(r, 2, 8);
      return { ...base('area', l, `A habitat floor must have an area of ${w * len} squares and be ${w} squares wide. Slide the length.`, `Area = length × width. What times ${w} gives ${w * len}?`, TRIZ.inversion),
        kind: 'slider', sim: 'area', min: 1, max: 12, step: 1, unit: 'squares', params: { width: w }, answer: len, steps: [`length × ${w} = ${w * len}`, `${w * len} ÷ ${w} = ${len}.`] };
    },
    (r, l) => {
      const a = int(r, 2, 9), b = int(r, 2, 9);
      return { ...base('area', l, `A room is ${a} squares long and ${b} squares wide. What is its area?`, `Rows × squares in each row.`, TRIZ.merging),
        kind: 'number', unit: 'squares', answer: a * b, mistakes: [{ value: a + b, why: 'Area is rows × columns (multiply), not plus.' }, { value: 2 * (a + b), why: 'That is the perimeter (the edge). Area is the inside: length × width.' }], steps: [`${a} × ${b} = ${a * b} squares.`] };
    },
  ],
  [
    (r, l) => {
      const w = int(r, 3, 8), A = w * int(r, 3, 10);
      return { ...base('area', l, `Design a ${w} m wide floor with an area of ${A} m². Set the length.`, `l = A ÷ w.`, TRIZ.inversion),
        kind: 'slider', sim: 'area', min: 1, max: 15, step: 1, unit: 'm', params: { width: w }, answer: A / w, steps: [`l = ${A} ÷ ${w} = ${A / w} m.`] };
    },
    (r, l) => {
      const L = int(r, 2, 8), W = int(r, 2, 6), H = int(r, 2, 4);
      return { ...base('area', l, `A storage box is ${L} m long, ${W} m wide and ${H} m high. What is its volume?`, `V = l × w × h.`, TRIZ.universality),
        kind: 'number', unit: 'm³', answer: L * W * H, mistakes: [{ value: L * W, why: 'That is the floor area. Volume also needs the height: × ' + H + '.' }], steps: [`${L} × ${W} × ${H} = ${L * W * H} m³.`] };
    },
    (r, l) => {
      const rr = int(r, 2, 6);
      return { ...base('area', l, `A round landing pad has a radius of ${rr} m. What is its area? (π ≈ 3.14)`, `A = π × r × r.`, TRIZ.universality),
        kind: 'number', unit: 'm²', answer: round(3.14 * rr * rr), tol: '1%', mistakes: [{ value: round(3.14 * 2 * rr), why: 'That is the circumference (2πr). Area is π r².' }, { value: round(3.14 * rr), why: 'Square the radius: π × r × r.' }], steps: [`A = 3.14 × ${rr} × ${rr} = ${round(3.14 * rr * rr)} m².`] };
    },
  ],
  [
    (r, l) => {
      const rr = int(r, 3, 8);
      const v = (2 / 3) * Math.PI * rr ** 3;
      return { ...base('area', l, `What is the volume of a dome (half sphere) with radius ${rr} m?`, `V = 2/3 × π × r³.`, TRIZ.universality),
        kind: 'number', unit: 'm³', answer: round(v, 1), tol: '1%', mistakes: [{ value: round((4 / 3) * Math.PI * rr ** 3, 1), why: 'That is a whole sphere. A dome is HALF: 2/3 π r³.' }, { value: round((2 / 3) * Math.PI * rr * rr, 1), why: 'Volume needs r³, not r².' }], steps: [`r³ = ${rr ** 3}.`, `V = 2/3 × 3.1416 × ${rr ** 3} ≈ ${round(v, 1)} m³.`] };
    },
    (r, l) => {
      const per = pick(r, [10, 15, 20]), people = int(r, 4, 20);
      const need = per * people, rr = Math.cbrt((3 * need) / (2 * Math.PI));
      const ans = Math.ceil(rr);
      return { ...base('area', l, `Each colonist needs ${per} m³ of air. Set the smallest whole-metre dome radius for ${people} colonists.`, `Total volume first, then solve 2/3 π r³ = V for r, round up.`, TRIZ.nesting),
        kind: 'slider', sim: 'area', min: 1, max: 15, step: 1, unit: 'm', params: { dome: 1, need }, answer: ans,
        steps: [`V = ${per} × ${people} = ${need} m³.`, `r = ∛(3V / 2π) = ${round(rr)} m.`, `Round up → ${ans} m.`] };
    },
  ],
];

// ---------------- 🎯 Aim & Motion ----------------
const motion: Gen[][] = [
  [
    (r, l) => {
      const q = int(r, 1, 3);
      return { ...base('motion', l, `The bot is ${q === 1 ? 'a quarter turn' : q === 2 ? 'half a turn' : 'three quarter turns'} away. Turn the turret to face it. How many degrees?`, `A quarter turn is 90°.`, TRIZ.merging),
        kind: 'slider', sim: 'turret', min: 0, max: 360, step: 15, unit: '°', params: { target: q * 90 }, answer: q * 90, steps: [`${q} × 90° = ${q * 90}°.`] };
    },
    (r, l) => {
      const a = pick(r, [90, 180]), b = pick(r, [45, 90, 180]);
      return { ...base('motion', l, `The turret turns ${a}° and then ${b}° more. How far did it turn in total?`, `Add the two turns.`, TRIZ.segmentation),
        kind: 'number', unit: '°', answer: a + b, mistakes: [{ value: Math.abs(a - b), why: 'Turning more means adding the angles.' }], steps: [`${a}° + ${b}° = ${a + b}°.`] };
    },
  ],
  [
    (r, l) => {
      const v = pick(r, [5, 10, 20, 25]), t = int(r, 2, 6);
      return { ...base('motion', l, `The bot is ${v * t} m away. Set the laser bolt speed so it hits in exactly ${t} seconds.`, `v = d ÷ t.`, TRIZ.inversion),
        kind: 'slider', sim: 'bolt', min: 0, max: 40, step: 1, unit: 'm/s', params: { distance: v * t, time: t }, answer: v, mistakes: [{ value: v * t * t, why: 'Speed = distance ÷ time.' }], steps: [`v = ${v * t} ÷ ${t} = ${v} m/s.`] };
    },
    (r, l) => {
      const v = pick(r, [8, 10, 12, 15, 20]), t = int(r, 2, 7);
      return { ...base('motion', l, `A rover drives at ${v} m/s for ${t} s. How far does it go?`, `d = v × t.`, TRIZ.universality),
        kind: 'number', unit: 'm', answer: v * t, mistakes: [{ value: v + t, why: 'Distance = speed × time.' }], steps: [`d = ${v} × ${t} = ${v * t} m.`] };
    },
  ],
  [
    (r, l) => {
      const v = pick(r, [16, 18, 20, 22]), g = 5, th = pick(r, [20, 25, 30, 35, 40]);
      const R = round(cannonRange(v, g, th), 1);
      // judged like the picture: a HIT is a shot that lands on the flag (cannonHit), not "close to the angle we thought of"
      return { ...base('motion', l, `Cannon speed ${v} m/s, gravity ${g} m/s². The target is ${R} m away on flat ground. Set an angle that hits it.`, `R = v² sin(2θ)/g → sin(2θ) = R·g/v². Two angles work!`, TRIZ.feedback),
        kind: 'slider', sim: 'cannon', min: 5, max: 85, step: 0.5, unit: '°', params: { speed: v, g, target: R }, answer: th, alt: [90 - th],
        steps: [`sin(2θ) = ${R} × ${g} / ${v}² = ${round((R * g) / (v * v), 3)}.`, `2θ = ${2 * th}° → θ = ${th}°.`, `Also θ = ${90 - th}° hits (angles adding to 90° have the same range).`] };
    },
    (r, l) => {
      const v = pick(r, [10, 14, 20]), g = 5;
      return { ...base('motion', l, `What is the longest range of a shot at ${v} m/s on Leo Planet (g = ${g} m/s²)?`, `The longest range is at 45°, where sin(90°) = 1.`, TRIZ.takingOut),
        kind: 'number', unit: 'm', answer: (v * v) / g, tol: '1%', mistakes: [{ value: v / g, why: 'The speed is SQUARED: R = v² / g.' }, { value: (2 * v * v) / g, why: 'At 45°, sin(2θ) = sin 90° = 1, not 2.' }], steps: [`R_max = v²/g = ${v * v} / ${g} = ${(v * v) / g} m.`] };
    },
  ],
];

// ---------------- 🤝 Teamwork & Strategy (game theory) ----------------
const teams: Gen[][] = [
  [ // Cadet
    (r, l) => {
      const n = pick(r, [2, 4]);
      const cs = Array.from({ length: n }, () => int(r, 1, 5));
      if ((cs.reduce((a, b) => a + b, 0) * 2) % n) cs[n - 1]++;
      const sum = cs.reduce((a, b) => a + b, 0), ans = (sum * 2) / n;
      return { ...base('teams', l, `Practice fund: ${n} scouts put coins into it: ${cs.join(', ')}. In this practice game HQ DOUBLES the fund and shares it equally between the ${n} scouts. How many coins does each scout get back?`, 'Add up the fund, double it, then share it equally.', TRIZ.segmentation),
        kind: 'number', unit: 'coins', answer: ans, mistakes: [{ value: sum * 2, why: `That is the whole doubled fund — now share it between the ${n} scouts.` }, { value: sum / n, why: 'Don\'t forget: HQ DOUBLES the fund first.' }],
        steps: [`Fund: ${cs.join(' + ')} = ${sum} coins.`, `Doubled: ${sum} × 2 = ${sum * 2}.`, `Shared by ${n}: ${sum * 2} ÷ ${n} = ${ans} coins each.`] };
    },
    (r, l) => {
      const c = pick(r, [2, 4, 6]), ans = 10 + (3 * c * 2) / 4;
      return { ...base('teams', l, `Practice fund: you have 10 coins and KEEP them all. The 3 other scouts put in ${c} coins each. In this practice game HQ doubles the fund and shares it between all 4 scouts. How many coins do you have now?`, 'You get a share of the fund even though you gave nothing.', TRIZ.segmentation),
        kind: 'number', unit: 'coins', answer: ans, mistakes: [{ value: (3 * c * 2) / 4, why: 'Don\'t forget the 10 coins you kept!' }, { value: 10, why: 'You still get a share of the fund — that is why keeping is tempting.' }],
        steps: [`Fund: 3 × ${c} = ${3 * c}. Doubled: ${6 * c}.`, `Your share: ${6 * c} ÷ 4 = ${(6 * c) / 4}.`, `You have 10 + ${(6 * c) / 4} = ${ans} coins — the free rider wins this time. If everyone did that, the fund would be empty.`] };
    },
    (r, l) => {
      const k = int(r, 2, 4), x = int(r, 2, 9), T = 3 * k + x;
      return { ...base('teams', l, `The practice shield fund needs ${T} coins. The 3 other scouts gave ${k} coins each. Slide to the coins YOU must add so the fund reaches exactly ${T}.`, `First find what the others gave together.`, TRIZ.inversion),
        kind: 'slider', sim: 'payoff', min: 0, max: 20, step: 1, unit: 'coins', params: { players: 4, mult: 2, budget: 20, others: k, target: T },
        answer: x, mistakes: [{ value: T - k, why: `There are 3 other scouts: they gave 3 × ${k} = ${3 * k}, not ${k}.` }],
        steps: [`Others: 3 × ${k} = ${3 * k} coins.`, `${T} − ${3 * k} = ${x} coins from you.`] };
    },
  ],
  [ // Engineer
    (r, l) => {
      const c = pick(r, [0, 2, 4, 6, 8, 10]);
      let S = 5 * int(r, 1, 6) - c; if (S < 0) S += 10; if (S > 30) S -= 10;
      const total = c + S, ans = round(10 - c + 0.4 * total);
      return { ...base('teams', l, `Public-goods game: 4 players, budget 10 coins each, multiplier m = 1.6. You put in ${c}; the other 3 put in ${S} together. How many coins do you end with? (u = b − c + m·Σc ÷ N)`, 'Keep what you didn\'t give, then add your share of the multiplied fund.', TRIZ.universality),
        kind: 'number', unit: 'coins', answer: ans, tol: 0.01, mistakes: [{ value: round(10 + 0.4 * total), why: `Subtract what you gave: you kept only 10 − ${c}.` }, { value: round(10 - c + 1.6 * total), why: 'The multiplied fund is shared between 4 players — divide by N.' }],
        steps: [`Σc = ${c} + ${S} = ${total}.`, `Share: 1.6 × ${total} ÷ 4 = ${round(0.4 * total)}.`, `u = 10 − ${c} + ${round(0.4 * total)} = ${ans}.`] };
    },
    (r, l) => {
      const N = pick(r, [4, 5, 8]), m = pick(r, [1.6, 2]), ans = round(m / N, 3);
      return { ...base('teams', l, `${N} players, multiplier ${m}. If you put ONE more coin into the fund (and nobody else changes), how many coins come back to YOU?`, 'Your extra coin is multiplied, then shared by everyone.', TRIZ.takingOut),
        kind: 'number', unit: 'coins', answer: ans, tol: 0.005, mistakes: [{ value: m, why: `The ${m} coins are shared by all ${N} players.` }, { value: 1, why: 'Look at the multiplier and the sharing.' }],
        steps: [`1 coin × ${m} = ${m} coins in the fund.`, `Shared by ${N}: ${m} ÷ ${N} = ${ans}.`, `${ans} < 1: giving costs YOU, but the team gains ${m} — a social dilemma.`] };
    },
    (r, l) => {
      const theyShare = r() < 0.5;
      return { ...base('teams', l, `Two clans can SHARE or KEEP. Both share: 6 coins each. You share, they keep: you 2, they 8. You keep, they share: you 8, they 2. Both keep: 4 each. The other clan ${theyShare ? 'SHARES' : 'KEEPS'}. What gives YOU more coins?`, 'Look only at the column where the other clan made its choice.', TRIZ.takingOut),
        kind: 'choice', choices: [`Share (${theyShare ? 6 : 2} coins)`, `Keep (${theyShare ? 8 : 4} coins)`], answer: 1,
        steps: [theyShare ? 'They share: keep gives 8, share gives 6.' : 'They keep: keep gives 4, share gives 2.', 'Keeping is better for you whatever they do — a dominant strategy. But if both keep, both get only 4 instead of 6.'] };
    },
  ],
  [ // Scientist
    (r, l) => ({ ...base('teams', l, 'Stag hunt: if both hunt the STAG, each gets 5. A HARE gives 2 to whoever hunts it, whatever the other does. Hunting the stag alone gives 0. Which choice pairs are Nash equilibria?', 'For each pair, ask: could one hunter do better by switching alone?', TRIZ.segmentation),
      kind: 'choice', choices: ['Only (stag, stag)', 'Only (hare, hare)', 'Both (stag, stag) and (hare, hare)', 'There is no equilibrium'], answer: 2,
      steps: ['(stag, stag): switching to hare gives 2 < 5 — nobody switches.', '(hare, hare): switching to stag gives 0 < 2 — nobody switches.', 'Two equilibria: the stag one is better for both (Pareto-optimal) but needs trust.'] }),
    (r, l) => {
      const N = pick(r, [4, 5, 8]), m = pick(r, [1.5, 1.6, 2]), ans = round((m - 1) * 10);
      return { ...base('teams', l, `${N} players, budget 10 each, multiplier ${m}. How many MORE coins does each player have when everyone gives everything, compared with nobody giving anything?`, 'Work out both cases for one player.', TRIZ.priorAction),
        kind: 'number', unit: 'coins', answer: ans, tol: 0.01, mistakes: [{ value: round(m * 10), why: 'That is what each has when all give. Subtract the 10 they would have when nobody gives.' }],
        steps: [`Nobody gives: each keeps 10.`, `Everyone gives: fund ${N * 10} × ${m} ÷ ${N} = ${round(m * 10)} each.`, `Difference: ${ans} — it does not depend on N.`] };
    },
    (r, l) => {
      let opp = Array.from({ length: 4 }, () => (r() < 0.5 ? 'C' : 'D'));
      const tft = () => ['C', ...opp.slice(0, 3)];
      for (let k = 0; k < 20 && (tft().join('') === opp.join('') || tft().join('') === 'CCCC' || opp.join('') === 'CCCC'); k++) opp = Array.from({ length: 4 }, () => (r() < 0.5 ? 'C' : 'D'));
      if (tft().join('') === opp.join('') || tft().join('') === 'CCCC' || opp.join('') === 'CCCC') opp = ['C', 'D', 'D', 'C'];
      return { ...base('teams', l, `Repeated game, 4 rounds. C = cooperate, D = defect. The other player plays: ${opp.join(' ')}. Tit-for-tat starts with C, then copies the other player's PREVIOUS move. What does tit-for-tat play?`, 'Round 1 is always C. Round k copies the other player in round k − 1.', TRIZ.feedback),
        kind: 'choice', choices: [tft().join(' '), opp.join(' '), 'C C C C'], answer: 0,
        steps: ['Round 1: C.', `Rounds 2–4 copy rounds 1–3 of the other player: ${opp.slice(0, 3).join(' ')}.`, `Tit-for-tat: ${tft().join(' ')} — friendly, but it answers a defection.`] };
    },
  ],
];

const CALC: Record<TopicId, Gen[][]> = { power, oxygen, plants, heat, area, motion, teams, triz: TRIZ_CALC, neuro: NEURO_CALC };
/** All generators: calculation tasks + thinking tasks (predict, find the mistake, order, design). */
const GENERATORS: Record<TopicId, Gen[][]> = Object.fromEntries((Object.keys(CALC) as TopicId[]).map(t => [t, CALC[t].map((lv, i) => [...lv, ...THINKING[t][i]])])) as Record<TopicId, Gen[][]>;

/** Conceptual task kinds ("think, not just calculate"). */
export const isConceptual = (t: Pick<Task, 'kind'> & { sim?: unknown }) => t.kind === 'mistake' || t.kind === 'order' || t.kind === 'design' || (t.kind === 'choice' && !!t.sim);

/** How often each kind is picked (interactive and thinking tasks more often than plain numbers). */
function weight(task: Task) {
  switch (task.kind) {
    case 'slider': case 'tiles': return 0.7;
    case 'design': return 0.6;
    case 'mistake': return 0.55;
    case 'order': return 0.4;
    case 'choice': return task.sim ? 0.5 : 0.08;
    default: return 0.3; // number
  }
}

export interface TaskOptions {
  /** generator ids given recently — skip them so tasks don't repeat */
  avoid?: string[];
  /** 'concept' = prefer a thinking task, 'calc' = prefer a calculation */
  prefer?: 'concept' | 'calc';
}

/** Drop "typical mistakes" that happen to equal the right answer for these numbers (e.g. 2 + 2 = 2 × 2). */
function tidy(t: Task): Task {
  if (!t.mistakes) return t;
  const right = [t.answer, ...(t.alt ?? [])];
  const mistakes = t.mistakes.filter(m => !right.some(a => same(m.value, a, t.tol)));
  return mistakes.length ? { ...t, mistakes } : { ...t, mistakes: undefined };
}

/** Make a new task for a topic and level. */
export function makeTask(topic: TopicId, level: Level, seed: number, opt: TaskOptions = {}): Task {
  const gens = GENERATORS[topic][level];
  const r = mulberry32(seed);
  let options = gens.map((g, i) => ({ t: tidy({ ...g(mulberry32(seed * 31 + i), level), gen: `${topic}.${level}.${i}` }) }));
  const fresh = options.filter(o => !opt.avoid?.includes(o.t.gen!));
  if (fresh.length) options = fresh;
  if (opt.prefer) {
    const want = options.filter(o => (opt.prefer === 'concept') === isConceptual(o.t));
    if (want.length) options = want;
  }
  const total = options.reduce((s, o) => s + weight(o.t), 0);
  let x = r() * total;
  for (const o of options) { x -= weight(o.t); if (x <= 0) return o.t; }
  return options[options.length - 1].t;
}

/** How hard a task feels: more solution steps, unit changes and open "design" tasks are harder; higher levels are harder. */
export function difficultyScore(t: Task) {
  const kind = t.kind === 'design' ? 2 : t.kind === 'mistake' ? 1.5 : t.kind === 'order' ? 1 : t.kind === 'number' ? 1 : t.kind === 'choice' ? 0 : 0.5;
  return t.level * 3 + t.steps.length + kind + (typeof t.tol === 'string' ? 0.5 : 0);
}

/** ★ / ★★ / ★★★: three tasks of one topic to choose from. ★ is easier (the level below, or the easiest of this level),
 *  ★★ is a normal task of the level, ★★★ is harder (the level above, or the hardest of this level). */
export function makeOffer(topic: TopicId, level: Level, seed: number, opt: TaskOptions = {}): [Task, Task, Task] {
  const mid = makeTask(topic, level, seed, opt);
  const pool = (lv: number) => (lv >= 0 && lv <= 2 ? allTasks(topic, lv as Level, seed + 17 * (lv + 1)) : []).filter(t => t.gen !== mid.gen && !opt.avoid?.includes(t.gen!));
  const here = pool(level).sort((a, b) => difficultyScore(a) - difficultyScore(b));
  const r = mulberry32(seed ^ 0x5bd1e995);
  const any = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const below = pool(level - 1), above = pool(level + 1);
  const easy = below.length ? any(below) : here[0] ?? mid;
  let hard = above.length ? any(above) : here[here.length - 1] ?? mid;
  if (hard.gen === easy.gen && here.length > 1) hard = here[here.length - 1];
  return [easy, mid, hard];
}

/** Every generator of a topic/level (for tests and the worked example). */
export function allTasks(topic: TopicId, level: Level, seed: number): Task[] {
  return GENERATORS[topic][level].map((g, i) => tidy({ ...g(mulberry32(seed * 31 + i), level), gen: `${topic}.${level}.${i}` }));
}
/** Only the calculation generators (used for the worked example in a lesson). */
export function calcTasks(topic: TopicId, level: Level, seed: number): Task[] {
  return CALC[topic][level].map((g, i) => g(mulberry32(seed * 31 + i), level));
}

const near = (a: number, b: number, tol: Task['tol']) => {
  if (tol === undefined) return Math.abs(a - b) < 1e-9;
  if (typeof tol === 'number') return Math.abs(a - b) <= tol + 1e-9;
  return Math.abs(a - b) <= (Math.abs(b) * parseFloat(tol)) / 100 + 1e-9;
};
const same = (a: Answer, b: Answer, tol: Task['tol']) =>
  Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]) : typeof b === 'number' && near(b, a, tol);

/** Check an answer. `close` = nearly right; `why` = what probably went wrong. */
export function checkAnswer(task: Task, resp: Answer): { ok: boolean; close: boolean; why?: string } {
  if (task.kind === 'design') {
    if (!Array.isArray(resp) || resp.length !== task.sliders.length || !resp.every(Number.isFinite)) return { ok: false, close: false };
    const d = checkDesign(task.check, task.params, resp);
    const untouched = resp.every((v, i) => v === task.sliders[i].min); // nothing set yet is never "so close"
    return { ok: d.ok, close: !d.ok && d.notes.length === 1 && !untouched, why: d.notes.join(' ') || undefined };
  }
  const known = task.mistakes?.find(m => same(m.value, resp, task.tol));
  const why = known?.why;
  if (Array.isArray(task.answer)) {
    if (!Array.isArray(resp) || resp.length !== task.answer.length) return { ok: false, close: false };
    const ok = task.answer.every((v, i) => resp[i] === v);
    const wrong = task.answer.filter((v, i) => resp[i] !== v).length;
    let orderWhy: string | undefined;
    if (!ok && task.kind === 'order') {
      const k = task.answer.findIndex((v, i) => resp[i] !== v);
      orderWhy = k === 0 ? 'Look at the first step again: what must you know before anything else?' : `Your first ${k} step${k > 1 ? 's are' : ' is'} right. Check step ${k + 1}: what do you need right after that?`;
    }
    return { ok, close: !ok && (wrong === 1 || (task.kind === 'order' && wrong === 2)), why: ok ? undefined : why ?? orderWhy };
  }
  if (typeof resp !== 'number' || !Number.isFinite(resp)) return { ok: false, close: false };
  const targets = [task.answer, ...(task.alt ?? [])];
  const ok = task.kind === 'slider' && task.sim === 'cannon' ? cannonHit(task.params as { speed: number; g: number; target: number }, resp) : targets.some(t => near(resp, t, task.tol));
  const discrete = task.kind === 'choice' || task.kind === 'mistake';
  const close = !ok && !discrete && targets.some(t => Math.abs(resp - t) <= Math.max(Math.abs(t) * 0.1, 1));
  let lineWhy: string | undefined;
  if (!ok && task.kind === 'mistake') lineWhy = resp < (task.answer as number) ? `Line ${resp + 1} is actually true — check it once more, then look further down.` : 'There is an EARLIER line that is already wrong. Start again from the top.';
  return { ok, close, why: ok ? undefined : why ?? lineWhy };
}

/** The worked solution shown after the last try: for choice/mistake/order tasks it starts with the right answer itself. */
export function solution(task: Task): string[] {
  const lead = task.kind === 'mistake' ? `Bolt-9's first mistake is in line ${(task.answer as number) + 1}.`
    : task.kind === 'order' ? `Right order: ${(task.answer as number[]).map(i => task.items[i]).join(' → ')}.`
    : task.kind === 'choice' ? `Answer: ${task.choices[task.answer as number]}.`
    : null;
  return lead ? [lead, ...task.steps] : task.steps;
}

/** The second hint level: a real step forward that does not give the whole answer away. */
export function stepHint(task: Task): string {
  switch (task.kind) {
    case 'mistake': {
      const a = task.answer as number;
      return a === 0 ? 'Do the first line yourself on paper. Do you get the same?' : 'Line 1 is right. Work out each next line yourself and compare.';
    }
    case 'order': return `The first step is: “${task.items[(task.answer as number[])[0]]}”.`;
    case 'choice': {
      const wrong = task.choices.findIndex((_, i) => i !== task.answer);
      return `It is NOT “${task.choices[wrong]}”.`;
    }
    default: return task.steps[0] ?? task.hint;
  }
}

/** The task without its answer and solution — safe to send to the browser. */
export function toView(task: Task, tid: number) {
  const { answer: _a, tol: _t, alt: _alt, steps: _s, mistakes: _m, ...view } = task;
  return { ...view, tid };
}
