// 🔧 Tune a building: a task made from the REAL numbers of your base (Lab knowledge used in the world).
// Solve it right → the building works 25% better for 30 minutes (and you get Molly Stars).
import { MODULE_BY_ID, POWER_RANGE, greenhouseGrowth, turretRange, wattsOf, type ModuleId, type Placed } from '../buildings';
import type { Level, Task, TopicId, TrizHint } from './types';

export const TUNE_MINUTES = 30, TUNE_MUL = 1.25, TURRET_RANGE = 16, TURRET_TUNED_RANGE = 20;
/** Which buildings can be tuned, and which Lab topic the task comes from. */
export const TUNABLE: Partial<Record<ModuleId, { topic: TopicId; what: string }>> = {
  solar: { topic: 'power', what: '+25% watts' },
  battery: { topic: 'power', what: '+25% watts at night' },
  oxygen: { topic: 'oxygen', what: 'counts 25% more for readiness' },
  pump: { topic: 'heat', what: 'counts 25% more for readiness' },
  greenhouse: { topic: 'plants', what: '+25% coins' },
  turret: { topic: 'motion', what: 'shoots farther (20 m)' },
  mine: { topic: 'power', what: 'digs +1 more' },
  fuelplant: { topic: 'oxygen', what: 'makes fuel twice as fast' },
};
export const isTunable = (t: ModuleId) => !!TUNABLE[t];
export const isTuned = (m: Placed, now = Date.now()) => (m.tunedUntil ?? 0) > now;

const H: TrizHint = { principle: 'Feedback', text: 'Use the real numbers of YOUR base — look around you, then calculate.' };
const near = (a: Placed, b: Placed) => Math.hypot(a.x - b.x, a.z - b.z) <= POWER_RANGE;

/** The tuning task for building `m`, with the team's buildings `mods` (with power), team storage and the Oxygen stage goal of the team's rocket level
 *  (`rocketLevel(n).oxygenPoints`). Null = nothing to calculate here yet. */
export function tuneTask(m: Placed, mods: Placed[], level: Level, res: { ice: number; oxygenGoal?: number; /** 🌙 level: generators count only if they also run at night */ night?: boolean }, rich = false): Task | null {
  const T = TUNABLE[m.type]; if (!T) return null;
  const base = (prompt: string, hint: string) => ({ topic: T.topic, level, prompt: `🔧 TUNE YOUR ${MODULE_BY_ID[m.type].name.toUpperCase()}\n${prompt}`, hint, triz: H, gen: `tune-${m.type}` });
  switch (m.type) {
    case 'solar': case 'battery': {
      const machines = mods.filter(o => MODULE_BY_ID[o.type].needsPower && near(o, m));
      const W = machines.reduce((s, o) => s + wattsOf(o), 0);
      if (!W) return null;
      const per = wattsOf(m), ans = Math.ceil(W / per);
      const list = Object.entries(machines.reduce((acc, o) => { const k = `${MODULE_BY_ID[o.type].name} (${wattsOf(o)} W)`; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {} as Record<string, number>)).map(([k, n]) => `${n} × ${k}`).join(', ');
      return { ...base(`The machines within 14 m of this ${m.type === 'solar' ? 'panel' : 'battery'}: ${list} — together ${W} W. One ${m.type === 'solar' ? `Solar Panel gives ${per} W by day` : `Battery gives ${per} W at night`}. How many ${m.type === 'solar' ? 'panels' : 'batteries'} do they need?`, 'Divide the watts needed by the watts of one, then round UP — half a panel does not exist.'),
        kind: 'number', unit: m.type === 'solar' ? 'panels' : 'batteries', answer: ans,
        steps: [`${W} W ÷ ${per} W = ${(W / per).toFixed(2)}`, `Round up: ${ans}.`], mistakes: [{ value: Math.floor(W / per), why: 'You rounded down — then some machines stay dark. Always round UP.' }].filter(x => x.value !== ans) };
    }
    case 'oxygen': {
      const k = mods.filter(o => o.type === 'oxygen' && o.powered).length; // on 🌙 levels the caller counts only those that also run at night
      const w = res.night ? 'working (day AND night)' : 'working';
      const goal = res.oxygenGoal ?? 25, have = k * 5, all = Math.ceil(goal / 5);
      // the stage is already full: nothing is missing, so ask how many generators the whole stage needs
      if (have >= goal) return { ...base(`Each ${res.night ? 'Oxygen Generator that works day AND night' : 'working Oxygen Generator'} gives 5 points to the Oxygen stage. The stage is full at ${goal} points — and your base has ${k} ${res.night ? 'such' : 'working'} generators, so it IS full. How many working generators does a full stage need at least?`, 'How many times does 5 fit into the points of a full stage?'),
        kind: 'number', unit: 'generators', answer: all, steps: [`${goal} ÷ 5 = ${all} generators`, k > all ? `You have ${k}: ${k - all} more than the stage needs.` : `You have exactly ${k}. Keep them all powered!`] };
      const more = Math.ceil((goal - have) / 5);
      return { ...base(`Each ${res.night ? 'Oxygen Generator that works day AND night' : 'working Oxygen Generator'} gives 5 points to the Oxygen stage. Your base has ${k} ${w} (${have} points). The stage is full at ${goal} points. How many MORE generators do you need?`, 'How many points are missing? How many generators make that many?'),
        kind: 'number', unit: 'generators', answer: more, steps: [`${goal} − ${have} = ${goal - have} points missing`, `${goal - have} ÷ 5 = ${more}`] };
    }
    case 'pump': {
      const W = wattsOf(m), g = Math.round((W * 60) / 334);
      return { ...base(`This Water Pump uses ${W} W to melt ice into water. Melting 1 g of ice needs 334 J (1 W = 1 J every second). How many grams of ice can it melt in ONE minute?`, 'Energy in a minute = watts × seconds. Then divide by the energy for one gram.'),
        kind: 'number', unit: 'g', answer: g, tol: 2, steps: [`${W} W × 60 s = ${W * 60} J`, `${W * 60} J ÷ 334 J/g ≈ ${g} g`] };
    }
    case 'greenhouse': {
      const gr = greenhouseGrowth(m, mods);
      const names = ['☀️ light', '💧 water', '🫁 CO₂'], vals = [gr.light, gr.water, gr.co2];
      const min = Math.min(...vals), lims = vals.flatMap((v, i) => (v === min ? [i] : [])), lim = lims[0];
      if (vals.every(v => v === 1)) return { ...base(`Your greenhouse has full light, water (a pump nearby) and CO₂ (a Habitat Dome nearby). It makes ${gr.coins} coins every 30 s. How many coins in 10 minutes?`, '10 minutes = how many times 30 seconds?'),
        kind: 'number', unit: 'coins', answer: gr.coins * 20, steps: ['10 min = 600 s; 600 ÷ 30 = 20', `20 × ${gr.coins} = ${gr.coins * 20}`] };
      return { ...base(`Look at your greenhouse: light ${gr.light ? 'full' : 'none'}, water ${gr.water === 1 ? 'full (a pump nearby)' : 'half (no pump within 14 m)'}, CO₂ ${gr.co2 === 1 ? 'full (a dome nearby)' : 'half (no Habitat Dome within 14 m)'}. Plants grow only as fast as the SMALLEST of the three. What limits it?${lims.length > 1 ? ' (Two of them tie — either one is right.)' : ''}`, 'The limiting factor is the one there is least of.'),
        kind: 'choice', choices: names, answer: lim, alt: lims.slice(1), // a tie: every smallest need is a right answer
        steps: [lims.length > 1 ? `${lims.map(i => names[i]).join(' and ')} are both the smallest — fix BOTH and the greenhouse grows faster.` : `${names[lim]} is the smallest — fix it and the greenhouse grows faster.`] };
    }
    case 'turret': {
      const keep = mods.filter(o => o.type === 'pad' || o.type === 'beacon' || o.type === 'habitat');
      if (!keep.length) return null;
      const t = keep.reduce((a, b) => (Math.hypot(a.x - m.x, a.z - m.z) < Math.hypot(b.x - m.x, b.z - m.z) ? a : b));
      const d = Math.round(Math.hypot(t.x - m.x, t.z - m.z));
      const s = 40, tt = Math.round((d / s) * 100) / 100;
      return { ...base(`The closest ${MODULE_BY_ID[t.type].name} is ${d} m from this turret. A laser bolt flies ${s} m every second. How long does a bolt need to get there?`, 'time = distance ÷ speed'),
        kind: 'number', unit: 's', answer: tt, tol: 0.02, steps: [`t = ${d} m ÷ ${s} m/s = ${tt} s`, d <= turretRange(m) ? `It is within range (${turretRange(m)} m) — your turret protects it.` : `It is farther than ${turretRange(m)} m — build a turret closer!`] };
    }
    case 'mine': {
      const per = rich ? 2 : 1;
      return { ...base(`This Mine digs ${per} every 30 seconds${rich ? ' (a RICH deposit)' : ''}. How much does it dig in one hour?`, 'How many times does 30 s fit into one hour?'),
        kind: 'number', unit: 'pieces', answer: per * 120, steps: ['1 h = 3600 s; 3600 ÷ 30 = 120', `120 × ${per} = ${per * 120}`] };
    }
    case 'fuelplant': {
      const f = Math.floor(res.ice / 2);
      return { ...base(`The Fuel Plant splits water: 2 ice → 1 rocket fuel. Your team has ${res.ice} ice. How much fuel can it make from it?`, 'How many pairs of ice are there?'),
        kind: 'number', unit: 'fuel', answer: f, steps: [`${res.ice} ÷ 2 = ${(res.ice / 2).toFixed(1)}`, `Only whole pairs count: ${f}`] };
    }
  }
  return null;
}

/** 🔧 Gear tuning: a task from the real numbers of your own gadget (motion: speed, distance, time; rates).
 *  `distHome`: metres to the player's nearest building on this planet, null = no base here (then the distance is an "imagine" one). */
export const GEAR_TUNABLE = ['boots', 'jetpack', 'hoverboard', 'rover'] as const;
export type GearTunable = (typeof GEAR_TUNABLE)[number];
export function gearTuneTask(id: GearTunable, level: Level, s: { walk: number; speedMul: number; jetFuel: number; hoverMul: number; roverSpeed: number }, distHome: number | null, r: () => number): Task {
  const base = (topic: TopicId, prompt: string, hint: string) => ({ topic, level, prompt: `🔧 TUNE YOUR ${id === 'boots' ? 'SPEED BOOTS' : id === 'jetpack' ? 'JET PACK' : id === 'hoverboard' ? 'HOVERBOARD' : 'MOON ROVER'}\n${prompt}`, hint, triz: H, gen: `gear-${id}` });
  switch (id) {
    case 'boots': {
      const home = distHome === null ? 0 : Math.round(distHome / 5) * 5, real = home >= 20; // a base next door makes no task
      const d = real ? home : 30 + Math.floor(r() * 9) * 5;
      const v = Math.round(s.walk * s.speedMul * 10) / 10, t = Math.round((d / v) * 10) / 10;
      return { ...base('motion', `With your Speed Boots you walk ${v} m every second (running with Shift is even faster). ${real ? `Your base is about ${d} m away.` : `Imagine a Star Crystal ${d} m away.`} How many seconds do you need to WALK there?`, 'time = distance ÷ speed'),
        kind: 'number', unit: 's', answer: t, tol: 0.2, steps: [`t = ${d} m ÷ ${v} m/s ≈ ${t} s`] };
    }
    case 'hoverboard': {
      const v = Math.round(s.walk * s.hoverMul * 10) / 10, sec = 5 + Math.floor(r() * 4) * 5, x = Math.round(v * sec);
      return { ...base('motion', `Your Hoverboard glides ${v} m every second. How far do you get in ${sec} seconds?`, 'distance = speed × time'),
        kind: 'number', unit: 'm', answer: x, tol: 1, steps: [`${v} m/s × ${sec} s = ${x} m`] };
    }
    case 'jetpack': {
      const F = s.jetFuel, used = Math.max(0.5, Math.round(F * (0.2 + r() * 0.5) * 2) / 2), left = Math.round(((F - used) / F) * 100);
      return { ...base('motion', `A full tank of your Jet Pack lasts ${F} seconds of flying. You have flown ${used} s. How many PERCENT of the tank are left?`, 'What part of the tank did you use? The rest is left. Part ÷ whole × 100.'),
        kind: 'number', unit: '%', answer: left, tol: 1, steps: [`left: ${F} − ${used} = ${F - used} s`, `${F - used} ÷ ${F} × 100 ≈ ${left} %`] };
    }
    case 'rover': {
      const v = s.roverSpeed, sec = 10 + Math.floor(r() * 5) * 5, x = v * sec;
      return { ...base('power', `Your Moon Rover drives ${v} m every second. How far does it drive in ${sec} seconds?`, 'distance = speed × time'),
        kind: 'number', unit: 'm', answer: x, steps: [`${v} m/s × ${sec} s = ${x} m`] };
    }
  }
}
