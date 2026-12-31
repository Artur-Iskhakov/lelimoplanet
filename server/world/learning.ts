// World system: learning — the Molly Institute, Molly Stars, research (tech tree), tasks and the Library.
import crypto from 'node:crypto';
import { labDist, PLAYER, RANGE } from '../../shared/config';
import { CHALLENGE_BONUS, CHALLENGE_TASKS, TECH_BY_ID, challengeTopic, researchBlocker, starsFor } from '../../shared/learning/tech';
import { checkAnswer, makeOffer, solution, stepHint, toView } from '../../shared/learning/tasks';
import { TOPIC_BY_ID } from '../../shared/learning/topics';
import type { Answer, Level, Task, TopicId } from '../../shared/learning/types';
import { LifeState, type AttemptView, type LearnView } from '../../shared/protocol';
import { isBroken, maxHpOf, MODULE_BY_ID } from '../../shared/buildings';
import { MK_BY_TOPIC, mkBlocker } from '../../shared/upgrades';
import { GEAR_TUNABLE, gearTuneTask, isTunable, isTuned, TUNABLE, TUNE_MINUTES, tuneTask, type GearTunable } from '../../shared/learning/tune';
import { DEPOSITS, MINE_REACH } from '../../shared/resources';
import { rocketLevel } from '../../shared/levels';
import { adapt, counts as adaptCounts, topicLevel, type Outcome } from '../../shared/learning/adapt';
import { instBucket } from '../../shared/telemetry';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import { BOT_DEF, inSafe, type Player } from './common';
import { studyAwayBlocker } from '../../shared/learning/anywhere';
import { isHostile } from '../../shared/crews';
import { onNova } from '../../shared/planets';
import { onToy } from '../../shared/toymoon';

const TRIES = 2; // two tries per task, then the worked solution is shown
const REVIEW_TASKS = 3; // daily review: 3 mixed tasks, double stars
const today = () => new Date().toISOString().slice(0, 10);

/** Mastery 0–100, fading 4 points per day without practice (so old topics come back in the daily review). */
export function mastery(k: { m?: number; at?: string } | undefined) {
  if (!k?.m) return 0;
  const days = k.at ? Math.max(0, (Date.now() - Date.parse(k.at)) / 86400_000) : 0;
  return Math.max(0, Math.round(k.m - days * 4));
}
/** Topics the player has researched (the ones the daily review can ask about). */
const learnedTopics = (nodes: string[]) => nodes.map(n => TECH_BY_ID[n]?.topic).filter((t): t is TopicId => !!t);

function learnView(this: World, p: Player): LearnView {
  const L = p.profile.learn;
  const m: Record<string, number> = {};
  for (const [t, k] of Object.entries(L.know)) m[t] = mastery(k);
  const done = L.review?.day === today() ? L.review.done : 0;
  const levels: Record<string, number> = {};
  if (L.level >= 0) for (const [t, k] of Object.entries(L.know)) if (k.lv) levels[t] = topicLevel(L.level, k.lv);
  return { level: L.level, stars: L.stars, nodes: L.nodes, know: L.know, mastery: m, mk: { ...(L.mk ?? {}) }, levels,
    review: { done, need: REVIEW_TASKS, available: learnedTopics(L.nodes).length > 0 },
    research: L.research ? { ...L.research, need: CHALLENGE_TASKS } : null,
    ...(L.paused && Object.keys(L.paused).length ? { paused: { ...L.paused } } : {}) }; // paused: researches set aside (node → tasks done); the client shows "continue"
}

/** Safe places to study: the Molly Institute on the plaza, or one of your own Habitat Domes. */
function atLab(this: World, p: Player) {
  if (labDist(p.x, p.z) < RANGE.lab + 1) return true;
  const me = p.profile.name.toLowerCase();
  return this.save.data.modules.some(m => m.type === 'habitat' && m.owner === me && Math.hypot(m.x - p.x, m.z - p.z) < 5);
}

/** 🔬 Learn where you stand: away from the Institute you may study only when it is calm — studying shields you, so it must
 *  never be an escape button. Returns one short sentence (why not), or null. */
function studyAway(this: World, p: Player): string | null {
  let near = Infinity;
  if (!inSafe(p.x, p.z)) { // on the plaza monsters can't hurt you anyway
    for (const b of this.bots) if (b.alive && BOT_DEF[b.kind].dmg > 0) near = Math.min(near, Math.hypot(b.x - p.x, b.z - p.z));
    for (const n of this.npcs) if (n.alive && (n.raid || isHostile(n.crew, p.profile.friends[n.crew], this.night))) near = Math.min(near, Math.hypot(n.x - p.x, n.z - p.z));
  }
  return studyAwayBlocker({ riding: p.rover || !!p.ride, battle: p.battle, sinceHit: this.time - p.lastHitAt, hostileDist: near, onToyMoon: onToy(p.x, p.z) });
}

function onStudy(this: World, p: Player, open: boolean) {
  if (open) {
    if (p.life !== LifeState.Alive) return;
    if (!p.studying && !this.atLab(p)) { const why = this.studyAway(p); if (why) return this.err(p, why); }
    p.studying = true; p.rover = false; p.hover = false;
    // 📊 inst_open (spec §8): first time the Institute opens for this player: seconds since login as a bucket, once, no info
    if (labDist(p.x, p.z) < RANGE.lab + 1 && !p.instChecked) {
      p.instChecked = true; // one database look per session, never again
      if (!this.database?.hasMetric(p.profile.name, 'inst_open')) this.metric(p, 'inst_open', instBucket((Date.now() - (p.loginAt ?? Date.now())) / 1000));
    }
  } else { p.studying = false; p.task = null; p.arcade = undefined; }
  this.sendYou(p);
}

function onLearnLevel(this: World, p: Player, level: number) {
  if (![0, 1, 2].includes(level)) return;
  const L = p.profile.learn;
  if (L.level !== level) for (const k of Object.values(L.know)) { delete k.lv; delete k.h; } // A8: a new chosen level starts every topic fresh
  L.level = level;
  this.store.markDirty(p.profile.name);
  this.sendYou(p);
}

function onResearch(this: World, p: Player, nodeId: string) {
  if (!p.studying) return this.err(p, 'Open the Molly Institute first.');
  const node = TECH_BY_ID[nodeId]; if (!node) return;
  const L = p.profile.learn;
  if (L.research?.node === nodeId) return this.sendYou(p); // already running
  // a research set aside earlier goes on where it was, and is never paid twice
  const kept = L.nodes.includes(nodeId) ? undefined : L.paused?.[nodeId];
  if (kept === undefined) {
    const why = researchBlocker(node, L.nodes, L.stars); if (why) return this.err(p, why);
    L.stars -= node.cost;
  }
  if (L.research) { // the running one waits with its progress (it was paid for)
    const old = TECH_BY_ID[L.research.node];
    (L.paused ??= {})[L.research.node] = L.research.done;
    if (old) this.send(p, { t: 'sys', text: `⏸ ${old.icon} ${old.title} waits for you (${L.research.done}/${CHALLENGE_TASKS}). Come back any time — it costs nothing.` });
  }
  if (L.paused) { delete L.paused[nodeId]; if (!Object.keys(L.paused).length) delete L.paused; }
  L.research = { node: nodeId, done: Math.min(CHALLENGE_TASKS - 1, Math.max(0, Math.floor(kept ?? 0))) };
  this.store.markDirty(p.profile.name);
  log.event(kept === undefined ? `[research] ${ltag(p.profile.name)} started ${nodeId} (−${node.cost} stars)` : `[research] ${ltag(p.profile.name)} went on with ${nodeId}`);
  this.sendYou(p);
}

/** Give the player a new task: practice on a topic, the next task of the running research, or the daily review. */
function onTaskRequest(this: World, p: Player, topic: TopicId | undefined, mode: 'practice' | 'research' | 'review', diff?: 1 | 2 | 3) {
  if (!p.studying) return this.err(p, 'Tasks are solved in a lab of the Molly Institute, where you are safe.');
  const L = p.profile.learn;
  if (L.level < 0) return this.err(p, 'Choose your level first.');
  let t: TopicId;
  let node: string | undefined;
  let prefer: 'concept' | 'calc' | undefined;
  if (mode === 'research') {
    if (!L.research) return this.err(p, 'Start a research first.');
    node = L.research.node;
    t = challengeTopic(TECH_BY_ID[node], L.research.done);
    prefer = L.research.done === 1 ? 'concept' : undefined; // every research has at least one "think" task
  } else if (mode === 'review') {
    const topics = learnedTopics(L.nodes);
    if (!topics.length) return this.err(p, 'Research a topic first — then you can review it.');
    // weakest topics first (spaced practice), but mix them up (interleaving)
    const ranked = [...topics].sort((a, b) => mastery(L.know[a]) - mastery(L.know[b]));
    t = ranked[Math.floor(Math.random() * Math.min(2, ranked.length))];
    const done = L.review?.day === today() ? L.review.done : 0;
    prefer = done % 2 === 1 ? 'concept' : undefined;
  } else {
    if (!topic || !TOPIC_BY_ID[topic]) return;
    t = topic;
  }
  const seed = crypto.randomInt(1, 2 ** 31 - 1), opt = { avoid: p.recentGens, prefer };
  const lv = topicLevel(L.level, L.know[t]?.lv); // A8: this topic's own level (the chosen one, moved by recent answers)
  const reveal = (v: any, task: Task) => { if (process.env.LEO_TEST_REVEAL_ANSWERS === '1') v.answer = task.answer; return v; }; // automated tests only
  if (diff) { // chosen directly: one task of that difficulty
    const task = makeOffer(t, lv, seed, opt)[diff - 1];
    p.recentGens = [task.gen!, ...p.recentGens].slice(0, 3);
    const tid = this.nextTaskId++;
    p.task = { tid, task, mode, node, tries: 0, hint: false, diff }; p.taskOffer = null;
    this.send(p, { t: 'task', task: reveal(toView(task, tid), task), mode, node, diff });
    return;
  }
  // ★ / ★★ / ★★★: three tasks to choose from — harder ones give more stars
  const items = makeOffer(t, lv, seed, opt).map((task, i) => ({ tid: this.nextTaskId++, task, diff: (i + 1) as 1 | 2 | 3 }));
  p.taskOffer = { mode, node, items }; p.task = null;
  this.send(p, { t: 'taskOffer', options: items.map(it => reveal({ ...toView(it.task, it.tid), diff: it.diff }, it.task)), mode, node });
}

/** The player chose one of the offered tasks. */
function onPick(this: World, p: Player, tid: number) {
  const it = p.taskOffer?.items.find(x => x.tid === tid);
  if (!it || !p.studying) return;
  const { mode, node } = p.taskOffer!;
  p.taskOffer = null;
  p.recentGens = [it.task.gen!, ...p.recentGens].slice(0, 3);
  p.task = { tid, task: it.task, mode, node, tries: 0, hint: false, diff: it.diff };
  const view: any = toView(it.task, tid);
  if (process.env.LEO_TEST_REVEAL_ANSWERS === '1') view.answer = it.task.answer;
  this.send(p, { t: 'task', task: view, mode, node, diff: it.diff });
}

/** Second hint level: the first step of the worked solution (costs one star from the reward). */
function onHint(this: World, p: Player, tid: number) {
  const cur = p.task;
  if (!cur || cur.tid !== tid) return;
  cur.hint = true;
  this.send(p, { t: 'hint', tid, step: stepHint(cur.task) });
}

function onAnswer(this: World, p: Player, tid: number, resp: Answer, usedHint: boolean) {
  const cur = p.task;
  if (!cur || cur.tid !== tid || (!p.studying && cur.mode !== 'tune' && cur.mode !== 'call' && cur.mode !== 'gear')) return; // 🔧 tuning happens at your base
  const { ok, close, why } = checkAnswer(cur.task, resp);
  const L = p.profile.learn;
  const know = (L.know[cur.task.topic] ??= { solved: 0, tries: 0 });
  know.tries++;
  const hinted = usedHint || cur.hint;
  let stars = 0, researched: string | undefined;
  const m0 = mastery(know);
  if (ok) {
    stars = starsFor(Math.max(0, L.level), hinted, cur.tries, cur.diff ?? 1);
    if (this.roleOf(p.profile.name) === 'scientist') { p.starCarry = (p.starCarry ?? 0) + stars * 0.5; const extra = Math.floor(p.starCarry); p.starCarry -= extra; stars += extra; } // 🔬 scientists earn 50% more
    know.solved++;
    know.m = Math.min(100, m0 + (100 - m0) * (cur.tries === 0 && !hinted ? 0.25 : 0.12));
    if (cur.mode === 'review') {
      if (L.review?.day !== today()) L.review = { day: today(), done: 0 };
      if (L.review.done < REVIEW_TASKS) { stars *= 2; L.review.done++; if (L.review.done === REVIEW_TASKS) this.event(p, 'review'); }
    }
    if (cur.mode === 'research' && L.research && L.research.node === cur.node) {
      L.research.done++;
      if (L.research.done >= CHALLENGE_TASKS) {
        researched = L.research.node;
        if (!L.nodes.includes(researched)) L.nodes.push(researched);
        L.research = null;
        stars += CHALLENGE_BONUS;
        const n = TECH_BY_ID[researched];
        this.sys(`🔬 ${p.profile.name} researched ${n.icon} ${n.title}!`);
        this.event(p, 'research');
      }
    }
    L.stars += stars; L.starsTotal += stars;
    this.event(p, 'solve');
    this.weekRight(p); // 🗓️ weekly streak and this week's goal
    if (cur.mode === 'tune') this.applyTune(p, Number(cur.node));
    if (cur.mode === 'call') this.callSolved(p, cur.node ?? '');
    if (cur.mode === 'gear') { (p.profile.gearTuned ??= {})[cur.node as GearTunable] = Date.now() + TUNE_MINUTES * 60_000; this.refreshStats(p); this.metric(p, 'tune_ok', 1, cur.node); this.send(p, { t: 'sys', text: `🔧 Gear tuned for ${TUNE_MINUTES} minutes!` }); }
  } else {
    cur.tries++;
    if (cur.tries >= TRIES) know.m = Math.max(0, m0 - 6);
  }
  know.at = new Date().toISOString();
  const finished = ok || cur.tries >= TRIES;
  // A8: adaptive difficulty — Institute tasks only (tuning and calls use the base's numbers, not the topic's level)
  let moved: { dir: 'up' | 'down'; level: number } | undefined;
  if (finished && L.level >= 0 && (cur.mode === 'practice' || cur.mode === 'research' || cur.mode === 'review')) {
    const o: Outcome = ok ? (cur.tries === 0 && !hinted ? 1 : 0.5) : 0;
    const a = adapt(know.h ?? [], know.lv ?? 0, adaptCounts(o, cur.diff ?? 2), know.m ?? 0, L.level);
    know.h = a.hist; know.lv = a.shift || undefined;
    if (a.moved) {
      moved = { dir: a.moved, level: topicLevel(L.level, a.shift) };
      log.event(`[adapt] ${ltag(p.profile.name)} ${cur.task.topic} ${a.moved} → level ${moved.level}`);
    }
  }
  this.database?.logAttempt({ player: p.profile.name.toLowerCase(), topic: cur.task.topic, level: cur.task.level, mode: cur.mode, ok, task: cur.task, resp, stars });
  this.send(p, { t: 'result', tid, ok, close, why, stars, steps: finished ? solution(cur.task) : undefined, triesLeft: finished ? 0 : TRIES - cur.tries, researched, mastery: Math.round(know.m ?? 0), adapt: moved });
  if (finished) p.task = null;
  this.store.markDirty(p.profile.name);
  this.sendYou(p);
}

/** 🔧 E/T next to a building of your team: a task from the real numbers of your base. Right → the building works 25% better for 30 min. */
function onTune(this: World, p: Player, id: number) {
  if (p.life !== LifeState.Alive || p.studying) return;
  const m = this.save.data.modules.find(x => x.id === id);
  if (!m || isBroken(m)) return this.err(p, 'Repair it first.');
  if (!isTunable(m.type)) return this.err(p, `The ${MODULE_BY_ID[m.type].name} has nothing to tune.`);
  const k = this.teamOf(p.profile.name);
  if (this.teamOf(m.owner) !== k) return this.err(p, 'You can tune only your team\'s buildings.');
  if (Math.hypot(m.x - p.x, m.z - p.z) > 7) return this.err(p, 'Walk closer to the building.');
  if (isTuned(m)) return this.err(p, `Already tuned — ${Math.ceil(((m.tunedUntil ?? 0) - Date.now()) / 60000)} more minutes.`);
  const L = p.profile.learn;
  if (L.level < 0) return this.err(p, 'Visit the Molly Institute on the plaza first and choose your level.');
  const tf = this.teamFn(), mods = this.dayPower().filter(o => tf(o.owner) === k && !isBroken(o));
  const me = mods.find(o => o.id === m.id) ?? m;
  const rich = m.type === 'mine' && DEPOSITS.some(d => d.rich && Math.hypot(d.x - m.x, d.z - m.z) <= MINE_REACH + 0.5);
  const ts = this.teamState(k), lv = rocketLevel(ts.level);
  // 🌙 night levels: a generator counts for the Oxygen stage only if it also runs at night: the same count as the readiness on the HUD
  if (m.type === 'oxygen' && lv.night) { const nightOn = new Map(this.nightPower().map(o => [o.id, !!o.powered])); for (const o of mods) o.powered = !!o.powered && nightOn.get(o.id) === true; }
  const task = tuneTask(me, mods, L.level as Level, { ice: ts.res?.ice ?? 0, oxygenGoal: lv.oxygenPoints, night: lv.night }, rich); // the Oxygen stage goal of THIS team's rocket level
  if (!task) return this.err(p, m.type === 'turret' ? 'Nothing to protect yet — build a Habitat Dome, a Beacon or the Landing Pad near it.' : 'Nothing to calculate yet — build machines near it first.');
  const tid = this.nextTaskId++;
  p.task = { tid, task, mode: 'tune', node: String(m.id), tries: 0, hint: false, diff: 2 }; p.taskOffer = null;
  const view: any = toView(task, tid);
  if (process.env.LEO_TEST_REVEAL_ANSWERS === '1') view.answer = task.answer;
  this.send(p, { t: 'task', task: view, mode: 'tune', node: String(m.id), diff: 2 });
}
/** ⬆️ Buy the next Mk upgrade of a topic: Molly Stars + mastery → your buildings of that kind get better for good. */
function onMk(this: World, p: Player, topic: TopicId) {
  const d = MK_BY_TOPIC[topic]; if (!d) return;
  const L = p.profile.learn, cur = L.mk?.[topic] ?? 1;
  const why = mkBlocker(topic, cur, L.stars, L.nodes, mastery(L.know[topic]));
  if (why) return this.err(p, why);
  L.stars -= d.stars[cur - 1];
  this.metric(p, 'mk_stars', d.stars[cur - 1], `${topic} ${cur + 1}`);
  (L.mk ??= {})[topic] = cur + 1;
  const me = p.profile.name.toLowerCase(), changed = this.save.data.modules.filter(m => m.owner === me && d.types.includes(m.type));
  for (const m of changed) { const old = maxHpOf(m); m.mk = cur + 1; if (m.hp !== undefined) m.hp = Math.round((m.hp / old) * maxHpOf(m)); }
  if (changed.length) { this.save.markDirty(); this.recompute(); this.broadcast({ t: 'mods', add: changed.map(m => this.modSnap(m)) }); }
  this.store.markDirty(p.profile.name);
  this.sys(`⬆️ ${p.profile.name} researched ${TOPIC_BY_ID[topic].icon} Mk ${cur + 1 === 2 ? 'II' : 'III'}: ${d.perks[cur - 1]}!`);
  log.event(`[mk] ${ltag(p.profile.name)} ${topic} -> ${cur + 1}`);
  this.sendYou(p);
}

/** 🔧 Tune a gadget at the Levi Shop: a task from its real numbers. Right → it works better for 30 minutes. */
function onGearTune(this: World, p: Player, id: GearTunable) {
  if (p.life !== LifeState.Alive || p.studying || !GEAR_TUNABLE.includes(id)) return;
  if (!p.profile.arts[id]) return this.err(p, 'You don\'t have it yet.');
  if (!this.nearShop(p)) return this.err(p, 'Gear is tuned at the Levi Shop.');
  if ((p.profile.gearTuned?.[id] ?? 0) > Date.now()) return this.err(p, 'Already tuned.');
  const L = p.profile.learn;
  if (L.level < 0) return this.err(p, 'Visit the Molly Institute on the plaza first and choose your level.');
  const me = p.profile.name.toLowerCase(), mine = this.save.data.modules.filter(m => m.owner === me && onNova(m.x) === onNova(p.x)); // a base on the other planet is no walk
  const distHome = mine.length ? Math.min(...mine.map(m => Math.hypot(m.x - p.x, m.z - p.z))) : null;
  const task = gearTuneTask(id, L.level as Level, { walk: PLAYER.walkSpeed, ...p.st }, distHome, Math.random);
  const tid = this.nextTaskId++;
  p.task = { tid, task, mode: 'gear', node: id, tries: 0, hint: false, diff: 2 }; p.taskOffer = null;
  const view: any = toView(task, tid);
  if (process.env.LEO_TEST_REVEAL_ANSWERS === '1') view.answer = task.answer;
  this.send(p, { t: 'task', task: view, mode: 'gear', node: id, diff: 2 });
}

function applyTune(this: World, p: Player, id: number) {
  const m = this.save.data.modules.find(x => x.id === id);
  if (!m || isBroken(m)) return;
  m.tunedUntil = Date.now() + TUNE_MINUTES * 60_000; this.save.markDirty();
  this.recompute();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  this.tellTeam(this.teamOf(p.profile.name), `🔧 ${p.profile.name} tuned a ${MODULE_BY_ID[m.type].name} with Lab knowledge: ${TUNABLE[m.type]!.what} for ${TUNE_MINUTES} minutes!`);
  this.event(p, 'tune');
  this.metric(p, 'tune_ok', 1, m.type);
}

/** An answer in words (for the Library): the chosen option, the wrong line, the order of steps, or the number with its unit. */
function answerText(task: Task, a: unknown): string {
  const t = task as any;
  if (task.kind === 'choice' && typeof a === 'number') return t.choices[a] ?? String(a);
  if (task.kind === 'mistake' && typeof a === 'number') return `line ${a + 1}`;
  if (task.kind === 'order' && Array.isArray(a)) return a.map((i: number) => t.items[i]).join(' → ');
  if (task.kind === 'design' && Array.isArray(a)) return a.map((v: number, i: number) => `${t.sliders[i]?.label ?? ''} ${v}`).join(', ');
  if (Array.isArray(a)) return task.kind === 'tiles' ? a.map((v: number, i: number) => `${t.labels[i]}: ${v}`).join(', ') : a.join(', ');
  return `${a}${t.unit ? ' ' + t.unit : ''}`;
}

/** Everything the player solved (for the Library). Readable anywhere. */
function onLibrary(this: World, p: Player) {
  const rows = this.database?.attempts(p.profile.name.toLowerCase(), 80) ?? [];
  const attempts: AttemptView[] = rows.map(r => {
    const task = JSON.parse(r.task) as Task;
    const fmt = (a: unknown) => answerText(task, a);
    return { ts: r.ts, topic: r.topic, level: r.level, mode: r.mode, ok: !!r.ok, prompt: task.prompt, steps: task.steps, answer: fmt(task.answer), resp: fmt(JSON.parse(r.resp)), stars: r.stars };
  });
  this.send(p, { t: 'library', attempts });
}

declare module '../room' {
  interface World {
    learnView: typeof learnView;
    atLab: typeof atLab;
    studyAway: typeof studyAway;
    onStudy: typeof onStudy;
    onLearnLevel: typeof onLearnLevel;
    onResearch: typeof onResearch;
    onTaskRequest: typeof onTaskRequest;
    onAnswer: typeof onAnswer;
    onHint: typeof onHint;
    onLibrary: typeof onLibrary;
    onPick: typeof onPick;
    onTune: typeof onTune;
    onMk: typeof onMk;
    onGearTune: typeof onGearTune;
    applyTune: typeof applyTune;
  }
}

export const learningMethods = { learnView, atLab, studyAway, onStudy, onLearnLevel, onResearch, onTaskRequest, onAnswer, onHint, onLibrary, onPick, onTune, applyTune, onMk, onGearTune };
