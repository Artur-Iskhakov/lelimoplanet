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
  /** state missions: the value is measured (not counted up) */
  | 'panel_load' | 'night_machines'
  | 'shield';

/** Bump when story missions are inserted, so old saves can be moved to the right mission. */
export const STORY_VERSION = 3;

export interface MissionDef { id: string; title: string; radio: string; goal: string; event: MissionEvent; count: number; reward: number; diamond?: boolean; /** progress is a measured value (e.g. machines running), not a counter */ state?: boolean }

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
  { id: 'm11', title: 'Scout Report',        radio: 'Map the planet for the colonists. Visit every area.', goal: 'Visit Mint Meadows, Violet Woods and Sunny Dunes', event: 'biome_new', count: 3, reward: 50 },
  { id: 'm12', title: 'Golem Breaker',       radio: 'Rock golems guard the Crystal Groves. Bring friends!', goal: 'Zap away a Rocko', event: 'kill_rocko', count: 1, reward: 60 },
  { id: 'm13', title: 'Upgrade!',            radio: 'Artifacts can get stronger. Upgrade one at the Levi Shop.', goal: 'Upgrade any artifact to level 2', event: 'upgrade', count: 1, reward: 40 },
  { id: 'm14', title: 'Team Spirit',         radio: 'Colonists work together. Say hi to another scout!', goal: 'High-five another player (V next to them)', event: 'highfive', count: 1, reward: 20 },
  { id: 'm15', title: 'First Contact',       radio: 'We are not alone! Other crews landed here too. Visit a crew camp and give them a gift (E next to an astronaut).', goal: 'Give a gift to another crew', event: 'gift', count: 1, reward: 20 },
  { id: 'm16', title: 'Diplomat',            radio: 'Friends are stronger than enemies. Make one crew really like us.', goal: 'Reach 50 friendship with any crew', event: 'befriend', count: 1, reward: 50 },
  { id: 'm16a', title: 'Lab Partner',       radio: 'This is Professor Dr. Molly, Chief Science Officer. To build a colony you must understand how things work. Come to the Molly Institute on the plaza and press E!', goal: 'Open the Molly Institute on the plaza (E) and choose your level', event: 'study', count: 1, reward: 15 },
  { id: 'm16b', title: 'First Research',    radio: 'Every building starts with an idea. Research one topic in the Molly Institute: pick a lab, study the lesson and solve 3 tasks. You earn ⭐ Molly Stars for every right answer!', goal: 'Finish your first research in the Molly Institute', event: 'research', count: 1, reward: 30 },
  { id: 'm17', title: 'Power Up',            radio: 'Time to build our colony! Press C to open Build Mode and place a Solar Panel outside the plaza.', goal: 'Build a Solar Panel (C)', event: 'build_solar', count: 1, reward: 20 },
  { id: 'm18', title: 'First Breath',        radio: 'Colonists need air. Research "Making Oxygen" in the Chemistry Lab of the Molly Institute, then build an Oxygen Generator close to your Solar Panel so it gets power.', goal: 'Build an Oxygen Generator near a Solar Panel', event: 'build_oxygen', count: 1, reward: 30 },
  { id: 'm18a', title: 'Smart Grid',       radio: 'Dr. Molly here! One Solar Panel gives 900 W. An Oxygen Generator needs 200 W, a Greenhouse 250 W, a Pump 300 W. How many machines can ONE panel run? Work it out, then prove it. Tip: build mode (C) has a ⚡ power planner.', goal: 'Run 4 machines from ONE Solar Panel (no other panel nearby)', event: 'panel_load', count: 4, reward: 40, state: true },
  { id: 'm18b', title: 'Night Shift',      radio: 'At night solar panels sleep and machines stop. A Battery near a Solar Panel charges by day and gives 600 W at night. Plan the watts and keep your base alive in the dark!', goal: 'Keep 2 of your machines running at night (Battery near a panel)', event: 'night_machines', count: 2, reward: 50, state: true },
  { id: 'm19', title: 'Super Scout',         radio: 'Every hit charges your SUPER. When the bar is full, press 1 for a shockwave!', goal: 'Use your Super (key 1)', event: 'super', count: 1, reward: 25 },
  { id: 'm20', title: 'Stage Complete',      radio: 'Fill a whole stage of Planet Readiness together with your friends.', goal: 'Complete a Planet Readiness stage', event: 'stage_done', count: 1, reward: 60 },
  { id: 'm21', title: 'Into the Fire',       radio: 'Our scanners found a VOLCANO across the land bridge to the south-east! Climb to the crater rim — carefully: Ember packs hunt together there. Bring a friend!', goal: 'Reach the volcano crater rim', event: 'volcano_rim', count: 1, reward: 60 },
  { id: 'm22', title: 'Magma Miner',         radio: 'Magma crystals near the volcano are full of energy. The packs guard them — zap one and they ALL come. Bring some home!', goal: 'Collect 2 magma crystals at the volcano', event: 'magma_crystal', count: 2, reward: 70 },
  { id: 'm23', title: 'Frozen Frontier',     radio: 'There is ice in the north-west — the Ice Caves! Find an ice crystal. Watch out for the slippery lakes — and the Yeti packs!', goal: 'Collect an ice crystal in the Ice Caves', event: 'ice_crystal', count: 1, reward: 60 },
  { id: 'm24', title: 'Ready for the Colony', radio: 'Great work, Scout! One last test before we start building the colony.', goal: 'Collect 200 more Levi Coins', event: 'coin', count: 200, reward: 0, diamond: true },
  { id: 'm25', title: 'Meteor Overlord',     radio: 'ALERT! A giant meteor carries the METEOR OVERLORD. When it lands, team up and defeat it!', goal: 'Defeat the Meteor Overlord (it comes with a giant meteor)', event: 'boss', count: 1, reward: 100 },
];

const REPEATABLE: Omit<MissionDef, 'id'>[] = [
  { title: 'Coin Rush',       radio: 'HQ needs more coins!',                 goal: 'Collect {n} Levi Coins', event: 'coin', count: 40, reward: 25 },
  { title: 'Slime Patrol',    radio: 'Too many Gloops near the base.',       goal: 'Zap away {n} Gloops', event: 'kill_gloop', count: 4, reward: 25 },
  { title: 'Night Hunter',    radio: 'Shadow creatures are everywhere!',     goal: 'Zap away {n} Shadow Gloops', event: 'kill_shadow', count: 3, reward: 35 },
  { title: 'Crystal Run',     radio: 'The lab wants more crystals.',         goal: 'Collect {n} Star Crystals', event: 'crystal', count: 3, reward: 30 },
  { title: 'Chest Finder',    radio: 'More treasure detected!',              goal: 'Open {n} treasure chests', event: 'chest', count: 2, reward: 30 },
  { title: 'Saver',           radio: 'Smart scouts keep coins safe.',        goal: 'Put {n} coins in the Vault', event: 'deposit', count: 50, reward: 15 },
  { title: 'Meteor Hunter',   radio: 'Another meteor shower is coming.',     goal: 'Grab {n} meteor crystals', event: 'meteor', count: 1, reward: 50 },
  { title: 'Raider Trouble',  radio: 'Void Raiders are stealing from scouts.', goal: 'Knock out {n} Void Raiders', event: 'kill_raider', count: 2, reward: 45 },
  { title: 'Daily Review', radio: 'Dr. Molly: scientists keep their skills sharp — do today\'s review in the Molly Institute (double stars!).', goal: 'Finish the daily review in the Molly Institute ({n} time)', event: 'review', count: 1, reward: 30 },
  { title: 'Science Practice', radio: 'Dr. Molly: practice makes a scientist!', goal: 'Solve {n} tasks in the Molly Institute', event: 'solve', count: 5, reward: 30 },
  { title: 'Builder',         radio: 'The colony needs more buildings.', goal: 'Build {n} modules', event: 'build_any', count: 3, reward: 30 },
  { title: 'Shield Maker',    radio: 'HQ: when a meteor storm comes, give coins to the Meteor Shield fund (U). Together everyone wins more.', goal: 'Help fund a Meteor Shield that holds ({n} time)', event: 'shield', count: 1, reward: 30 },
  { title: 'Fire Fighter',    radio: 'Embers are burning near the volcano.', goal: 'Zap away {n} Embers', event: 'kill_ember', count: 3, reward: 35 },
  { title: 'Yeti Hunter',     radio: 'A Yeti is scaring scouts in the Ice Caves.', goal: 'Zap away {n} Yeti', event: 'kill_yeti', count: 1, reward: 50 },
  { title: 'Siege Breaker',   radio: 'HQ: monsters attack bases from time to time. Defend a base until the siege is over!', goal: 'Help a base survive {n} Monster Siege', event: 'siege', count: 1, reward: 40 },
  { title: 'Monster Smasher', radio: 'Siege monsters are chewing on our buildings!', goal: 'Zap away {n} siege monsters', event: 'kill_siege', count: 6, reward: 35 },
  { title: 'Golem Smasher',   radio: 'The golems are angry again.',          goal: 'Zap away {n} Rocko', event: 'kill_rocko', count: 1, reward: 60 },
  { title: 'Field Engineer',  radio: 'Dr. Molly: knowledge is for USING! Press E next to your team\'s machines and tune them with the real numbers of your base.', goal: 'Tune {n} buildings (E next to a machine)', event: 'tune', count: 2, reward: 35 },
];

/** Mission number `i` (0-based). Story first, then endless repeatables that grow a bit harder. */
export function missionAt(i: number): MissionDef {
  if (i < STORY.length) return STORY[i];
  const k = i - STORY.length;
  const base = REPEATABLE[(k * 5 + 3) % REPEATABLE.length];
  const mul = 1 + Math.floor(k / REPEATABLE.length) * 0.5;
  const n = Math.max(1, Math.round(base.count * mul));
  return { ...base, id: 'r' + k, count: n, reward: Math.round(base.reward * mul), goal: base.goal.replace('{n}', String(n)) };
}

export interface TeamQuestDef { title: string; goal: string; event: MissionEvent; count: number; reward: number; }
export const TEAM_QUESTS: TeamQuestDef[] = [
  { title: 'Team: Bot Busters',   goal: 'Zap away 12 bots together',       event: 'kill_any', count: 12, reward: 20 },
  { title: 'Team: Coin Party',    goal: 'Collect 120 Levi Coins together', event: 'coin',     count: 120, reward: 20 },
  { title: 'Team: Treasure Team', goal: 'Open 4 chests together',          event: 'chest',    count: 4,  reward: 25 },
  { title: 'Team: Crystal Crew',  goal: 'Collect 6 crystals together',     event: 'crystal',  count: 6,  reward: 25 },
];
