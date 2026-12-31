// 🔬 Does E open the lab where I stand, and which door is it? The Molly Institute on the plaza, or one of my own Habitat Domes.
// Pure (no 3D), so it can be tested. The prompt and E both ask here (labDoor in main.ts).
import { RANGE, SHOP_POS, labDist } from '../../shared/config';
import { MODULE_BY_ID, type Placed } from '../../shared/buildings';

/** Another thing E could do here: `d` = metres to its edge. */
export interface OtherE { d: number }
export type LabDoor = 'institute' | 'dome' | null;

/** How far (m) from the middle of my dome E opens the lab (the server allows 5). */
const DOME_REACH = 4.5;
/** metres from (x, z) to the edge of a building */
export const edgeDist = (p: Pick<Placed, 'type' | 'x' | 'z'>, x: number, z: number) => Math.hypot(p.x - x, p.z - z) - MODULE_BY_ID[p.type].radius;

/**
 * At a dome the nearest thing wins: a turret or a damaged building nearer than the dome keeps its own prompt (a tie, such as the
 * damaged dome itself, too: repair it first). A friend who is down always comes first. In the shop's range the shop answers, as its prompt says.
 */
export function labHere(x: number, z: number, domes: Iterable<Pick<Placed, 'type' | 'x' | 'z'>>, friendDown: boolean, others: () => OtherE[]): LabDoor {
  if (Math.hypot(x - SHOP_POS.x, z - SHOP_POS.z) < RANGE.shop) return null;
  if (labDist(x, z) < RANGE.lab) return 'institute';
  let best = Infinity;
  for (const p of domes) if (Math.hypot(p.x - x, p.z - z) < DOME_REACH) best = Math.min(best, edgeDist(p, x, z));
  return best < Infinity && !friendDown && !others().some(o => o.d <= best) ? 'dome' : null;
}
