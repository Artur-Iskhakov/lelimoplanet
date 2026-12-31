export type ArtifactId =
  | 'boots' | 'spring' | 'magnet' | 'heart' | 'superzap' | 'jetpack' | 'goldhelm'
  | 'hoverboard' | 'petdrone' | 'cloak' | 'freezeray' | 'teleport' | 'megamagnet' | 'rover';

export interface ArtifactDef {
  id: ArtifactId; name: string; icon: string; price: number; desc: string;
  key?: string;            // keyboard key for active artifacts
  levels: [string, string, string]; // what each level gives
}

export const MAX_LEVEL = 3;

// The shop catalogue. Prices are in Levi Coins. Artifacts are permanent and saved to the player profile.
export const ARTIFACTS: ArtifactDef[] = [
  { id: 'boots',      name: 'Speed Boots',        icon: '👟', price: 30,  desc: 'Run faster.', levels: ['+25% speed', '+35% speed', '+45% speed'] },
  { id: 'spring',     name: 'Spring Shoes',       icon: '🦘', price: 60,  desc: 'Jump again in the air.', levels: ['Double jump', 'Triple jump', '4 jumps'] },
  { id: 'magnet',     name: 'Coin Magnet',        icon: '🧲', price: 80,  desc: 'Grab coins from far away.', levels: ['6.5 m reach', '8 m reach', '10 m reach'] },
  { id: 'heart',      name: 'Heart Amulet',       icon: '💖', price: 120, desc: 'More hearts.', levels: ['+2 hearts', '+3 hearts', '+4 hearts'] },
  { id: 'freezeray',  name: 'Freeze Ray',         icon: '❄️', price: 140, desc: 'Freeze an enemy in ice.', key: 'R', levels: ['Freeze 3 s', 'Freeze 4 s', 'Freeze 5 s'] },
  { id: 'teleport',   name: 'Teleport Stone',     icon: '🔮', price: 120, desc: 'Jump home to the plaza.', key: 'X', levels: ['Every 90 s', 'Every 60 s', 'Every 40 s'] },
  { id: 'superzap',   name: 'Super Zapper',       icon: '⚡', price: 150, desc: 'Stronger, longer zaps.', levels: ['2× damage, +50% range', '2× damage, +75% range', '3× damage, +100% range'] },
  { id: 'hoverboard', name: 'Hoverboard',         icon: '🛹', price: 200, desc: 'Fly over the ground. No zapping while riding.', key: 'H', levels: ['1.7× speed', '1.9× speed', '2.1× speed'] },
  { id: 'rover',      name: 'Moon Rover',         icon: '🚙', price: 220, desc: 'Drive fast, ram bots, take a friend along (they press E).', key: 'Z', levels: ['Top speed 20', 'Top speed 24', 'Top speed 28'] },
  { id: 'cloak',      name: 'Invisibility Cloak', icon: '👻', price: 220, desc: 'Bots and players can\'t see you.', key: 'G', levels: ['5 s invisible', '7 s invisible', '9 s invisible'] },
  { id: 'petdrone',   name: 'Pet Drone',          icon: '🛸', price: 250, desc: 'A little drone that collects coins for you.', levels: ['Grabs a coin every 3 s', 'Every 2 s', 'Every 1.5 s + zaps bots'] },
  { id: 'jetpack',    name: 'Jet Pack',           icon: '🚀', price: 300, desc: 'Hold Space in the air to fly.', levels: ['3 s fuel', '4.5 s fuel', '6 s fuel'] },
  { id: 'megamagnet', name: 'Mega Magnet',        icon: '🌀', price: 350, desc: 'A HUGE coin magnet.', levels: ['12 m reach', '15 m reach', '18 m reach'] },
  { id: 'goldhelm',   name: 'Golden Helmet',      icon: '👑', price: 500, desc: 'Pure style: a gold crown on your head. Shinier every level.', levels: ['Gold', 'Shiny gold', 'Rainbow gold'] },
];
export const ARTIFACT_BY_ID = Object.fromEntries(ARTIFACTS.map(a => [a.id, a])) as Record<ArtifactId, ArtifactDef>;

/** True only for real artifact ids (never prototype keys like 'constructor'). */
export const isArtifactId = (id: unknown): id is ArtifactId => typeof id === 'string' && Object.hasOwn(ARTIFACT_BY_ID, id);

export type Owned = Partial<Record<ArtifactId, number>>; // artifact -> level 1..3

/** Cost to go from level-1 to `toLevel` (level 1 = buy). */
export const levelCost = (a: ArtifactDef, toLevel: number) => a.price * 2 ** (toLevel - 1);
/** What the player paid in total for an artifact at `level`. */
export const paidTotal = (a: ArtifactDef, level: number) => a.price * (2 ** level - 1);
/** Sell back to the shop: 50% of what was paid. */
export const sellBackValue = (a: ArtifactDef, level: number) => Math.floor(paidTotal(a, level) / 2);
export const TRADE_TAX = 5;

const lv = (o: Owned, id: ArtifactId) => o[id] ?? 0;
const pick = <T>(level: number, vals: [T, T, T], none: T) => (level ? vals[level - 1] : none);

/** All gameplay numbers that artifacts change, in one place. */
/** 🔧 gear tuned with Lab knowledge works better for a while: boosts per gadget */
export const GEAR_TUNE_BOOST: Partial<Record<ArtifactId, { what: string }>> = {
  boots: { what: 'runs 25% more boost' }, jetpack: { what: '25% more fuel' }, hoverboard: { what: 'glides 25% more boost' }, rover: { what: 'drives 15% faster' },
};
export function stats(o: Owned, tuned: Partial<Record<ArtifactId, boolean>> = {}) {
  const boost = (v: number, id: ArtifactId, k = 1.25) => (tuned[id] && v > 1 ? 1 + (v - 1) * k : v);
  return {
    speedMul: boost(pick(lv(o, 'boots'), [1.25, 1.35, 1.45], 1), 'boots'),
    airJumps: pick(lv(o, 'spring'), [1, 2, 3], 0),
    pickupRadius: Math.max(1.7, pick(lv(o, 'magnet'), [6.5, 8, 10], 0), pick(lv(o, 'megamagnet'), [12, 15, 18], 0)),
    extraHearts: pick(lv(o, 'heart'), [2, 3, 4], 0),
    zapDmg: pick(lv(o, 'superzap'), [2, 2, 3], 1),
    zapRangeMul: pick(lv(o, 'superzap'), [1.5, 1.75, 2], 1),
    jetFuel: pick(lv(o, 'jetpack'), [3, 4.5, 6], 0) * (tuned.jetpack ? 1.25 : 1),
    hoverMul: boost(pick(lv(o, 'hoverboard'), [1.7, 1.9, 2.1], 0), 'hoverboard'),
    cloakSecs: pick(lv(o, 'cloak'), [5, 7, 9], 0),
    cloakCd: 30,
    freezeSecs: pick(lv(o, 'freezeray'), [3, 4, 5], 0),
    freezeCd: 6,
    teleportCd: pick(lv(o, 'teleport'), [90, 60, 40], 0),
    petEvery: pick(lv(o, 'petdrone'), [3, 2, 1.5], 0),
    petZaps: lv(o, 'petdrone') >= 3,
    gold: lv(o, 'goldhelm'),
    roverSpeed: pick(lv(o, 'rover'), [20, 24, 28], 0) * (tuned.rover ? 1.15 : 1),
  };
}
export type Stats = ReturnType<typeof stats>;
