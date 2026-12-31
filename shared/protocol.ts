import type { ArtifactId, Owned } from './artifacts';
import type { ClanView, Rel } from './clans';
import type { ModuleId } from './buildings';
import type { Answer, TaskView, TopicId } from './learning/types';

export enum Anim { Idle = 0, Walk = 1, Run = 2, Air = 3, Down = 4, Swim = 5, Hover = 6, Drive = 7, Ride = 8 }
export enum ItemKind { Coin = 0, Crystal = 1, Chest = 2, Diamond = 3, Bag = 4 }
/** Mite, Brute and Hive Queen come only in ☠️ Monster Sieges (tower defense). */
export enum BotKind { Gloop = 0, Zip = 1, Rocko = 2, Shadow = 3, Ember = 4, Yeti = 5, Overlord = 6, Mite = 7, Brute = 8, Queen = 9 }
export enum LifeState { Alive = 0, Downed = 1, KO = 2 }
export enum Weather { Clear = 0, Rain = 1, Storm = 2 }

/** Player flags bitfield (sent in snapshots). */
export const F = { Battle: 1, Invisible: 2, Hover: 4, Pet: 8, Frozen: 16, Emote: 32, Rover: 64 } as const;

export interface MissionView { n: number; story: number; title: string; goal: string; prog: number; count: number; reward: number; diamond?: boolean; /** mission event (for the 🎯 objective marker) */ ev?: string; /** biomes visited */ seen?: number[];
  /** mission engine v2: one part, steps in order, or any one of several ways (goal/prog/count above = the part to show now) */
  kind?: 'one' | 'steps' | 'ways'; parts?: import('./missions').PartView[]; unit?: string;
  /** 📡 journal: bonus missions you may switch to (after the story); `now` = the one you are on */
  choices?: { title: string; goal: string; reward: number; now: boolean }[]; }
export interface TeamView { title: string; goal: string; prog: number; count: number; reward: number; secsLeft: number; }

export interface YouState {
  coins: number; vault: number; arts: Owned; hearts: number; maxHearts: number;
  life: LifeState; lifeUntil: number; battle: boolean;
  cd: { freeze: number; cloak: number; teleport: number }; // seconds until ready
  cloakLeft: number;
  mission: MissionView; team: TeamView | null;
  /** 🪰 Fly School + pet fly (docs/specs/fly-pet.md) */
  pet?: import('./flypet').FlyPetView;
  friends: number[]; // friendship with each crew (-100..100)
  superCharge: number; // 0..100, Super is ready at 100
  ride: number;        // driver id if you sit in someone's rover
  rover: boolean;      // you are driving your rover
  learn: LearnView;
  studying: boolean;   // at a Lab terminal: shielded, can't move
  /** 🌿 Peaceful mode is on */
  peace?: boolean;
  /** 👜 my last lost coin bag that is still on the ground */
  bag?: { x: number; z: number; value: number } | null;
  /** 🏃 Gym: seconds of faster running left, and seconds left of the workout going on now */
  fitLeft: number; training: number;
  /** 🧸 Toy Moon: right answers and the hat you wear */
  junior?: { right: number; hat: number };
  /** 🔧 gadgets tuned right now: id → seconds left */
  gearTuned?: Record<string, number>;
  /** 🗓️ weekly streak */
  week?: { count: number; need: number; streak: number };
  /** 🐚 Tide Shore: what this player has found (only sent when NEW_LANDS is on) */
  shore?: import('./shore').ShoreView;
  /** 🌗 Glowside: what this player has found, and Dr. Molly's call there (only sent when GLOWSIDE is on) */
  glow?: import('./glowFinds').GlowFindsView;
}
export interface LearnView {
  level: number; stars: number; nodes: string[];
  know: Record<string, { solved: number; tries: number; m?: number; at?: string; h?: import('./learning/adapt').Outcome[]; lv?: number }>;
  /** A8: topics whose level moved away from the chosen one (topic → level the tasks are made at) */
  levels?: Record<string, number>;
  /** mastery 0–100 per topic, already faded by days without practice */
  mastery: Record<string, number>;
  /** daily review: tasks done today (3 = finished), and whether any topic can be reviewed */
  review: { done: number; need: number; available: boolean };
  research: { node: string; done: number; need: number } | null;
  /** researches set aside for another one (node → tasks done): paid already, they go on where they were */
  paused?: Record<string, number>;
  /** ⬆️ Mk II / Mk III upgrades (topic → level) */
  mk: Record<string, number>;
}
/** One answered task as shown in the Library. */
export interface AttemptView { ts: string; topic: string; level: number; mode: string; ok: boolean; prompt: string; steps: string[]; answer: string; resp: string; stars: number }
// [id, moduleIndex, x, z, rot, owner, powered 0/1, hit points 0–100 %, occupied by clan id (0 = free), coins stored (Command Beacon)]
/** [id, type index, x, z, rot, owner, powered, hp %, occupied by clan, beacon coins, wall/gate level, 🔧 tuned 0/1, ⬆️ Mk 1–3] */
export type ModSnap = [number, number, number, number, number, string, number, number, number, number, number?, number?, number?];
/** level = the rocket being built now (1 = Colony Ship); landed = at least one ship has landed already. */
export interface ReadyView { parts: number[]; total: number; stage: number; landed: boolean; level: number; /** 95%: the one thing the last 5% waits for (LACKS) */ miss?: 'pad' | 'turret' | 'school' | 'fuel'; /** my team's broken buildings */ broken?: number; /** ⏳ seconds of play left for this level (level 5) */ deadline?: number; /** ⛏️ my team's storage */ res?: { ore: number; ice: number; fuel: number }; /** 🪐 storage on Libi Planet (shipped home by Cargo Launchers) */ libiRes?: { ore: number; ice: number; fuel: number }; /** 🚩 colony stage on Libi Planet */ libi?: number }
// [id, name, color, x, y, z, yaw, anim, hearts, life, flags, goldLevel, visorColor, ridingWithDriverId, species, hat, pet]  pet = shared/flypet packPet (0 = none)
export type PlayerSnap = [number, string, number, number, number, number, number, number, number, number, number, number, number, number, number?, number?, number?];
// [id, kind, x, y, z, yaw, hp, maxHp, alive 0/1, carrying, state, variant] state: 0 normal, 1 windup (about to attack), 2 frozen; variant: shared/danger variantOf
export type BotSnap = [number, number, number, number, number, number, number, number, number, number, number, number?];
// [id, crew, name, x, y, z, yaw, anim, hp, maxHp, alive 0/1, carrying, followingPlayerId]
export type NpcSnap = [number, number, string, number, number, number, number, number, number, number, number, number, number];
// [id, kind, x, y, z, value]
export type ItemSnap = [number, number, number, number, number, number];

export type BoardRow = [string, number, number, boolean, number, number];
/** 🏁 rocket race: [team key, name, tag, colour, level, readiness %, pad id with a landed ship (0 = none)] */
/** [team key, name, tag, colour, rocket level, readiness %, landed pad id, Libi colony stage] */
export type RaceRow = [string, string, string, number, number, number, number, number?];

export type ClientMsg =
  | { t: 'join'; name: string; pin?: string; token?: string; pass: string; ver: number; suit?: number; visor?: number; species?: number; /** 🧸 little astronaut mode (5–7): start on Toy Moon */ little?: boolean }
  | { t: 'in'; x: number; y: number; z: number; yaw: number; anim: number }
  | { t: 'zap'; yaw: number }
  | { t: 'buy'; id: ArtifactId }
  | { t: 'upgrade'; id: ArtifactId }
  | { t: 'sellback'; id: ArtifactId }
  | { t: 'vault'; op: 'dep' | 'wd'; amount: number }
  | { t: 'battle'; on: boolean }
  /** 🌿 Peaceful mode: monsters and raiders leave me alone, and I cannot zap them */
  | { t: 'peace'; on: boolean }
  | { t: 'ability'; a: 'freeze' | 'cloak' | 'hover' | 'teleport' | 'rover'; yaw?: number }
  | { t: 'ride'; id: number }
  | { t: 'offer'; to: number; id: ArtifactId; price: number }
  | { t: 'offerReply'; accept: boolean; offer?: number; price?: number }
  | { t: 'emote' }
  | { t: 'revive'; id: number }
  | { t: 'build'; m: ModuleId; x: number; z: number; rot: number }
  | { t: 'demolish'; id: number }
  | { t: 'super' }
  | { t: 'crew'; npc: number; act: 'gift' | 'help' | 'protect' | 'buy'; id?: ArtifactId }
  /** 💬 quick chat: a phrase id, never typed text (shared/chat.ts) */
  | { t: 'say'; k: import('./chat').SayId }
  /** 🎁 give carried Levi Coins to a player who is online (to = player id) */
  | { t: 'give'; to: number; amount: number }
  | { t: 'study'; open: boolean }
  | { t: 'learnLevel'; level: number }
  | { t: 'missionPick'; k: number }
  | { t: 'research'; node: string }
  /** diff: ★/★★/★★★ chosen directly; without it the server offers three tasks to choose from */
  | { t: 'task'; topic?: TopicId; mode: 'practice' | 'research' | 'review'; diff?: 1 | 2 | 3 }
  | { t: 'pick'; tid: number }
  | { t: 'gym'; id: number }
  /** 🔧 tune a building with a task made from the real numbers of your base */
  | { t: 'tune'; id: number }
  /** ⬆️ buy the next Mk upgrade of a topic with Molly Stars */
  | { t: 'mk'; topic: TopicId }
  | { t: 'callReply'; id: number; accept: boolean }
  /** 🔧 tune a gadget with a task from its real numbers */
  | { t: 'gearTune'; id: string }
  /** 📊 slice telemetry (numbers only, see shared/telemetry.ts) */
  | { t: 'tm'; k: import('./telemetry').TmKind; v: number }
  /** 💬 playtest feedback: a face (1–3) and a few words */
  | { t: 'feedback'; face: number; text: string }
  | { t: 'deleteMe'; pin: string }
  /** 📈 progress: view, set this week's goal (self or own child), link a parent */
  | { t: 'progress'; act: 'view' | 'goal' | 'parent'; who?: string; tasks?: number; reward?: string; parent?: string }
  /** 🧸 Toy Moon: portals, play stations, answers, hats */
  | { t: 'toy'; act: 'go' | 'home' | 'start' | 'answer' | 'hat'; game?: string; id?: number; a?: number; hat?: number }
  | { t: 'fly' }
  | { t: 'reinforce'; id: number }
  | { t: 'hint'; tid: number }
  | { t: 'answer'; tid: number; resp: Answer; hint: boolean }
  | { t: 'library' }
  | { t: 'repair'; id: number }
  | { t: 'collect'; id: number }
  | { t: 'fund'; amount: number }
  | { t: 'siegeEarly' }
  | { t: 'ping'; x: number; z: number }
  | { t: 'arcade'; act: 'start' | 'answer' | 'end' | 'quit'; a?: number }
  /** 🪰 an experiment succeeded in the Neuro Lab tab (forwarded by the game tab); ts = when the page saw it (dedupe) */
  | { t: 'neuro'; kind: import('./neuro').NeuroKind; ts?: number }
  | { t: 'flypet'; act: import('./flypet').FlyAct; stage?: import('./flypet').FlyStage; ts?: number; band?: number; tint?: number; shell?: number }
  /** 🐚 Tide Shore: "I found this" (i = pool 0–7, shell 0–11, animal 0–3 for `seen`, 0 for arch and chest). The server checks the distance. No answer: the new state comes in `you.shore`. */
  | { t: 'shore'; kind: import('./shore').ShoreKind; i: number }
  /** 🌗 to the other side (1, only at a flip stone) or home (0, from anywhere, never refused). The answer is a `tp`: its x says the side. */
  | { t: 'flip'; to: number }
  /** 🌗 "I picked up pearl i" (0–11). The server checks the side and the distance. No answer: the new state comes in `you.glow`. */
  | { t: 'pearl'; i: number }
  /** 🌗 "I opened flower i" (0–11) or "I met creature i" (0–6). Checked like a pearl. */
  | { t: 'glowFind'; k: import('./glowLife').GlowFindKind; i: number }
  /** 🌗 Dr. Molly's one call on Glowside: yes / no (also: leave it) / the group reached flower i. The new state comes in `you.glow.call`. */
  | { t: 'glowCall'; act: import('./glowLife').GlowCallAct; i?: number }
  | { t: 'clan'; act: 'create' | 'invite' | 'join' | 'decline' | 'leave' | 'kick' | 'lead' | 'rel' | 'answer' | 'merge' | 'role'; name?: string; tag?: string; color?: number; clan?: number; rel?: Rel; yes?: boolean; role?: string; /** answer: the kind of offer that was on the screen (missing = any) */ kind?: 'ally' | 'peace' | 'merge' };

export type ServerMsg =
  | { t: 'welcome'; id: number; session: string; you: YouState; items: ItemSnap[]; spawn: [number, number, number]; phase: number; weather: Weather; mods: ModSnap[]; ready: ReadyView; /** 🌗 the server runs with NEW_LANDS on (missing = off); a client built with the other value has a different terrain */ newLands?: boolean; /** 🌗 the server runs with the flip on (missing = off) */ glowside?: boolean }
  | { t: 'mods'; add?: ModSnap[]; rem?: number[] }
  | { t: 'ready'; r: ReadyView }
  | { t: 'super'; id: number; x: number; y: number; z: number }
  | { t: 'colony'; x: number; y: number; z: number; lv?: number; pad?: number; team?: string; tag?: string }
  | { t: 'erupt'; bombs: [number, number, number, number][] } // [x, y, z, delay seconds]
  | { t: 'boss'; state: 'incoming' | 'arrived' | 'defeated' | 'left'; x: number; y: number; z: number; eta?: number; hp?: number; maxHp?: number }
  | { t: 'snap'; p: PlayerSnap[]; b: BotSnap[]; n: NpcSnap[]; /** H10: ids of far monsters that are still there but not updated in this snapshot */ k?: number[] }
  | { t: 'items'; add?: ItemSnap[]; rem?: [number, number][] }
  | { t: 'you'; you: YouState }
  | { t: 'env'; phase: number; weather: Weather }
  | { t: 'zap'; id: number; from: [number, number, number]; to: [number, number, number]; hit: boolean; kind?: 'freeze' | 'pet' | 'npc' | 'turret' }
  /** from = where the hit came from (x, z): the client shows an arrow to it. Without it: no attacker (lava, a push) */
  | { t: 'kb'; vx: number; vy: number; vz: number; from?: [number, number] }
  /** 🎉 my team finished a Planet Readiness stage (n = 0-based stage) */
  | { t: 'stage'; n: number; title: string }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'gain'; amount: number; x: number; y: number; z: number; what: string }
  | { t: 'poof'; x: number; y: number; z: number; color: number }
  | { t: 'meteor'; x: number; y: number; z: number; eta: number }
  | { t: 'impact'; x: number; y: number; z: number }
  | { t: 'radio'; title: string; text: string; goal: string; done?: string }
  | { t: 'offer'; oid: number; fromId: number; from: string; id: ArtifactId; level: number; price: number }
  | { t: 'emote'; id: number; five?: number }
  | { t: 'freeze'; secs: number }
  | { t: 'say'; from: string; k: import('./chat').SayId; color: number }
  | { t: 'sys'; text: string }
  /** who is online: [name, coins, suit colour, battle mode, clan id (0 = none), biome (-1 = plaza)] */
  | { t: 'board'; rows: BoardRow[] }
  | { t: 'race'; rows: RaceRow[] }
  /** 🚀 a flight between planets starts (0 = Leo Planet, 1 = Nova) */
  | { t: 'travel'; planet: 0 | 1 | 2 }
  /** 📻 Dr. Molly calls: trouble at your base — Y to solve a one-minute task, N for later */
  | { t: 'call'; id: number; title: string; text: string }
  | { t: 'ping'; from: string; x: number; z: number; color: number; danger: boolean }
  | { t: 'arcade'; state: 'q' | 'done'; q?: string; /** tests only */ ans?: number; i?: number; right: number; secsLeft: number; molly: number; last?: { ok: boolean; answer: number }; win?: boolean; stars?: number; best?: number; newBest?: boolean; top?: { name: string; best: number }[]; starsLeft?: number }
  | { t: 'progress'; me: import('./progress').ProgressView; kids: import('./progress').ProgressView[] }
  /** 🪰 the server's answer to a Neuro Lab achievement: stars paid (0 = capped / needs the research) and the line to show */
  | { t: 'neuro'; kind: import('./neuro').NeuroKind; stars: number; first: boolean; text: string }
  /** 🪰 answer to every `flypet` message (sender only) */
  | { t: 'flypet'; ok: boolean; act: import('./flypet').FlyAct; why?: import('./flypet').FlyWhy; up?: import('./flypet').FlyUp; pet: import('./flypet').FlyPetView }
  /** 🪰 another player's pet does a trick (id = player id) */
  | { t: 'flytrick'; id: number }
  /** 🪰 a player's pet does the Blue dance around its OWN owner (safety L2: only the id, never who stood near) */
  | { t: 'flydance'; id: number }
  | { t: 'toyRound'; round: import('./toymoon').ToyRound }
  | { t: 'toyResult'; ok: boolean; answer: number; sticker?: string; hat?: number; turbo?: boolean }
  /** 📦 a cargo rocket takes off from a Cargo Launcher on Libi Planet */
  | { t: 'cargo'; x: number; z: number }
  | { t: 'clans'; clans: ClanView[]; rels: [number, number, Rel][] }
  | { t: 'alarm'; x: number; z: number; text: string; by: string }
  | { t: 'siege'; state: 'warn' | 'on' | 'won' | 'lost' | 'over'; team: string; tag: string; x: number; z: number; secsLeft: number; wave: number; waves: number; left: number; broken: number; text?: string;
      /** 🔭 the next wave: who comes, from where, when; `early` = it can be called now for a bonus */
      next?: { mites: number; brutes: number; queen: number; x: number; z: number; secs: number; early: number };
      /** ★ rating at the end (0–3) */ stars?: number }
  | { t: 'shield'; state: 'open' | 'done' | 'failed'; target: number; fund: number; secsLeft: number; mine: number; givers: number; text?: string }
  | { t: 'clanOffer'; kind: 'invite' | 'ally' | 'peace' | 'merge'; clan: number; from: string }
  | { t: 'err'; msg: string }
  | { t: 'kicked'; msg: string; /** VS-19: the player deleted themselves: the client forgets the saved nickname */ deleted?: boolean }
  /** VS-19: answer to `deleteMe`; on `ok` the player is gone and the connection closes next */
  | { t: 'deleteResult'; ok: boolean; msg: string }
  | { t: 'task'; task: TaskView; mode: 'practice' | 'research' | 'review' | 'tune' | 'call' | 'gear'; node?: string; diff?: 1 | 2 | 3 }
  /** ★ / ★★ / ★★★: three tasks to choose from (easy ×1, medium ×2, hard ×3 stars) */
  | { t: 'taskOffer'; options: (TaskView & { diff: 1 | 2 | 3 })[]; mode: 'practice' | 'research' | 'review'; node?: string }
  | { t: 'hint'; tid: number; step: string }
  | { t: 'result'; tid: number; ok: boolean; close: boolean; stars: number; steps?: string[]; triesLeft: number; researched?: string; why?: string; mastery?: number; /** A8: this topic moved a level (up is celebrated; down is quiet) */ adapt?: { dir: 'up' | 'down'; level: number } }
  | { t: 'library'; attempts: AttemptView[] };
