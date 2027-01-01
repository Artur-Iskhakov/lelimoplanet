// "Think, not just calculate" tasks: predict-then-see, find Bolt-9's mistake, put the steps in order, design with several answers.
// Research basis: LEARNING_DESIGN.md (PhET predict/observe, erroneous examples, Parsons-style ordering, open design problems).
import type { Level, Task, TopicId, TrizHint } from './types';
import { NEURO_THINK } from './neuro';
import { TRIZ_THINK } from './triz';

type Rng = () => number;
export type Gen = (r: Rng, level: Level) => Task;
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

const T = {
  feedback: { principle: 'Feedback', text: 'Guess first, then look at what really happens. A wrong guess that you check teaches you the most.' },
  checkEach: { principle: 'Segmentation', text: 'Check the work one line at a time, from the top. Which is the FIRST line that is not true?' },
  order: { principle: 'Prior action', text: 'What must you know BEFORE you can do each step? That step comes first.' },
  many: { principle: 'Universality', text: 'There is more than one right answer. Write the rules down, then find any design that follows all of them.' },
  limit: { principle: 'Taking out', text: 'Find the ONE thing that holds everything back. Changing anything else does not help.' },
  scale: { principle: 'Nesting', text: 'Try it with small numbers first (radius 1 → 2) and see what happens.' },
} satisfies Record<string, TrizHint>;

const BOLT = 'Robot Bolt-9 solved this problem, but made a mistake. Tap the line where Bolt-9 FIRST went wrong.';

/** Shuffle the steps and return the order to find. */
function shuffled(r: Rng, steps: string[]) {
  let idx = steps.map((_, i) => i);
  for (let k = 0; k < 10 && idx.every((v, i) => v === i); k++) idx = [...idx].sort(() => r() - 0.5);
  const items = idx.map(i => steps[i]);
  const answer = steps.map((_, i) => idx.indexOf(i));
  return { items, answer };
}
const base = (topic: TopicId, level: Level, prompt: string, hint: string, triz: TrizHint) => ({ topic, level, prompt, hint, triz });

// ---------------- ⚡ power ----------------
const power: Gen[][] = [
  [
    (r, l) => { // predict
      const per = int(r, 3, 5), need = 2, n = int(r, 3, 5), panels = Math.ceil((n * need) / per);
      const made = panels * per, after = (n + 1) * need;
      const ans = made >= after ? 0 : 1;
      return { ...base('power', l, `${panels} panels make ${per} units each. ${n} machines need ${need} units each and they all run. You build ONE more machine. What will happen?`, `Compare: power made vs power needed after the new machine.`, T.feedback),
        kind: 'choice', choices: ['All machines still run', 'One machine stops — not enough power', 'All machines stop'], sim: 'circuit', params: { perPanel: per, need, machines: n + 1 }, simValue: panels, answer: ans,
        steps: [`Panels make ${panels} × ${per} = ${made} units.`, `${n + 1} machines need ${n + 1} × ${need} = ${after} units.`, made >= after ? `${made} ≥ ${after}, so everything still runs.` : `${made} < ${after}, so one machine stops.`] };
    },
    (r, l) => { // Bolt-9
      const per = int(r, 3, 6), need = int(r, 3, 5), n = int(r, 3, 4), tot = n * need;
      const k = Math.max(1, Math.floor(tot / per) - (tot % per === 0 ? 1 : 0)); // a number of panels that is NOT enough
      const ps = k === 1 ? '1 panel' : `${k} panels`, one = k === 1; // "1 panel is", "2 panels are"
      return { ...base('power', l, `${BOLT}\nProblem: each panel makes ${per} units, ${n} machines need ${need} units each. ${one ? 'Is' : 'Are'} ${ps} enough?`, `Do the multiplication yourself and compare.`, T.checkEach),
        kind: 'mistake', work: [`The machines need ${n} × ${need} = ${tot} units.`, `${ps} make${one ? 's' : ''} ${k} × ${per} = ${k * per} units.`, `${k * per} is more than ${tot}, so ${ps} ${one ? 'is' : 'are'} enough.`], answer: 2,
        steps: [`${k * per} is LESS than ${tot}.`, `So ${ps} ${one ? 'is' : 'are'} NOT enough — you need ${Math.ceil(tot / per)}.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Count the machines', 'Find how much power they need all together', 'Add panels one by one until they make that much', 'Switch on and check that every machine runs']);
      return { ...base('power', l, 'Put the steps in the right order to power your base.', 'What do you need to know first?', T.order), kind: 'order', items, answer, steps: ['Count the machines.', 'Work out the power they need together.', 'Add panels until they make enough.', 'Switch on and check.'] };
    },
  ],
  [
    (r, l) => {
      // the game's real kit: panel 900 W by day (20 coins), battery 600 W at night (35 coins), machines 150–300 W
      const dayNeed = pick(r, [1250, 1600, 2000, 2450]), nightNeed = pick(r, [500, 800, 1050, 1200]);
      const minP = Math.ceil(dayNeed / 900), minB = Math.ceil(nightNeed / 600);
      const budget = minP * 20 + minB * 35 + pick(r, [10, 25, 40]);
      return { ...base('power', l, `Design the power for your base: by DAY the machines need ${dayNeed} W, at NIGHT ${nightNeed} W. A Solar Panel gives 900 W (20 coins). A Battery gives 600 W at night (35 coins) and needs a panel to charge it. Budget: ${budget} coins.`, 'Write the rules: panels × 900 ≥ day need, batteries × 600 ≥ night need, cost ≤ budget.', T.many),
        kind: 'design', sim: 'powerplan', sliders: [{ key: 'panels', label: 'Solar panels', min: 0, max: 8, step: 1 }, { key: 'batteries', label: 'Batteries', min: 0, max: 8, step: 1 }],
        params: { perPanel: 900, perBattery: 600, dayNeed, nightNeed, costPanel: 20, costBattery: 35, budget }, check: 'powerPlan', answer: [minP, minB],
        steps: [`Day: ${dayNeed} ÷ 900 = ${round(dayNeed / 900)} → round up → ${minP} panel${minP > 1 ? 's' : ''}.`, `Night: ${nightNeed} ÷ 600 = ${round(nightNeed / 600)} → round up → ${minB} batter${minB > 1 ? 'ies' : 'y'}.`, `Cost: ${minP} × 20 + ${minB} × 35 = ${minP * 20 + minB * 35} ≤ ${budget} coins ✔`] };
    },
    (r, l) => {
      const V = pick(r, [12, 24, 48]), I = int(r, 3, 9);
      return { ...base('power', l, `${BOLT}\nProblem: a heater runs at ${V} V and ${I} A. What is its power?`, 'Which formula connects power, voltage and current?', T.checkEach),
        kind: 'mistake', work: [`V = ${V} V and I = ${I} A.`, `Power: P = V + I.`, `P = ${V} + ${I} = ${V + I} W.`], answer: 1, steps: ['Power is voltage TIMES current: P = V × I.', `P = ${V} × ${I} = ${V * I} W.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Add up the power all machines need', 'Divide by the power of one panel', 'Round UP to a whole panel', 'Build the panels and check every machine runs']);
      return { ...base('power', l, 'Put the engineer\'s steps in order.', 'You can\'t divide before you know the total.', T.order), kind: 'order', items, answer, steps: ['Total need → ÷ panel power → round up → build and check.'] };
    },
    (r, l) => {
      const machines = int(r, 4, 6), batteries = int(r, 1, 2), per = 3; // game rule: a battery gives 600 W at night, an Oxygen Generator needs 200 W
      const on = Math.min(machines, batteries * per);
      const ch = [`All ${machines} keep running`, `${on} run, ${machines - on} stop`, 'Every machine stops'];
      return { ...base('power', l, `Night falls on Leo Planet. Solar panels give nothing. Your base has ${machines} Oxygen Generators (200 W each) and ${batteries} charged batter${batteries > 1 ? 'ies' : 'y'} (600 W each). What happens?`, 'At night only batteries give power.', T.feedback),
        kind: 'choice', choices: on === machines ? [ch[0], ch[2], `${machines - 1} run, 1 stops`] : ch, answer: on === machines ? 0 : 1, steps: [`One battery: 600 W ÷ 200 W = 3 machines.`, `${batteries} × 3 = ${batteries * 3} machines can run.`, on === machines ? 'That is enough for all of them.' : `${machines - on} machine(s) stop until morning.`] };
    },
  ],
  [
    (r, l) => {
      // dusty season: panels give only 75 % of 900 W
      const per = 675, dayNeed = pick(r, [2000, 2700, 3200, 3900]), nightNeed = pick(r, [1300, 1750, 2300]);
      const minP = Math.ceil(dayNeed / per), minB = Math.ceil(nightNeed / 600);
      const budget = minP * 20 + minB * 35 + pick(r, [10, 25, 40]);
      return { ...base('power', l, `Dust season: dust covers the panels and they give only 75% of 900 W. Plan the base: day ${dayNeed} W, night ${nightNeed} W. Panel 20 coins, Battery 600 W at night for 35 coins (it needs a panel to charge). Budget ${budget} coins.`, 'First the real panel power (75% of 900 W). Then the minimum for each rule, then check the budget.', T.many),
        kind: 'design', sim: 'powerplan', sliders: [{ key: 'panels', label: 'Solar panels', min: 0, max: 10, step: 1 }, { key: 'batteries', label: 'Batteries', min: 0, max: 10, step: 1 }],
        params: { perPanel: per, perBattery: 600, dayNeed, nightNeed, costPanel: 20, costBattery: 35, budget }, check: 'powerPlan', answer: [minP, minB],
        steps: [`One panel: 75% × 900 = ${per} W.`, `Panels ≥ ${dayNeed} ÷ ${per} = ${round(dayNeed / per)} → ${minP}.`, `Batteries ≥ ${nightNeed} ÷ 600 = ${round(nightNeed / 600)} → ${minB}.`, `${minP} × 20 + ${minB} × 35 = ${minP * 20 + minB * 35} ≤ ${budget} coins ✔`] };
    },
    (r, l) => {
      const P = pick(r, [300, 450, 600]), min = pick(r, [120, 160, 200]);
      return { ...base('power', l, `${BOLT}\nProblem: a dust storm hides the sun for ${min} minutes. The base uses ${P} W. How much energy must the battery store?`, 'Check the units in every line.', T.checkEach),
        kind: 'mistake', work: [`E = P × t.`, `t = ${min} min = ${min / 100} h.`, `E = ${P} × ${min / 100} = ${round((P * min) / 100)} Wh.`], answer: 1,
        steps: [`An hour has 60 minutes, not 100: t = ${min} ÷ 60 h.`, `E = ${P} × ${min} ÷ 60 = ${round((P * min) / 60)} Wh.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Add up the watts all machines need', 'Divide that by the real watts of one panel (efficiency × sunlight)', 'Round UP to a whole number of panels', 'Build them and check that every machine is on']);
      return { ...base('power', l, 'Order the steps of a full power plan.', 'You can only divide once you know the total.', T.order), kind: 'order', items, answer, steps: ['Total need → ÷ real panel power → round up → build and check.'] };
    },
  ],
];

// ---------------- 🫧 oxygen ----------------
const oxygen: Gen[][] = [
  [
    (r, l) => ({ ...base('oxygen', l, 'Dr. Molly splits 4 water molecules with electricity. After the split, will there be more atoms, fewer atoms, or the same number?', 'Atoms are like LEGO bricks: you can take a model apart, but the bricks are still there.', T.feedback),
      kind: 'choice', choices: ['More atoms', 'The same number of atoms', 'Fewer atoms'], sim: 'molecules', params: { water: 4 }, answer: 1, steps: ['Before: 4 × (2 H + 1 O) = 8 H + 4 O = 12 atoms.', 'After: 4 H₂ + 2 O₂ = 8 H + 4 O = 12 atoms.', 'Atoms are never lost or made — they only change partners.'] }),
    (r, l) => {
      const k = int(r, 3, 5);
      return { ...base('oxygen', l, `${BOLT}\nProblem: how many atoms are in ${k} water molecules (H₂O)?`, 'Count the H atoms in ONE water molecule first.', T.checkEach),
        kind: 'mistake', work: [`One H₂O has 2 H atoms and 1 O atom.`, `${k} molecules: H atoms = ${k} + 2 = ${k + 2}.`, `${k} molecules: O atoms = ${k} × 1 = ${k}.`], answer: 1, steps: [`H atoms = ${k} × 2 = ${2 * k} (multiply, don't add).`, `Total = ${2 * k} + ${k} = ${3 * k} atoms.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Electricity goes into the water', 'Water molecules break apart', 'Hydrogen and oxygen gas bubble out']);
      return { ...base('oxygen', l, 'Put the Oxygen Generator steps in order.', 'What has to happen first so the molecules can break?', T.order), kind: 'order', items, answer, steps: ['Electricity → molecules break → gases bubble out.'] };
    },
  ],
  [
    (r, l) => ({ ...base('oxygen', l, 'In 2H₂O → 2H₂ + O₂, which gas do you get MORE molecules of?', 'Read the big numbers in front.', T.feedback),
      kind: 'choice', choices: ['Hydrogen — twice as many as oxygen', 'Oxygen — twice as many as hydrogen', 'The same number of both'], sim: 'molecules', params: { water: 4 }, answer: 0, steps: ['2 H₂ for every 1 O₂: twice as many hydrogen molecules.'] }),
    (r, l) => ({ ...base('oxygen', l, `${BOLT}\nProblem: balance H₂ + O₂ → H₂O.`, 'Count H and O on both sides after each line.', T.checkEach),
      kind: 'mistake', work: ['Left: H₂ + O₂ has 2 H and 2 O.', 'Right: H₂O has 2 H and 1 O.', 'Put a 2 in front of H₂O: now the right has 4 H and 2 O.', 'Done! H₂ + O₂ → 2H₂O is balanced.'], answer: 3,
      steps: ['After line 3 the left has only 2 H but the right has 4 H.', 'Put a 2 in front of H₂ too: 2H₂ + O₂ → 2H₂O ✔'] }),
    (r, l) => {
      const { items, answer } = shuffled(r, ['Count each kind of atom on BOTH sides', 'Find an atom that does not match', 'Change a BIG number in front (never the small ones)', 'Count again until every atom matches']);
      return { ...base('oxygen', l, 'Order the steps for balancing any chemical equation.', 'You must count before you change anything.', T.order), kind: 'order', items, answer, steps: ['Count both sides → find what does not match → change a big number → count again.'] };
    },
  ],
  [
    (r, l) => ({ ...base('oxygen', l, 'Splitting 36 g of water gives hydrogen and oxygen. By MASS, which do you get more of?', 'Molecules: 2 H₂ and 1 O₂. But how heavy is each? (H = 1, O = 16)', T.feedback),
      kind: 'choice', choices: ['Hydrogen — there are more molecules', 'Oxygen — about 8 times more mass', 'The same mass of each'], sim: 'molecules', params: { water: 2 }, answer: 1, steps: ['2 H₂ = 2 × 2 g = 4 g.', '1 O₂ = 32 g.', 'More hydrogen molecules, but oxygen is 8× heavier in total: 32 g vs 4 g.'] }),
    (r, l) => {
      const m = pick(r, [18, 36, 54]);
      return { ...base('oxygen', l, `${BOLT}\nProblem: how many moles of water are in ${m} g?`, 'Check the molar mass carefully: how many H atoms?', T.checkEach),
        kind: 'mistake', work: ['M(H) = 1 g/mol, M(O) = 16 g/mol.', 'M(H₂O) = 1 + 16 = 17 g/mol.', `n = ${m} ÷ 17 = ${round(m / 17)} mol.`], answer: 1, steps: ['H₂O has TWO hydrogens: M = 2 × 1 + 16 = 18 g/mol.', `n = ${m} ÷ 18 = ${m / 18} mol.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Write the balanced equation', 'Turn grams of water into moles (÷ 18)', 'Use the ratio 2 H₂O : 1 O₂', 'Turn moles of O₂ into grams (× 32)']);
      return { ...base('oxygen', l, 'Order the steps to find how many grams of oxygen you get.', 'Grams → moles → ratio → grams.', T.order), kind: 'order', items, answer, steps: ['Equation → moles of water → ratio → grams of O₂.'] };
    },
  ],
];

// ---------------- 🌱 plants ----------------
const plants: Gen[][] = [
  [
    (r, l) => {
      const light = int(r, 6, 8), water = int(r, 2, 4), co2 = int(r, 5, 7);
      return { ...base('plants', l, `The greenhouse has light ${light}, water ${water} and CO₂ ${co2}. You switch on extra lamps: light goes to 10. The plant will…`, 'Which one is the SMALLEST? That one decides how fast the plant grows.', T.limit),
        kind: 'choice', choices: ['grow much faster', 'grow at the same speed', 'grow slower'], sim: 'growth', params: { light: 10, water, co2 }, answer: 1,
        steps: [`Growth = the smallest of ${light === 10 ? 10 : light}, ${water}, ${co2} = ${water} (water).`, `After the lamps: smallest of 10, ${water}, ${co2} is still ${water}. Same speed!`, 'To grow faster, add WATER.'] };
    },
    (r, l) => {
      const light = int(r, 5, 9), water = int(r, 2, 4), co2 = int(r, 5, 9);
      const big = Math.max(light, co2);
      return { ...base('plants', l, `${BOLT}\nProblem: light ${light}, water ${water}, CO₂ ${co2}. How fast does the plant grow?`, 'Is growth decided by the biggest or the smallest need?', T.checkEach),
        kind: 'mistake', work: ['A plant needs light, water and CO₂.', `Growth is the BIGGEST number: ${big}.`, `So the plant grows at speed ${big}.`], answer: 1, steps: [`Growth is the SMALLEST: ${Math.min(light, water, co2)} (water).`] };
    },
    (r, l) => {
      const t = int(r, 3, 5), extra = int(r, 1, 3);
      return { ...base('plants', l, `Set up the greenhouse: the plant must grow at speed ${t} or more. You have only ${3 * t + extra} units to share between light, water and CO₂.`, 'Growth is the smallest of the three — so none of them may be below the target.', T.many),
        kind: 'design', sim: 'growth', sliders: [{ key: 'light', label: '☀️ Light', min: 0, max: 10, step: 1 }, { key: 'water', label: '💧 Water', min: 0, max: 10, step: 1 }, { key: 'co2', label: '🌫 CO₂', min: 0, max: 10, step: 1 }],
        params: { target: t, budget: 3 * t + extra }, check: 'greenhouseMix', answer: [t, t, t], steps: [`Each of light, water and CO₂ must be at least ${t}.`, `${t} + ${t} + ${t} = ${3 * t} ≤ ${3 * t + extra} ✔ (you may put the ${extra} spare anywhere).`] };
    },
  ],
  [
    (r, l) => {
      let v = { light: int(r, 4, 9), water: int(r, 4, 9), co2: int(r, 2, 9) };
      // only ONE input may be the smallest, or two answers would be right
      const ties = () => [v.light, v.water, v.co2].filter(x => x === Math.min(v.light, v.water, v.co2)).length > 1;
      for (let k = 0; k < 20 && ties(); k++) v = { light: int(r, 4, 9), water: int(r, 4, 9), co2: int(r, 2, 9) };
      if (ties()) v = { light: 7, water: 5, co2: 8 };
      const min = Math.min(v.light, v.water, v.co2);
      const which = v.light === min ? 0 : v.water === min ? 1 : 2;
      return { ...base('plants', l, `Light ${v.light}, water ${v.water}, CO₂ ${v.co2}. Which is the LIMITING FACTOR?`, 'The limiting factor is the input that holds growth back.', T.limit),
        kind: 'choice', choices: ['Light', 'Water', 'Carbon dioxide (CO₂)'], sim: 'growth', params: v, answer: which, steps: [`The smallest value is ${min}, so it limits growth.`] };
    },
    (r, l) => {
      const per = 25, make = per * int(r, 4, 7) + int(r, 5, 20);
      return { ...base('plants', l, `${BOLT}\nProblem: a greenhouse makes ${make} L of oxygen per hour; each colonist needs ${per} L per hour. How many colonists can live from it?`, 'What do you do with a part of a colonist?', T.checkEach),
        kind: 'mistake', work: [`${make} ÷ ${per} = ${round(make / per)}.`, `Round UP: ${Math.ceil(make / per)} colonists.`], answer: 1, steps: [`Round DOWN: ${Math.floor(make / per)} colonists — the last one would not have enough air.`] };
    },
    (r, l) => {
      const t = int(r, 5, 7), extra = int(r, 1, 2);
      return { ...base('plants', l, `Reach growth ${t} with only ${3 * t + extra} units of light + water + CO₂ in total.`, 'No input may be below the target.', T.many),
        kind: 'design', sim: 'growth', sliders: [{ key: 'light', label: '☀️ Light', min: 0, max: 10, step: 1 }, { key: 'water', label: '💧 Water', min: 0, max: 10, step: 1 }, { key: 'co2', label: '🌫 CO₂', min: 0, max: 10, step: 1 }],
        params: { target: t, budget: 3 * t + extra }, check: 'greenhouseMix', answer: [t, t, t], steps: [`Each input ≥ ${t}; total ${3 * t} ≤ ${3 * t + extra}.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Sunlight falls on the leaf', 'The green chlorophyll catches the light energy', 'The energy joins CO₂ and water into glucose (sugar)', 'The plant uses the glucose to grow']);
      return { ...base('plants', l, 'Order the story of photosynthesis.', 'Energy first: what starts everything?', T.order), kind: 'order', items, answer, steps: ['Sunlight → chlorophyll catches it → glucose is made from CO₂ and water (oxygen goes out) → the plant grows.'] };
    },
  ],
  [
    (r, l) => ({ ...base('plants', l, 'In a greenhouse LIGHT is the limiting factor. You double the CO₂. The oxygen made per hour will…', 'Only the limiting factor changes the rate.', T.limit),
      kind: 'choice', choices: ['double', 'stay about the same', 'drop to half'], sim: 'growth', params: { light: 4, water: 8, co2: 10 }, answer: 1, steps: ['Light still limits the rate, so extra CO₂ does almost nothing.'] }),
    (r, l) => ({ ...base('plants', l, `${BOLT}\nProblem: count the atoms in 6CO₂ + 6H₂O.`, 'How many O atoms are in ONE CO₂?', T.checkEach),
      kind: 'mistake', work: ['6 CO₂ molecules: 6 C atoms.', '6 CO₂ molecules: 6 O atoms.', '6 H₂O molecules: 12 H atoms and 6 O atoms.'], answer: 1, steps: ['Each CO₂ has 2 O atoms: 6 × 2 = 12 O atoms.', 'Total O on the left = 12 + 6 = 18 — the same as in C₆H₁₂O₆ + 6O₂ (6 + 12).'] }),
    (r, l) => {
      const t = int(r, 6, 8), extra = int(r, 1, 2);
      return { ...base('plants', l, `Lamps, water and CO₂ cost energy. Reach growth ${t} spending at most ${3 * t + extra} units in total.`, 'Find the minimum for each input.', T.many),
        kind: 'design', sim: 'growth', sliders: [{ key: 'light', label: '☀️ Light', min: 0, max: 10, step: 1 }, { key: 'water', label: '💧 Water', min: 0, max: 10, step: 1 }, { key: 'co2', label: '🌫 CO₂', min: 0, max: 10, step: 1 }],
        params: { target: t, budget: 3 * t + extra }, check: 'greenhouseMix', answer: [t, t, t], steps: [`Each input ≥ ${t}, total ≤ ${3 * t + extra}.`] };
    },
  ],
];

// ---------------- 🔥 heat ----------------
const heat: Gen[][] = [
  [
    (r, l) => ({ ...base('heat', l, 'You keep heating ice that is already at 0 °C. While it is melting, the temperature…', 'Watch the thermometer while the ice turns into water.', T.feedback),
      kind: 'choice', choices: ['goes up fast', 'stays at 0 °C until all the ice has melted', 'goes down'], sim: 'thermo', params: { start: 0, mass: 1, melt: 1 }, simValue: 200, answer: 1,
      steps: ['The heat is used to melt the ice, not to warm it.', 'Only when all the ice is water does the temperature rise again.'] }),
    (r, l) => {
      const t = int(r, 3, 9);
      return { ...base('heat', l, `${BOLT}\nProblem: the ice is at −${t} °C. How many degrees must it warm up to reach 0 °C?`, 'Use a number line: from −' + t + ' up to 0.', T.checkEach),
        kind: 'mistake', work: [`Start: −${t} °C. End: 0 °C.`, `Degrees to add = 0 − (−${t}) = −${t}.`, `So we cool it by ${t} degrees.`], answer: 1, steps: [`Degrees to add = 0 − (−${t}) = ${t}.`, `We WARM it by ${t} degrees.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Read the start temperature', 'Warm the ice up to 0 °C', 'Keep heating — now the ice melts']);
      return { ...base('heat', l, 'Put the steps of melting ice in order.', 'Can ice melt before it reaches 0 °C?', T.order), kind: 'order', items, answer, steps: ['Start temperature → warm to 0 °C → melt.'] };
    },
  ],
  [
    (r, l) => ({ ...base('heat', l, 'Same heater, same time: 1 kg of WATER and 1 kg of ICE (c = 4.2 and 2.1 kJ/kg·°C). Which warms up by more degrees?', 'Smaller c = less energy needed per degree.', T.feedback),
      kind: 'choice', choices: ['The ice — about twice as many degrees', 'The water', 'Both the same'], sim: 'thermo', params: { start: -10, mass: 1 }, simValue: 21, answer: 0, steps: ['ΔT = Q ÷ (m × c). Ice has half the c of water, so the same Q gives twice the ΔT.'] }),
    (r, l) => {
      const m = int(r, 2, 4), dT = pick(r, [5, 10]);
      return { ...base('heat', l, `${BOLT}\nProblem: how much energy warms ${m} kg of ICE by ${dT} °C?`, 'Is c the same for ice and water?', T.checkEach),
        kind: 'mistake', work: ['Q = m × c × ΔT.', 'For ice, c = 4.2 kJ/(kg·°C).', `Q = ${m} × 4.2 × ${dT} = ${round(m * 4.2 * dT)} kJ.`], answer: 1, steps: ['c of ICE is 2.1 kJ/(kg·°C) (4.2 is for water).', `Q = ${m} × 2.1 × ${dT} = ${round(m * 2.1 * dT)} kJ.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Write down m, c, the start and the end temperature', 'Find ΔT = end − start', 'Multiply m × c × ΔT', 'Write the answer with the unit kJ']);
      return { ...base('heat', l, 'Order the steps for any heating problem.', 'Collect the numbers before you calculate.', T.order), kind: 'order', items, answer, steps: ['Write the data → ΔT → multiply → unit.'] };
    },
  ],
  [
    (r, l) => ({ ...base('heat', l, 'Which needs MORE energy: warming 1 kg of ice from −10 °C to 0 °C, or melting 1 kg of ice at 0 °C?', 'Compare m·c·ΔT with m·L.', T.feedback),
      kind: 'choice', choices: ['Warming from −10 °C', 'Melting at 0 °C — about 16 times more', 'Both the same'], sim: 'thermo', params: { start: -10, mass: 1, melt: 1 }, simValue: 355, answer: 1, steps: ['Warming: 1 × 2.1 × 10 = 21 kJ.', 'Melting: 1 × 334 = 334 kJ — about 16× more.'] }),
    (r, l) => {
      const m = int(r, 1, 3), t = pick(r, [10, 20]);
      return { ...base('heat', l, `${BOLT}\nProblem: energy to turn ${m} kg of ice at −${t} °C into water at 0 °C.`, 'Does melting need energy of its own?', T.checkEach),
        kind: 'mistake', work: [`Warm the ice: ${m} × 2.1 × ${t} = ${round(m * 2.1 * t)} kJ.`, 'At 0 °C the ice melts by itself, no extra energy needed.', `Total = ${round(m * 2.1 * t)} kJ.`], answer: 1, steps: [`Melting needs m × L = ${m} × 334 = ${m * 334} kJ.`, `Total = ${round(m * 2.1 * t + m * 334)} kJ.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Warm the ice to 0 °C: m·c·ΔT', 'Melt it at 0 °C: m·L', 'Add both energies', 'Check: does the heater have that much energy?']);
      return { ...base('heat', l, 'Order the steps for melting ice for the Water Pump.', 'Ice must reach 0 °C before it can melt.', T.order), kind: 'order', items, answer, steps: ['Warm → melt → add → compare with the heater.'] };
    },
  ],
];

// ---------------- 📐 area ----------------
const floor = (r: Rng, l: Level): Task => {
  const A = pick(r, l === 0 ? [12, 16, 18] : [24, 36, 48]), min = l === 0 ? 2 : 3, max = 10, u = l === 0 ? 'squares' : 'm';
  const opts: number[][] = [];
  for (let a = min; a <= max; a++) if (A % a === 0 && A / a >= min && A / a <= max) opts.push([a, A / a]);
  const prompt = l === 0
    ? `Design a floor for a habitat with exactly ${A} squares. Each side must be ${min} to ${max} squares long. (More than one answer is right!)`
    : `Design a habitat floor: exactly ${A} m², both sides at least ${min} m, and it must fit on a ${max} × ${max} m plot. (Several answers are right!)`;
  return { ...base('area', l, prompt, 'Which pairs of numbers multiply to ' + A + '?', T.many),
    kind: 'design', sim: 'area', sliders: [{ key: 'length', label: 'Length', min: 1, max: 12, step: 1, unit: u }, { key: 'width', label: 'Width', min: 1, max: 12, step: 1, unit: u }],
    params: { area: A, minSide: min, maxSide: max, ...(l === 0 ? { squares: 1 } : {}) }, check: 'floorPlan', answer: opts[0], steps: [`Pairs that multiply to ${A}: ${opts.map(o => o.join(' × ')).join(', ')}.`] };
};
const area: Gen[][] = [
  [
    (r, l) => {
      const b = int(r, 2, 4), a = b + int(r, 1, 2), add = 2;
      return { ...base('area', l, `A floor is ${a} squares long and ${b} wide. You make it ${add} squares LONGER. How much bigger is the area?`, 'Look at the new strip: how many rows and columns?', T.feedback),
        kind: 'choice', choices: [`${add} squares bigger`, `${add * b} squares bigger`, `${add * a} squares bigger`], sim: 'area', params: { width: b }, simValue: a + add, answer: 1, steps: [`The new strip is ${add} long and ${b} wide: ${add} × ${b} = ${add * b} squares.`] };
    },
    (r, l) => {
      const a = int(r, 3, 6), b = int(r, 2, 5);
      return { ...base('area', l, `${BOLT}\nProblem: what is the area of a ${a} × ${b} floor?`, 'Area is rows × squares in a row.', T.checkEach),
        kind: 'mistake', work: ['Area = length × width.', `${a} × ${b} = ${a + b}.`, `The area is ${a + b} squares.`], answer: 1, steps: [`${a} × ${b} = ${a * b} (${a + b} is what you get when you ADD).`] };
    },
    floor,
  ],
  [
    (r, l) => ({ ...base('area', l, 'You make a round landing pad with DOUBLE the radius. Its area becomes…', 'Try r = 1 and r = 2: π × 1² vs π × 2².', T.scale),
      kind: 'choice', choices: ['2 times bigger', '4 times bigger', '8 times bigger'], answer: 1, steps: ['A = π r². Double r → (2r)² = 4r² → 4 times the area.'] }),
    (r, l) => {
      const d = pick(r, [6, 8, 10]);
      return { ...base('area', l, `${BOLT}\nProblem: a round pad is ${d} m across. What is its area? (π ≈ 3.14)`, 'Is "across" the radius or the diameter?', T.checkEach),
        kind: 'mistake', work: [`The pad is ${d} m across, so r = ${d} m.`, 'A = π × r².', `A = 3.14 × ${d * d} = ${round(3.14 * d * d)} m².`], answer: 0, steps: [`"Across" is the diameter: r = ${d} ÷ 2 = ${d / 2} m.`, `A = 3.14 × ${(d / 2) ** 2} = ${round(3.14 * (d / 2) ** 2)} m².`] };
    },
    floor,
  ],
  [
    (r, l) => ({ ...base('area', l, 'You build a dome with DOUBLE the radius. How many times more air is inside?', 'V grows with r³. Try r = 1 and r = 2.', T.scale),
      kind: 'choice', choices: ['2 times', '4 times', '8 times'], answer: 2, steps: ['V = 2/3 π r³. Double r → 2³ = 8 times the volume.'] }),
    (r, l) => {
      const rr = int(r, 3, 6);
      return { ...base('area', l, `${BOLT}\nProblem: the volume of a dome with radius ${rr} m.`, 'Check the power of r in the formula.', T.checkEach),
        kind: 'mistake', work: ['A dome is half a sphere.', 'V = 2/3 × π × r².', `V = 2/3 × 3.14 × ${rr * rr} = ${round((2 / 3) * 3.14 * rr * rr, 1)} m³.`], answer: 1, steps: ['Volume uses r³: V = 2/3 π r³.', `V = 2/3 × 3.14 × ${rr ** 3} ≈ ${round((2 / 3) * 3.14 * rr ** 3, 1)} m³.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Air for everyone: volume per colonist × colonists', 'Set 2/3 π r³ equal to that volume', 'Solve for r (cube root)', 'Round the radius UP']);
      return { ...base('area', l, 'Order the steps to size a dome for your colonists.', 'You need the total volume before you can find r.', T.order), kind: 'order', items, answer, steps: ['Total volume → equation → cube root → round up.'] };
    },
  ],
];

// ---------------- 🎯 motion ----------------
const motion: Gen[][] = [
  [
    (r, l) => ({ ...base('motion', l, 'Seen from above, the turret faces forward (0°). It turns a quarter turn clockwise, then another quarter turn. Where does it face now?', 'A quarter turn is 90°. Add the turns.', T.feedback),
      kind: 'choice', choices: ['To the right (90°)', 'Backwards (180°)', 'To the left (270°)'], sim: 'turret', params: { target: 180 }, simValue: 180, answer: 1, steps: ['90° + 90° = 180° — half a turn, now it faces backwards.'] }),
    (r, l) => ({ ...base('motion', l, `${BOLT}\nProblem: how many degrees is a quarter turn?`, 'A full turn is 360°.', T.checkEach),
      kind: 'mistake', work: ['A full turn is 360°.', 'A quarter turn is 360 ÷ 4.', '360 ÷ 4 = 45°.'], answer: 2, steps: ['360 ÷ 4 = 90°. (45° is an eighth of a turn.)'] }),
    (r, l) => {
      const { items, answer } = shuffled(r, ['See where the bot is', 'Turn the turret to face it', 'Fire!']);
      return { ...base('motion', l, 'Put the turret steps in order.', 'You can\'t aim at something you haven\'t found.', T.order), kind: 'order', items, answer, steps: ['Find → turn → fire.'] };
    },
  ],
  [
    (r, l) => ({ ...base('motion', l, 'The bot stays at the same distance, but you DOUBLE the bolt speed. The time to hit it…', 'Time = distance ÷ speed.', T.feedback),
      kind: 'choice', choices: ['doubles', 'halves', 'stays the same'], sim: 'bolt', params: { distance: 40, time: 2 }, simValue: 20, answer: 1, steps: ['t = d ÷ v. Twice the speed → half the time.'] }),
    (r, l) => {
      const v = pick(r, [10, 20]), t = int(r, 2, 5), d = v * t;
      return { ...base('motion', l, `${BOLT}\nProblem: the bot is ${d} m away, the bolt flies ${v} m/s. How long until it hits?`, 'Check the formula for time.', T.checkEach),
        kind: 'mistake', work: [`d = ${d} m, v = ${v} m/s.`, 't = d × v.', `t = ${d} × ${v} = ${d * v} s.`], answer: 1, steps: ['t = d ÷ v.', `t = ${d} ÷ ${v} = ${t} s.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Measure the distance to the bot', 'Divide the distance by the bolt speed', 'Now you know the flight time of the bolt', 'Fire — the bolt hits after exactly that time']);
      return { ...base('motion', l, 'A bot stands still. Order the steps to know when your bolt will hit it.', 'You can only divide once you know the distance.', T.order), kind: 'order', items, answer, steps: ['Distance → ÷ speed → flight time → fire and watch.'] };
    },
  ],
  [
    (r, l) => ({ ...base('motion', l, 'Same launch speed on flat ground: a shot at 30° and a shot at 60°. Which lands farther?', 'sin(2 × 30°) vs sin(2 × 60°).', T.feedback),
      kind: 'choice', choices: ['30°', '60°', 'They land at the same distance'], sim: 'cannon', params: { speed: 20, g: 5, target: 69.3 }, simValue: 30, answer: 2, steps: ['The range uses sin(2θ): sin(2 × 30°) = sin 60° and sin(2 × 60°) = sin 120°.', 'sin 60° = sin 120° ≈ 0.87, so both shots land at the same distance.', 'Angles that add up to 90° always share the range.'] }),
    (r, l) => {
      const v = pick(r, [16, 18, 20]), th = pick(r, [25, 30, 35]), g = 5;
      const R = round((v * v * Math.sin((2 * th * Math.PI) / 180)) / g, 1);
      return { ...base('motion', l, `Find TWO different angles that both hit the target ${R} m away (speed ${v} m/s, g = ${g} m/s²).`, 'Angles that add up to 90° have the same range.', T.many),
        kind: 'design', sim: 'cannon', sliders: [{ key: 'a1', label: 'Angle 1', min: 5, max: 85, step: 0.5, unit: '°' }, { key: 'a2', label: 'Angle 2', min: 5, max: 85, step: 0.5, unit: '°' }],
        params: { speed: v, g, target: R }, check: 'aimPair', answer: [th, 90 - th], steps: [`sin(2θ) = ${R} × ${g} / ${v}² → θ = ${th}°.`, `The partner angle is 90 − ${th} = ${90 - th}°.`] };
    },
    (r, l) => {
      const v = pick(r, [10, 14, 20]);
      return { ...base('motion', l, `${BOLT}\nProblem: the longest range at ${v} m/s on a small moon (g = 5 m/s²).`, 'Check the formula: what happens to v?', T.checkEach),
        kind: 'mistake', work: ['The longest range is at 45°, where sin 90° = 1.', 'R = v × sin(2θ) / g.', `R = ${v} / 5 = ${v / 5} m.`], answer: 1, steps: ['R = v² sin(2θ) / g — the speed is SQUARED.', `R = ${v * v} / 5 = ${(v * v) / 5} m.`] };
    },
  ],
];

// ---------------- 🤝 teams (game theory) ----------------
const teams: Gen[][] = [
  [
    (r, l) => ({ ...base('teams', l, 'Practice fund: 4 scouts have 10 coins each. Three put 4 coins each into the fund; in this practice game HQ doubles it and shares it between all 4. You put in NOTHING. At the end, who has more coins?', 'Work out the share first. Everyone gets the same share.', T.feedback),
      kind: 'choice', choices: ['You — because the others paid for you', 'A scout who put in 4', 'Everyone has the same'], sim: 'payoff', params: { players: 4, mult: 2, budget: 10, others: 4 }, simValue: 0, answer: 0,
      steps: ['Fund: 3 × 4 = 12, doubled 24, shared by 4 = 6 each.', 'You: 10 + 6 = 16. The others: 6 + 6 = 12.', 'The free rider has more — but if everybody kept their coins, everybody would have only 10.'] }),
    (r, l) => {
      const n = pick(r, [3, 4]), c = int(r, 2, 4), f = n * c;
      return { ...base('teams', l, `${BOLT}\nProblem: ${n} scouts put ${c} coins each into a practice fund. HQ doubles the practice fund and shares it equally. How much does each get?`, 'What does "doubles" mean?', T.checkEach),
        kind: 'mistake', work: [`The fund: ${n} × ${c} = ${f} coins.`, `Doubled: ${f} + 2 = ${f + 2} coins.`, `Each gets ${f + 2} ÷ ${n}.`], answer: 1,
        steps: [`Doubled means × 2: ${f} × 2 = ${2 * f}.`, `Each gets ${2 * f} ÷ ${n} = ${round((2 * f) / n)} coins.`] };
    },
    (r, l) => {
      const { items, answer } = shuffled(r, ['Everyone puts coins into the fund', 'HQ doubles the fund', 'The doubled fund is shared equally', 'Everyone counts their coins']);
      return { ...base('teams', l, 'Put the steps of the practice fund in order.', 'You can only double what is already in the fund.', T.order), kind: 'order', items, answer, steps: ['Give → double → share → count.'] };
    },
  ],
  [
    (r, l) => ({ ...base('teams', l, `${BOLT}\nPayoff table: both share 6 each; you share & they keep: you 2, they 8; you keep & they share: you 8, they 2; both keep 4 each. Is sharing a dominant strategy?`, 'Compare your payoffs column by column.', T.checkEach),
      kind: 'mistake', work: ['If the other clan shares, keeping gives me 8 instead of 6.', 'If the other clan keeps, sharing gives me 2 instead of 4.', 'So sharing is better for me in both cases.'], answer: 2,
      steps: ['Lines 1 and 2 are true: keeping beats sharing in BOTH cases (8 > 6 and 4 > 2).', 'So KEEPING is the dominant strategy — yet both keeping (4, 4) is worse than both sharing (6, 6).'] }),
    (r, l) => {
      const { items, answer } = shuffled(r, ['List every choice each player has', 'Write the payoff for every combination of choices', 'For each choice of the other player, find your best reply', 'If one choice is always your best reply, it is a dominant strategy']);
      return { ...base('teams', l, 'Order the steps to find a dominant strategy.', 'You need the table before you can compare.', T.order), kind: 'order', items, answer, steps: ['Choices → payoff table → best replies → dominant strategy.'] };
    },
    (r, l) => ({ ...base('teams', l, '4 players, multiplier 1.6, budget 10. Everyone else gives all 10 coins. If you give 10 too (instead of 0), your coins at the end…', 'Your coin comes back only 1.6 ÷ 4 = 0.4.', T.feedback),
      kind: 'choice', choices: ['go up', 'go down by 6', 'stay the same'], sim: 'payoff', params: { players: 4, mult: 1.6, budget: 10, others: 10 }, simValue: 10, answer: 1,
      steps: ['Give 0: 10 + 1.6 × 30 ÷ 4 = 22.', 'Give 10: 0 + 1.6 × 40 ÷ 4 = 16.', '16 − 22 = −6 for you — but +6 for EACH of the other 3. The team gains 12.'] }),
  ],
  [
    (r, l) => ({ ...base('teams', l, `${BOLT}\nStag hunt: (stag, stag) gives 5 each; a hare gives 2 to its hunter; a lone stag hunter gets 0. Find the Nash equilibria.`, 'An equilibrium: nobody gains by switching ALONE.', T.checkEach),
      kind: 'mistake', work: ['(hare, hare): if I switch to stag alone I get 0 instead of 2.', 'So (hare, hare) is NOT a Nash equilibrium.', 'So (stag, stag) is the only equilibrium.'], answer: 1,
      steps: ['Switching makes me WORSE off (0 < 2), so nobody wants to switch: (hare, hare) IS an equilibrium.', 'There are two equilibria: (stag, stag) and (hare, hare).'] }),
    (r, l) => {
      const { items, answer } = shuffled(r, ['Cooperate in the first round', 'Look at what the other player did in the last round', 'Do the same as they did', 'Repeat in every round']);
      return { ...base('teams', l, 'Order the rules of tit-for-tat.', 'What happens before there is any "last round"?', T.order), kind: 'order', items, answer, steps: ['Start nice → look at their last move → copy it → repeat.'] };
    },
    (r, l) => {
      const T2 = int(r, 20, 34);
      const q = Math.floor(T2 / 4), rem = T2 % 4, ans = [q + (rem > 0 ? 1 : 0), q + (rem > 1 ? 1 : 0), q + (rem > 2 ? 1 : 0), q];
      return { ...base('teams', l, `Threshold public good: the Meteor Shield needs exactly ${T2} coins from 4 scouts (at most 10 each). Find a FAIR plan: nobody gives more than 2 coins more than anyone else.`, 'Start from an equal share, then spread the rest.', T.many),
        kind: 'design', sliders: [1, 2, 3, 4].map(i => ({ key: `p${i}`, label: `Scout ${i}`, min: 0, max: 10, step: 1, unit: 'coins' })), params: { target: T2, spread: 2 }, check: 'fairShare', answer: ans,
        steps: [`${T2} ÷ 4 = ${round(T2 / 4)}.`, `For example ${ans.join(' + ')} = ${T2}, and the biggest minus the smallest is ${Math.max(...ans) - Math.min(...ans)} ≤ 2 ✔`] };
    },
  ],
];

export const THINKING: Record<TopicId, Gen[][]> = { power, oxygen, plants, heat, area, motion, teams, triz: TRIZ_THINK, neuro: NEURO_THINK };
