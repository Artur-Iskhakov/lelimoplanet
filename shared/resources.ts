// ⛏️ Resources that clans compete for: a few ore and ice deposits on the map (same places for everyone).
// A Mine on a deposit digs it (the team's storage fills up); a Fuel Plant splits ice (water) into hydrogen = ROCKET FUEL.
// Rocket level 4 and up needs fuel for the ship. Deposits are few — clans fight for them (raids at night, in war).
import { ICE, VOLCANO, WORLD_SEED } from './config';
import { mulberry32 } from './rng';
import { NOVA } from './planets';
import { biomeAt, slopeAt } from './terrain';
import { isSpawnable } from './world';

export type ResKind = 'ore' | 'ice';
export interface Deposit { id: number; kind: ResKind; x: number; z: number; rich: boolean }
export interface TeamRes { ore: number; ice: number; fuel: number }

export const RES_ICON = { ore: '⛏️', ice: '🧊', fuel: '⛽' } as const;
export const RES_NAME = { ore: 'Ore', ice: 'Ice', fuel: 'Rocket Fuel' } as const;
export const DEPOSIT_RADIUS = 3;      // other buildings keep this far away; a Mine must stand within MINE_REACH
export const MINE_REACH = 3.5;
export const RES_CAP = 999;
/** every 30 s: a Mine digs 1 (rich deposit: 2); a Fuel Plant turns 2 ice into 1 fuel */
export const ICE_PER_FUEL = 2;

function makeDeposits(): Deposit[] {
  const r = mulberry32(WORLD_SEED + 991);
  const out: Deposit[] = [];
  const far = (x: number, z: number) => out.every(d => Math.hypot(d.x - x, d.z - z) > 30);
  const place = (kind: ResKind, n: number, cx: number, cz: number, d0: number, d1: number, ok: (x: number, z: number) => boolean, allRich = false) => {
    for (let k = 0, made = 0; k < 600 && made < n; k++) {
      const a = r() * Math.PI * 2, d = d0 + r() * (d1 - d0);
      const x = 2 * Math.round((cx + Math.cos(a) * d) / 2), z = 2 * Math.round((cz + Math.sin(a) * d) / 2); // on the build grid
      if (!isSpawnable(x, z) || slopeAt(x, z) > 0.45 || !ok(x, z) || !far(x, z) || Math.hypot(x, z) < 45 || Math.hypot(x - NOVA.x, z - NOVA.z) < NOVA.portR + 20) continue;
      out.push({ id: out.length + 1, kind, x, z, rich: allRich || made === 0 }); made++;
    }
  };
  place('ice', 3, ICE.x, ICE.z, 15, 55, (x, z) => biomeAt(x, z) === 4);   // ice in the Ice Caves
  place('ore', 2, VOLCANO.x, VOLCANO.z, 40, 62, () => true);               // ore on the volcano's slopes
  place('ore', 2, 0, 0, 60, 130, (x, z) => biomeAt(x, z) !== 3 && biomeAt(x, z) !== 4); // and out on the island
  place('ice', 1, 0, 0, 60, 130, (x, z) => biomeAt(x, z) === 1);           // one ice spring in the Violet Woods
  // 🪐 Nova is rich: every deposit there digs double — a reason to fly there and build a colony
  place('ice', 3, NOVA.x, NOVA.z, 35, NOVA.r - 25, () => true, true);
  place('ore', 3, NOVA.x, NOVA.z, 35, NOVA.r - 25, () => true, true);
  return out;
}
export const DEPOSITS: Deposit[] = makeDeposits();

/** The deposit at a spot (a Mine must stand on one). */
export function depositAt(x: number, z: number, reach = MINE_REACH) {
  return DEPOSITS.find(d => Math.hypot(d.x - x, d.z - z) <= reach);
}
