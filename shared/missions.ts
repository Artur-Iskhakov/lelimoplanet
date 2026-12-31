// Missions sent by Home Planet HQ. The story chain runs in order; after it, HQ sends repeatable missions.
// Events are counted on the server. To add a mission, add a line here — no other code needed.

export type MissionEvent =
  | 'coin' | 'crystal' | 'chest' | 'diamond' | 'meteor'
  | 'kill_gloop' | 'kill_zip' | 'kill_rocko' | 'kill_shadow' | 'kill_any' | 'kill_siege' | 'siege'
  | 'buy' | 'upgrade' | 'deposit' | 'survive_night' | 'summit' | 'biome_new'
  | 'revive' | 'trade' | 'highfive' | 'freeze' | 'teleport' | 'befriend' | 'kill_raider' | 'gift'
  | 'build_solar' | 'build_oxygen' | 'build_any' | 'stage_done' | 'super'
  | 'volcano_rim' | 'ice_crystal' | 'magma_crystal' | 'kill_ember' | 'kill_yeti' | 'boss'
  | 'research' | 'solve' | 'study' | 'review' | 'tune'
  /** state missions: the value is measured (not counted up); so is 'biome_new' (areas seen, ever) */
  | 'panel_load' | 'night_machines' | 'night_watts' | 'perfect_greenhouse'
  | 'shield';

/** Measured events: the value is the state of the world right now (machines, watts), not a count of things done. */
export const STATE_EVENTS: ReadonlySet<MissionEvent> = new Set(['biome_new', 'panel_load', 'night_machines', 'night_watts', 'perfect_greenhouse']);

/** Bump when story missions are inserted, so old saves can be moved to the right mission. */
export const STORY_VERSION = 5;

/** One part of a mission: something to do (count an event) or a state of the world to reach (measured). */
export interface PartDef { goal: string; event: MissionEvent; count: number; /** progress is a measured value (e.g. machines running), not a counter */ state?: boolean; /** unit shown after the numbers (e.g. 'W') */ unit?: string }

/** A mission. Classic missions are one part (event × count). Mission engine v2 adds:
 *  - `steps`: parts done IN ORDER (build a panel, THEN keep machines running at night);
 *  - `ways`: ANY ONE of the parts finishes it (several valid solutions — pick what suits you).
 *  With steps or ways, the mission's own event/count are the first part (for old code that reads one event). */
export interface MissionDef extends PartDef { id: string; title: string; radio: string; reward: number; diamond?: boolean; steps?: PartDef[]; ways?: PartDef[] }

/** Saved progress: mission number, progress of the current part, step number (steps), progress of each way (ways). */
export interface MissionProgress { i: number; p: number; s?: number; w?: number[]; /** bonus missions: the one the player chose in the journal (a REPEATABLE index) */ pick?: number; /** 🌿 coins picked up on the peaceful way through a fight mission */ q?: number }

export const STORY: MissionDef[] = [
  { id: 'm1',  title: 'Welcome, Scout!',     radio: 'Scout, this is Home Planet HQ. You landed safely! First, test the local money.', goal: 'Collect 10 Levi Coins', event: 'coin', count: 10, reward: 10 },
  { id: 'm2',  title: 'First Fight',         radio: 'Careful! Our scanners see slimy creatures. Show them who\'s boss.', goal: 'Zap away 1 bot (Click or F)', event: 'kill_any', count: 1, reward: 15 },
  { id: 'm3',  title: 'Shopping Day',        radio: 'The Levi Shop in the plaza sells useful artifacts. Go get one!', goal: 'Buy any artifact at the Levi Shop', event: 'buy', count: 1, reward: 10 },
  { id: 'm4',  title: 'Safe Keeping',        radio: 'If you get knocked out you lose the coins you carry. Put some in the Vault!', goal: 'Put 20 coins in the Vault (Levi Shop → Vault)', event: 'deposit', count: 20, reward: 10 },
  { id: 'm5',  title: 'Treasure Hunter',     radio: 'We detect old treasure chests around the island. Go find them!', goal: 'Open 2 treasure chests', event: 'chest', count: 2, reward: 25 },
  { id: 'm6',  title: 'Crystal Science',     radio: 'Star Crystals power everything. Our scientists need samples.', goal: 'Collect 3 Star Crystals', event: 'crystal', count: 3, reward: 30 },
  { id: 'm7',  title: 'Thief Catcher',       radio: 'Little drones are stealing our coins! Zap them and take the coins back.', goal: 'Zap away 2 Zipbots', event: 'kill_zip', count: 2, reward: 30 },
  { id: 'm8',  title: 'Night Watch',         radio: 'Night is coming. Shadow creatures come out in the dark. Stay alive until morning!', goal: 'Survive a whole night without getting knocked out', event: 'survive_night', count: 1, reward: 40 },
  { id: 'm9',  title: 'Meteor Chaser',       radio: 'Meteors fall here often! Run to one and grab the crystal inside.', goal: 'Grab a crystal from a fallen meteorite', event: 'meteor', count: 1, reward: 50 },
  { id: 'm10', title: 'Mountain Explorer',   radio: 'We need a view of the whole planet. Climb high!', goal: 'Reach a snowy mountain top', event: 'summit', count: 1, reward: 30 },
  { id: 'm11', title: 'Scout Report',        radio: 'Map the planet for the colonists. Visit every area.', goal: 'Visit Mint Meadows, Violet Woods and Sunny Dunes', event: 'biome_new', count: 3, reward: 50, state: true },
  { id: 'm12', title: 'Golem Breaker',       radio: 'Rock golems guard the Crystal Groves. Bring friends!', goal: 'Zap away a Rocko', event: 'kill_rocko', count: 1, reward: 60 },
  { id: 'm15', title: 'First Contact',       radio: 'We are not alone! Other crews landed here too. Visit a crew camp and give them a gift (E next to an astronaut).', goal: 'Give a gift to another crew', event: 'gift', count: 1, reward: 20 },
  { id: 'm14', title: 'Team Spirit',         radio: 'Colonists work together. Walk up to a scout or a friendly crew astronaut and give a high-five!', goal: 'High-five a scout or a crew astronaut (V next to them)', event: 'highfive', count: 1, reward: 20 },
  { id: 'm16', title: 'Diplomat',            radio: 'Friends are stronger than enemies. Make one crew really like us.', goal: 'Reach 50 friendship with any crew', event: 'befriend', count: 1, reward: 50 },
  { id: 'm16a', title: 'Lab Partner',       radio: 'This is Professor Dr. Molly, Chief Science Officer. To build a colony you must understand how things work. Come to the Molly Institute on the plaza and press E!', goal: 'Open the Molly Institute on the plaza (E)', event: 'study', count: 1, reward: 15 },
  { id: 'm16b', title: 'First Research',    radio: 'Every building starts with an idea. Research one topic in the Molly Institute: pick a lab, study the lesson and solve 3 tasks. You earn ⭐ Molly Stars for every right answer!', goal: 'Finish your first research in the Molly Institute', event: 'research', count: 1, reward: 30 },
  { id: 'm17', title: 'Power Up',            radio: 'Time to build our colony! Press C to open Build Mode and place a Solar Panel outside the plaza.', goal: 'Build a Solar Panel (C)', event: 'build_solar', count: 1, reward: 20 },
  { id: 'm18', title: 'First Breath',        radio: 'Colonists need air. Research "Making Oxygen" in the Chemistry Lab of the Molly Institute, then build an Oxygen Generator close to your Solar Panel so it gets power.', goal: 'Build an Oxygen Generator near a Solar Panel', event: 'build_oxygen', count: 1, reward: 30 },
  { id: 'm18a', title: 'Smart Grid',       radio: 'Dr. Molly here! One Solar Panel gives 900 W. An Oxygen Generator needs 200 W, a Greenhouse 250 W, a Pump 300 W. How many machines can ONE panel run? Work it out, then prove it. Tip: build mode (C) has a ⚡ power planner.', goal: 'Run 4 machines from ONE Solar Panel (no other panel nearby)', event: 'panel_load', count: 4, reward: 40, state: true },
  { id: 'm18b', title: 'Night Shift',      radio: 'At night solar panels sleep and machines stop. A Battery near a Solar Panel charges by day and gives 600 W at night. Plan the watts and keep your base alive in the dark!', goal: 'Keep 2 of your machines running at night (Battery near a panel)', event: 'night_machines', count: 2, reward: 50, state: true },
  { id: 'm19', title: 'Super Scout',         radio: 'Every hit charges your SUPER. When the bar is full, press 1 for a shockwave!', goal: 'Use your Super (key 1)', event: 'super', count: 1, reward: 25 },
  { id: 'm13', title: 'Upgrade!',            radio: 'Artifacts can get stronger! First research how one works in the Molly Institute. Then upgrade it at the Levi Shop.', goal: 'Upgrade any artifact to level 2 (research it, then Levi Shop)', event: 'upgrade', count: 1, reward: 40 },
  { id: 'm20', title: 'Stage Complete',      radio: 'Fill a whole stage of Planet Readiness together with your friends.', goal: 'Complete a Planet Readiness stage', event: 'stage_done', count: 1, reward: 60 },
  { id: 'm21', title: 'Into the Fire',       radio: 'Our scanners found a VOLCANO across the land bridge to the north-east! Climb to the crater rim — carefully: Ember packs hunt together there. Bring a friend!', goal: 'Reach the volcano crater rim', event: 'volcano_rim', count: 1, reward: 60 },
  { id: 'm22', title: 'Magma Miner',         radio: 'Magma crystals near the volcano are full of energy. The packs guard them — zap one and they ALL come. Bring some home!', goal: 'Collect 2 magma crystals at the volcano', event: 'magma_crystal', count: 2, reward: 70 },
  { id: 'm23', title: 'Frozen Frontier',     radio: 'There is ice in the south-west — the Ice Caves! Find an ice crystal. Watch out for the slippery lakes — and the Yeti packs!', goal: 'Collect an ice crystal in the Ice Caves', event: 'ice_crystal', count: 1, reward: 60 },
  { id: 'm24', title: 'Ready for the Colony', radio: 'Great work, Scout! One last test before we start building the colony.', goal: 'Collect 200 more Levi Coins', event: 'coin', count: 200, reward: 0, diamond: true },
  { id: 'm25', title: 'Meteor Overlord',     radio: 'ALERT! A giant meteor carries the METEOR OVERLORD. When it lands, team up and defeat it!', goal: 'Defeat the Meteor Overlord (it comes with a giant meteor)', event: 'boss', count: 1, reward: 100 },
];
/** The first building comes early: 'Power Up' is mission 5 and 'Treasure Hunter' takes its old place (17). The list keeps its
 *  length, so saves stay valid either way. false = the old order. */
export const EARLY_BUILD = true;
if (EARLY_BUILD) {
  const a = STORY.findIndex(m => m.id === 'm5'), b = STORY.findIndex(m => m.id === 'm17');
  [STORY[a], STORY[b]] = [STORY[b], STORY[a]];
}
/** 🐣 A new scout: everything before the "Night Watch" mission (m8). Monsters go easy on them (server/world/bots.ts). */
const FIRST_NIGHT = STORY.findIndex(m => m.id === 'm8');
export const isNewScout = (m: { i: number }) => m.i < FIRST_NIGHT;

const REPEATABLE: Omit<MissionDef, 'id'>[] = [
  { title: 'Coin Rush',       radio: 'HQ needs more coins!',                 goal: 'Collect {n} Levi Coins', event: 'coin', count: 40, reward: 25 },
  { title: 'Slime Patrol',    radio: 'Too many Gloops near the base.',       goal: 'Zap away {n} Gloops', event: 'kill_gloop', count: 4, reward: 25 },
  { title: 'Night Hunter',    radio: 'Shadow creatures are everywhere!',     goal: 'Zap away {n} Shadow Gloops', event: 'kill_shadow', count: 3, reward: 35 },
  { title: 'Crystal Run',     radio: 'The lab wants more crystals.',         goal: 'Collect {n} Star Crystals', event: 'crystal', count: 3, reward: 30 },
  { title: 'Chest Finder',    radio: 'More treasure detected!',              goal: 'Open {n} treasure chests', event: 'chest', count: 2, reward: 30 },
  { title: 'Saver',           radio: 'Smart scouts keep coins safe.',        goal: 'Put {n} coins in the Vault', event: 'deposit', count: 50, reward: 15 },
  { title: 'Meteor Hunter',   radio: 'Another meteor shower is coming.',     goal: 'Grab {n} meteor {crystal|crystals}', event: 'meteor', count: 1, reward: 50 },
  { title: 'Raider Trouble',  radio: 'Void Raiders are stealing from scouts.', goal: 'Knock out {n} Void Raiders', event: 'kill_raider', count: 2, reward: 45 },
  { title: 'Daily Review', radio: 'Dr. Molly: scientists keep their skills sharp — do today\'s review in the Molly Institute (double stars!).', goal: 'Finish the daily review in the Molly Institute ({n} {time|times})', event: 'review', count: 1, reward: 30 },
  { title: 'Science Practice', radio: 'Dr. Molly: practice makes a scientist!', goal: 'Solve {n} tasks in the Molly Institute', event: 'solve', count: 5, reward: 30 },
  { title: 'Builder',         radio: 'The colony needs more buildings.', goal: 'Build {n} modules', event: 'build_any', count: 3, reward: 30 },
  { title: 'Shield Maker',    radio: 'HQ: when a meteor storm comes, give coins to the Meteor Shield fund (U). Together everyone wins more.', goal: 'Help fund a Meteor Shield that holds ({n} {time|times})', event: 'shield', count: 1, reward: 30 },
  { title: 'Fire Fighter',    radio: 'Embers are burning near the volcano.', goal: 'Zap away {n} Embers', event: 'kill_ember', count: 3, reward: 35 },
  { title: 'Yeti Hunter',     radio: 'A Yeti is scaring scouts in the Ice Caves.', goal: 'Zap away {n} {Yeti|Yetis}', event: 'kill_yeti', count: 1, reward: 50 },
  { title: 'Siege Breaker',   radio: 'HQ: monsters attack bases from time to time. Defend a base until the siege is over!', goal: 'Help a base survive {n} Monster {Siege|Sieges}', event: 'siege', count: 1, reward: 40 },
  { title: 'Monster Smasher', radio: 'Siege monsters are chewing on our buildings!', goal: 'Zap away {n} siege monsters', event: 'kill_siege', count: 6, reward: 35 },
  { title: 'Golem Smasher',   radio: 'The golems are angry again.',          goal: 'Zap away {n} {Rocko|Rockos}', event: 'kill_rocko', count: 1, reward: 60 },
  { title: 'Field Engineer',  radio: 'Dr. Molly: knowledge is for USING! Press E next to your team\'s machines and tune them with the real numbers of your base.', goal: 'Tune {n} buildings (E next to a machine)', event: 'tune', count: 2, reward: 35 },
  // ---- mission engine v2: steps (in order), ways (any one), states of the world ----
  { title: 'Supply Drop', radio: 'HQ: the lab needs energy samples. Bring them any way you like!', goal: 'Bring energy samples — pick ONE way', event: 'crystal', count: 4, reward: 35,
    ways: [{ goal: 'Collect {n} Star Crystals', event: 'crystal', count: 4 }, { goal: 'Open {n} treasure chests', event: 'chest', count: 2 }, { goal: 'Grab {n} meteor {crystal|crystals}', event: 'meteor', count: 1 }] },
  { title: 'Helping Hand', radio: 'HQ: colonists help each other. Do one kind thing — alone or with friends.', goal: 'Help someone — pick ONE way', event: 'gift', count: 1, reward: 30,
    ways: [{ goal: 'Give a gift to a crew (E next to an astronaut)', event: 'gift', count: 1 }, { goal: 'Revive a knocked-out scout', event: 'revive', count: 1 }, { goal: 'High-five {n} scouts or crew astronauts (V)', event: 'highfive', count: 2 }] },
  { title: 'Field Scientist', radio: 'Dr. Molly: first sharpen your brain, then use it on a real machine!', goal: 'Practise, then tune a machine', event: 'solve', count: 3, reward: 40,
    steps: [{ goal: 'Solve {n} tasks in the Molly Institute', event: 'solve', count: 3 }, { goal: 'Tune {n} of your team\'s buildings (E next to it)', event: 'tune', count: 1 }] },
  { title: 'Power Station', radio: 'HQ: a base needs power day AND night. Build it step by step — the ⚡ planner (C) shows the watts.', goal: 'Build a panel, then keep 2 machines running at night', event: 'build_solar', count: 1, reward: 50,
    steps: [{ goal: 'Build a Solar Panel', event: 'build_solar', count: 1 }, { goal: 'Keep 2 of your machines running at night (a Battery near a panel)', event: 'night_machines', count: 2, state: true }] },
  { title: 'Lights On All Night', radio: 'Dr. Molly: one Battery gives 600 W at night. Your machines must use 1200 W in the dark. How many Batteries is that? Work it out, then build it!', goal: 'Your machines use 1200 W at night', event: 'night_watts', count: 1200, reward: 55, state: true, unit: 'W' },
  { title: 'Perfect Greenhouse', radio: 'Dr. Molly: a plant grows only as fast as its SMALLEST need. Give one Greenhouse power, water (a Pump) AND CO₂ (a Habitat Dome) — all three!', goal: 'One Greenhouse with full light, water and CO₂', event: 'perfect_greenhouse', count: 1, reward: 45, state: true },
];

/** The bonus mission HQ sends at number `i` (after the story), unless the player picked another one. */
const bonusIndex = (i: number) => ((i - STORY.length) * 5 + 3) % REPEATABLE.length;

/** Mission number `i` (0-based). Story first, then endless repeatables that grow a bit harder.
 *  `pick` = a bonus mission the player chose in the journal instead (same size and reward rules). */
export function missionAt(i: number, pick?: number): MissionDef {
  if (i < STORY.length) return STORY[i];
  const k = i - STORY.length;
  const base = REPEATABLE[pick !== undefined && pick >= 0 && pick < REPEATABLE.length ? pick : bonusIndex(i)];
  const mul = 1 + Math.floor(k / REPEATABLE.length) * 0.5;
  const scale = <T extends PartDef>(d: T): T => { // counters with {n} grow; fixed goals and measured states (watts, machines) stay
    const n = d.state || !d.goal.includes('{n}') ? d.count : Math.max(1, Math.round(d.count * mul));
    return { ...d, count: n, goal: d.goal.replace('{n}', String(n)).replace(/\{(\w+)\|(\w+)\}/, (_, one, many) => (n === 1 ? one : many)) }; // {time|times}: one or many
  };
  return { ...scale(base), id: 'r' + k, reward: Math.round(base.reward * mul), steps: base.steps?.map(scale), ways: base.ways?.map(scale) };
}
/** The mission a player is on now (their saved progress, with their journal pick). */
export const currentMission = (prog: MissionProgress) => missionAt(prog.i, prog.pick);

/** 📡 Journal: the bonus missions a player may choose from at number `i` — HQ's own, and two different kinds
 *  (8 and 16 places further in the list, so a fight, a science job and a building job are usually all there). */
export function bonusChoices(i: number): number[] {
  if (i < STORY.length) return [];
  const b = bonusIndex(i);
  return [b, (b + 8) % REPEATABLE.length, (b + 16) % REPEATABLE.length];
}

// ---------- mission engine v2 (pure: the server applies it, tests check it) ----------

/** Does an event count for a part? ('kill_any' takes every kind of zap) */
export const counts = (want: MissionEvent, ev: MissionEvent) => want === ev || (want === 'kill_any' && ev.startsWith('kill_'));

/** The parts that count right now: the current step, every way, or the mission itself. */
export function activeParts(m: MissionDef, prog: MissionProgress): PartDef[] {
  if (m.steps) return [m.steps[Math.min(prog.s ?? 0, m.steps.length - 1)]];
  if (m.ways) return m.ways;
  return [m];
}
/** Is the mission waiting for this event right now? (cheap checks like 'summit' run only then) */
export const wants = (m: MissionDef, prog: MissionProgress, ev: MissionEvent) => activeParts(m, prog).some(p => counts(p.event, ev));

const bump = (part: PartDef, cur: number, n: number) => part.state || STATE_EVENTS.has(part.event) ? Math.max(cur, Math.min(part.count, n)) : Math.min(part.count, cur + n);

/** Apply one event (a count, or a measured value for state parts). Returns what happened; `prog` is changed in place.
 *  step = a step was finished (not the last one); done = the whole mission is finished. */
export function advance(m: MissionDef, prog: MissionProgress, ev: MissionEvent, n = 1): { changed: boolean; step?: number; done: boolean } {
  if (m.steps) {
    const s = Math.min(prog.s ?? 0, m.steps.length - 1), part = m.steps[s];
    if (!counts(part.event, ev)) return { changed: false, done: false };
    const before = prog.p;
    prog.p = bump(part, prog.p, n);
    if (prog.p < part.count) return { changed: prog.p !== before, done: false };
    if (s + 1 >= m.steps.length) return { changed: true, done: true };
    prog.s = s + 1; prog.p = 0;
    return { changed: true, step: s, done: false };
  }
  if (m.ways) {
    const w = (prog.w = m.ways.map((_, k) => prog.w?.[k] ?? 0));
    let changed = false, done = false;
    m.ways.forEach((part, k) => {
      if (!counts(part.event, ev)) return;
      const v = bump(part, w[k], n);
      if (v !== w[k]) { w[k] = v; changed = true; }
      if (v >= part.count) done = true;
    });
    prog.p = Math.max(0, ...m.ways.map((part, k) => Math.floor((w[k] / part.count) * m.count))); // the HUD bar: the way that is furthest along
    return { changed, done };
  }
  if (!counts(m.event, ev)) return { changed: false, done: false };
  const before = prog.p;
  prog.p = bump(m, prog.p, n);
  return { changed: prog.p !== before, done: prog.p >= m.count };
}

/** Missions a 🌿 peaceful player cannot do as written: they need a zap, a freeze or a Super. */
export const needsZap = (ev: MissionEvent) => ev.startsWith('kill_') || ev === 'boss' || ev === 'super' || ev === 'freeze';
/** 🌿 The peaceful way: every part that counts now needs zapping, so a peaceful player collects coins instead
 *  (as many as the reward, 15 to 40). null = the mission can be done as it is. */
export function peaceWay(m: MissionDef, prog: MissionProgress): { goal: string; count: number } | null {
  if (!activeParts(m, prog).every(q => needsZap(q.event))) return null;
  const count = Math.max(15, Math.min(40, m.reward));
  return { goal: `Peaceful way: collect ${count} Levi Coins`, count };
}

/** What the HUD and the journal show about each part of the current mission. */
export interface PartView { goal: string; prog: number; count: number; unit?: string; /** steps: finished / current / later */ at?: 'done' | 'now' | 'later' }
export function partsView(m: MissionDef, prog: MissionProgress): { kind: 'one' | 'steps' | 'ways'; parts: PartView[] } {
  if (m.steps) {
    const s = prog.s ?? 0;
    return { kind: 'steps', parts: m.steps.map((d, k) => ({ goal: d.goal, count: d.count, unit: d.unit, prog: k < s ? d.count : k === s ? prog.p : 0, at: k < s ? 'done' : k === s ? 'now' : 'later' })) };
  }
  if (m.ways) return { kind: 'ways', parts: m.ways.map((d, k) => ({ goal: d.goal, count: d.count, unit: d.unit, prog: prog.w?.[k] ?? 0 })) };
  return { kind: 'one', parts: [{ goal: m.goal, count: m.count, unit: m.unit, prog: prog.p }] };
}

/** The current mission as the client sees it (HUD, journal, 🎯 marker). */
export function missionView(prog: MissionProgress, biomes: number[], peace = false): import('./protocol').MissionView {
  const m = currentMission(prog), { kind, parts } = partsView(m, prog), calm = peace ? peaceWay(m, prog) : null;
  // the part to show on the HUD: the current step; for ways the one that is furthest along (the first if none started)
  const k = kind === 'steps' ? Math.min(prog.s ?? 0, parts.length - 1) : kind === 'ways' ? parts.reduce((b, q, j) => (q.prog / q.count > parts[b].prog / parts[b].count ? j : b), 0) : 0;
  const now = parts[k], ev = (m.steps?.[k] ?? m.ways?.[k] ?? m).event;
  if (calm) return { ...missionView(prog, biomes), goal: calm.goal, prog: prog.q ?? 0, count: calm.count, unit: undefined, ev: 'coin', kind: undefined, parts: undefined };
  return { n: prog.i + 1, story: STORY.length, title: m.title, goal: kind === 'ways' ? m.goal : now.goal, prog: now.prog, count: now.count, unit: now.unit, reward: m.reward, diamond: m.diamond,
    ev, seen: ev === 'biome_new' ? biomes : undefined, kind: kind === 'one' ? undefined : kind, parts: kind === 'one' ? undefined : parts,
    choices: bonusChoices(prog.i).map(k => { const c = missionAt(prog.i, k); return { title: c.title, goal: c.goal, reward: c.reward, now: c.title === m.title }; }) };
}

export interface TeamQuestDef { title: string; goal: string; event: MissionEvent; count: number; reward: number; }
export const TEAM_QUESTS: TeamQuestDef[] = [
  { title: 'Team: Bot Busters',   goal: 'Zap away 12 bots together',       event: 'kill_any', count: 12, reward: 20 },
  { title: 'Team: Coin Party',    goal: 'Collect 120 Levi Coins together', event: 'coin',     count: 120, reward: 20 },
  { title: 'Team: Treasure Team', goal: 'Open 4 chests together',          event: 'chest',    count: 4,  reward: 25 },
  { title: 'Team: Crystal Crew',  goal: 'Collect 6 crystals together',     event: 'crystal',  count: 6,  reward: 25 },
];
