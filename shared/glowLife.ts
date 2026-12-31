// 🌗 What lives on Glowside (docs/specs/glowside.md, slice 3b): twelve striped flowers, four burrowers, three groups of flutterers, all made up,
// and the call of Dr. Molly about them. Pure data and rules for both sides. The animals themselves live in the page (client/src/lifeBrain.ts).
import { GLOWSIDE } from './glowside';

type Spot = { readonly x: number; readonly z: number };
/** Flowers (normal coordinates): three around each flip stone, in the order of FLIP_STONES. Tested: dry, flat, clear, far enough apart to lead somebody from one to the next. */
export const FLOWERS: readonly Spot[] = [
  { x: 27, z: 18 }, { x: 19, z: -11 }, { x: 30, z: -18 },
  { x: -74, z: -64 }, { x: -95, z: -91 }, { x: -78, z: -89 },
  { x: 96, z: 20 }, { x: 115, z: 0 }, { x: 131, z: -7 },
  { x: -24, z: -129 }, { x: 19, z: -118 }, { x: 9, z: -127 },
];
/** Burrows, one near each stone. A burrower never leaves its burrow. */
export const BURROWS: readonly Spot[] = [{ x: 11, z: 32 }, { x: -55, z: -100 }, { x: 122, z: -21 }, { x: -12, z: -133 }];
/** Where the three groups of flutterers start. */
export const FLOCKS: readonly Spot[] = [{ x: 46, z: 10 }, { x: -65, z: -107 }, { x: 131, z: 8 }];
/** The mound is solid (radius, height). */
export const MOUND = { r: 1.3, h: 0.9 };

/** 🪨 Pairs: at these spots the normal side has a small stone sign with the shape of what lives on the other side of the board. */
export const PAIRS: readonly { kind: 'burrow' | 'flower'; i: number }[] = [{ kind: 'burrow', i: 0 }, { kind: 'flower', i: 4 }, { kind: 'burrow', i: 2 }, { kind: 'flower', i: 10 }];
export const pairAt = (p: (typeof PAIRS)[number]): Spot => (p.kind === 'burrow' ? BURROWS : FLOWERS)[p.i];

/** Who can be met: 0-3 = the burrowers, 4-6 = the groups of flutterers. */
export const CREATURES = BURROWS.length + FLOCKS.length;
export const isBurrower = (i: number) => i < BURROWS.length;

/** The page opens a flower at TOUCH m; the server allows a little more (the position it knows is a moment old). */
export const TOUCH = 1.8, TOUCH_REACH = 6;
/** A burrower is met from this near; a group is met beside a flower that stands in my flower light. */
export const LOOK_REACH = 14, LIT_R = 12, LIT_REACH = 17;
/** Levi Coins, once per flower / creature and player; the call pays like the smallest home mission. */
export const FLOWER_COINS = 2, CREATURE_COINS = 5, CALL_COINS = 10;
/** Different flowers the flutterers must be led to. */
export const CALL_FLOWERS = 3;

export const GLOW_FIND_KINDS = ['flower', 'life'] as const;
export type GlowFindKind = (typeof GLOW_FIND_KINDS)[number];
export const GLOW_FIND_COUNT: Record<GlowFindKind, number> = { flower: FLOWERS.length, life: CREATURES };

const near = (a: Spot, x: number, z: number, r: number) => Math.hypot(a.x - x, a.z - z) <= r;
/** Can a player who stands at (x, z) have found this? The groups fly about in the page, so the server only knows that they are met beside a flower. */
export function canFind(kind: GlowFindKind, i: number, x: number, z: number): boolean {
  if (kind === 'flower') return !!FLOWERS[i] && near(FLOWERS[i], x, z, TOUCH_REACH);
  if (isBurrower(i)) return !!BURROWS[i] && near(BURROWS[i], x, z, LOOK_REACH);
  return i < CREATURES && FLOWERS.some(f => near(f, x, z, LIT_REACH));
}

/** 📻 The call. Saved: `no` = the day it was refused or left, `on` = accepted, `done` = paid. `led` = flowers the group has reached (kept after a "no"). */
export interface GlowCall { s: 'no' | 'on' | 'done'; day?: string; led?: number[] }
/** What the page sees: null = nothing to offer now. */
export type GlowCallView = { s: 'offer' | 'on' | 'done'; led: number[] } | null;
export const CALL_ACTS = ['yes', 'no', 'led'] as const;
export type GlowCallAct = (typeof CALL_ACTS)[number];
/** Offered after the first flower (so the child has seen one), not again on a day when the answer was "no". */
export function callView(call: GlowCall | undefined, flowers: number, day: string): GlowCallView {
  if (call?.s === 'on' || call?.s === 'done') return { s: call.s, led: call.led ?? [] };
  return flowers > 0 && call?.day !== day ? { s: 'offer', led: call?.led ?? [] } : null;
}
/** The next saved state, or null = this message means nothing now. */
export function callStep(call: GlowCall | undefined, flowers: number, day: string, act: GlowCallAct, i: number, x: number, z: number): GlowCall | null {
  const v = callView(call, flowers, day);
  if (act === 'yes') return v?.s === 'offer' ? { s: 'on', led: v.led } : null;
  if (act === 'no') return v?.s === 'offer' || v?.s === 'on' ? { s: 'no', day, led: v.led } : null;
  if (v?.s !== 'on' || !FLOWERS[i] || v.led.includes(i) || !near(FLOWERS[i], x, z, LIT_REACH)) return null;
  const led = [...v.led, i];
  return { s: led.length >= CALL_FLOWERS ? 'done' : 'on', led };
}

/** Is anything of this within `max` metres? (For the peek lens at home.) */
export const nearAnyLife = (x: number, z: number, max: number) => GLOWSIDE && (FLOWERS.some(f => near(f, x, z, max)) || BURROWS.some(b => near(b, x, z, max)) || FLOCKS.some(f => near(f, x, z, max)));
