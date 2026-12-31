// World system: 📻 Dr. Molly calls at the moment of need (competitor research: a lesson is worth most when it fixes a real problem).
// When something goes wrong at a player's base — machines go dark at night, a greenhouse grows at half speed —
// Molly calls: a one-minute task made from the real situation. Right → help arrives at once. No call more than every 6 minutes.
import { MODULE_BY_ID, POWER_RANGE, greenhouseGrowth, hpOf, isBroken, maxHpOf, repairCost, wattsOf, type Placed } from '../../shared/buildings';
import { tuneTask, TUNE_MINUTES } from '../../shared/learning/tune';
import type { Level, Task } from '../../shared/learning/types';
import { LifeState } from '../../shared/protocol';
import { rocketLevel } from '../../shared/levels';
import { toView } from '../../shared/learning/tasks';
import { onToy } from '../../shared/toymoon';
import { inGlow } from '../../shared/glowside';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import type { Player } from './common';

const GAP_MS = Number(process.env.LEO_CALL_GAP ?? 360) * 1000;   // at most one call per player every 6 minutes
const CHECK_S = Number(process.env.LEO_CALL_CHECK ?? 10);         // look for trouble every 10 s
const BATTERY_GIFT = 35;                                           // the price of one Battery
let nextCheck = 0, callId = 0;

export type CallKind = 'blackout' | 'greenhouse' | 'repair';
export interface Call { id: number; kind: CallKind; task: Task; mod: number; until: number }

const H = { principle: 'Feedback', text: 'Use the real numbers of YOUR base — look around you, then calculate.' };

/** Find trouble near each player and offer Molly's help. */
function tickCalls(this: World) {
  if (this.time < nextCheck) return;
  nextCheck = this.time + CHECK_S;
  const now = Date.now();
  let night: Placed[] | null = null;
  for (const p of this.players.values()) {
    if (p.call && this.time > p.call.until) p.call = null; // not answered: Molly hangs up
    if (p.life !== LifeState.Alive || p.studying || p.little || p.task || p.call || p.offer || onToy(p.x, p.z) || inGlow(p.x) || this.siege) continue;
    if (now - (p.lastCallAt ?? 0) < GAP_MS) continue;
    const L = p.profile.learn; if (L.level < 0) continue;
    const k = this.teamOf(p.profile.name), tf = this.teamFn();
    const near = (m: Placed, r: number) => Math.hypot(m.x - p.x, m.z - p.z) <= r;
    // 🌙 machines dark at night
    if (this.night) {
      night ??= this.nightPower();
      const mine = night.filter(m => tf(m.owner) === k && !isBroken(m));
      const dark = mine.filter(m => MODULE_BY_ID[m.type].needsPower && !m.powered && near(m, 30));
      if (dark.length && mine.some(m => m.type === 'solar')) {
        const W = dark.reduce((s, m) => s + wattsOf(m), 0), B = wattsOf({ type: 'battery', mk: L.mk?.power });
        const n = Math.ceil(W / B);
        const list = [...new Set(dark.map(m => MODULE_BY_ID[m.type].name))].join(', ');
        const task: Task = { topic: 'power', level: L.level as Level, prompt: `📻 BLACKOUT! It is night and ${dark.length} of your machines are dark (${list}) — together they need ${W} W. A Battery gives ${B} W at night (it must stand within ${POWER_RANGE} m of a Solar Panel to charge by day). How many Batteries do they need?`,
          hint: 'Divide the watts needed by the watts of one Battery — and round UP.', triz: H, kind: 'number', unit: 'batteries', answer: n,
          steps: [`${W} W ÷ ${B} W = ${(W / B).toFixed(2)}`, `Round up: ${n} Batteries. Build them near your Solar Panels!`], gen: 'call-blackout' };
        this.offerCall(p, 'blackout', task, dark[0].id, '🌙 Blackout at your base!', `${dark.length} machine${dark.length > 1 ? 's are' : ' is'} dark. Solve Molly's one-minute power task — HQ sends emergency power and the coins for a Battery.`);
        continue;
      }
    }
    // 🌱 a greenhouse growing at half speed (daytime)
    if (!this.night) {
      const mods = this.dayPower().filter(m => tf(m.owner) === k && !isBroken(m));
      const g = mods.find(m => m.type === 'greenhouse' && m.powered && near(m, 18) && (m.tunedUntil ?? 0) < now && greenhouseGrowth(m, mods).growth < 1);
      if (g) {
        const task = tuneTask(g, mods, L.level as Level, { ice: 0, oxygenGoal: rocketLevel(this.teamState(k).level).oxygenPoints });
        if (task) { this.offerCall(p, 'greenhouse', { ...task, prompt: task.prompt.replace('🔧 TUNE YOUR GREENHOUSE', '📻 YOUR GREENHOUSE IS SLOW'), gen: 'call-greenhouse' }, g.id, '🌱 Your greenhouse grows slowly', 'Molly sees a problem with your greenhouse. Find what limits it — and she tunes it for you (+25% coins for 30 min).'); continue; }
      }
    }
    // 🔧 broken buildings at your base (after a siege, raid or meteors): how much does the repair cost?
    {
      const broken = this.save.data.modules.filter(m => tf(m.owner) === k && near(m, 25) && !m.hqPaid && repairCost(m) > 0 && hpOf(m) / maxHpOf(m) < 0.8).slice(0, 4);
      if (broken.length >= 2) {
        const parts = broken.map(m => ({ name: MODULE_BY_ID[m.type].name, price: MODULE_BY_ID[m.type].price, lost: Math.round((1 - hpOf(m) / maxHpOf(m)) * 100), cost: repairCost(m) }));
        const total = parts.reduce((s, x) => s + x.cost, 0);
        const task: Task = { topic: 'area', level: L.level as Level, prompt: `📻 DAMAGE REPORT: a repair costs HALF the building's price × how much of it is broken (rounded up). ${parts.map(x => `${x.name} (price ${x.price}) is ${x.lost}% broken`).join('; ')}. How many coins do ALL these repairs cost together?`,
          hint: 'For each one: price ÷ 2 × the broken part (as a fraction), round up. Then add them.', triz: H, kind: 'number', unit: 'coins', answer: total, tol: parts.length,
          steps: [...parts.map(x => `${x.name}: ${x.price} ÷ 2 × ${x.lost}% ≈ ${x.cost}`), `Total: ${total} coins`], gen: 'call-repair' };
        this.offerCall(p, 'repair', task, broken[0].id, '🔧 Damage at your base', `${broken.length} buildings are damaged. Work out the repair bill with Molly — HQ pays half of it.`);
      }
    }
  }
}

function offerCall(this: World, p: Player, kind: CallKind, task: Task, mod: number, title: string, text: string) {
  p.lastCallAt = Date.now();
  p.call = { id: ++callId, kind, task, mod, until: this.time + 25 };
  this.send(p, { t: 'call', id: p.call.id, title, text });
  this.metric(p, 'call', 1, kind);
  log.event(`[call] ${ltag(p.profile.name)} ${kind}`);
}

/** Y = help Molly (the task opens), N = later. */
function onCall(this: World, p: Player, id: number, accept: boolean) {
  const c = p.call;
  if (!c || c.id !== id) return;
  if (!accept) { p.call = null; return; }
  if (this.time > c.until) { p.call = null; return this.err(p, '📻 Molly hung up — she will call again next time.'); }
  const tid = this.nextTaskId++;
  p.task = { tid, task: c.task, mode: 'call', node: `${c.kind}:${c.mod}`, tries: 0, hint: false, diff: 2 }; p.taskOffer = null; p.callUntil = this.time + ANSWER_SECS;
  const view: any = toView(c.task, tid);
  if (process.env.LEO_TEST_REVEAL_ANSWERS === '1') view.answer = c.task.answer;
  this.send(p, { t: 'task', task: view, mode: 'call', node: p.task.node, diff: 2 });
  p.call = null;
}

/** 📻 Working on Molly's question right now: monsters wait (90 s at most, and AFTER_SECS more to read the answer and look around). */
const ANSWER_SECS = 90, AFTER_SECS = 8;
function answeringCall(this: World, p: Player) {
  const until = p.callUntil ?? 0; if (this.time >= until) return false;
  if (p.task?.mode !== 'call') p.callUntil = Math.min(until, this.time + AFTER_SECS); // the task is over
  return true;
}

/** The call task was solved: help arrives. */
function callSolved(this: World, p: Player, node: string) {
  const [kind, id] = node.split(':');
  const k = this.teamOf(p.profile.name), now = Date.now();
  if (kind === 'blackout') {
    const ts = this.teamState(k); ts.turboUntil = Math.min(now + 10 * 60_000, Math.max(now, ts.turboUntil ?? 0) + 5 * 60_000); this.save.markDirty(); // never more than 10 min ahead
    // the coins for a Battery: once per player per game night (no farming a dark machine every night-call)
    const nightNo = this.nightNo; // counted at nightfall: the day clock is not even any more (short nights)
    const gift = p.batteryGiftNight === nightNo ? 0 : BATTERY_GIFT; p.batteryGiftNight = nightNo;
    if (gift) { p.profile.vault += gift; this.store.markDirty(p.profile.name); this.send(p, { t: 'gain', amount: gift, x: p.x, y: p.y + 2.5, z: p.z, what: 'FOR A BATTERY' }); }
    this.tellTeam(k, `📻 ${p.profile.name} solved Molly's blackout task: emergency power (+25% batteries for 5 min)${gift ? ` and ${gift} coins for a new Battery` : ''}!`);
    this.recompute();
  } else if (kind === 'repair') {
    // HQ pays half of the bill (the real repair cost of the team's damaged buildings near the player now)
    const tf = this.teamFn(), dmg = this.save.data.modules.filter(m => tf(m.owner) === k && !m.hqPaid && Math.hypot(m.x - p.x, m.z - p.z) <= 25 && repairCost(m) > 0);
    const half = Math.min(150, Math.floor(dmg.reduce((s, m) => s + repairCost(m), 0) / 2));
    for (const m of dmg) m.hqPaid = true; // once per damage: paid again only after a repair
    this.save.markDirty();
    if (half > 0) { p.profile.vault += half; this.store.markDirty(p.profile.name); this.send(p, { t: 'gain', amount: half, x: p.x, y: p.y + 2.5, z: p.z, what: 'HQ PAYS HALF THE REPAIRS' }); }
    this.send(p, { t: 'sys', text: '📻 Molly: right! Now repair them with E next to each building.' });
  } else if (kind === 'greenhouse') {
    const m = this.save.data.modules.find(x => x.id === Number(id));
    if (m && !isBroken(m)) { m.tunedUntil = now + TUNE_MINUTES * 60_000; this.save.markDirty(); this.recompute(); this.broadcast({ t: 'mods', add: [this.modSnap(m)] }); }
    this.send(p, { t: 'sys', text: '📻 Molly tuned your greenhouse: +25% coins for 30 minutes. Fix the limiting factor for good: a Water Pump or a Habitat Dome within 14 m!' });
  }
  this.metric(p, 'call_ok', 1, kind);
  this.sendYou(p);
}

declare module '../room' {
  interface World { tickCalls: typeof tickCalls; offerCall: typeof offerCall; onCall: typeof onCall; callSolved: typeof callSolved; answeringCall: typeof answeringCall }
}
export const callsMethods = { tickCalls, offerCall, onCall, callSolved, answeringCall };
