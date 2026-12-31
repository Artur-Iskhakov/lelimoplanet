// Which monster was hit, and which one was beaten (client/src/hits.ts), without a browser.
import { expect, it } from 'vitest';
import { Hits } from '../../client/src/hits';
import { Squash } from '../../shared/juice';
import { BotKind } from '../../shared/protocol';

const bot = (id: number, kind: BotKind, x: number, z = 0) => {
  const juice = new Squash();
  return { snap: [id, kind, x, 0, z, 0, 3, 3, 1, 0, 0], view: { heavy: kind === BotKind.Overlord, juice, punch: (nx: number, nz: number, s: number, mine: boolean) => juice.hit(nx, nz, s, mine, false) } };
};
const world = (...bs: ReturnType<typeof bot>[]) => new Hits(new Map(bs.map(b => [b.snap[0], b])) as any, new Map(), { x: 0, z: 0 });
const dying = (b: ReturnType<typeof bot>) => b.view.juice.isDying;

it('in a pack, the monster under the poof is beaten, not the one nearer to the end of the beam', () => {
  const victim = bot(1, BotKind.Gloop, 10), friend = bot(2, BotKind.Gloop, 11), h = world(victim, friend);
  h.poof(10, 0.8, 0); h.zap([0, 1, 0], [11, 0.8, 0], true, false);
  expect([dying(victim), dying(friend)]).toEqual([true, false]);
});
it('a hit that comes before the poof (a pet, the rover) counts too', () => {
  const b = bot(1, BotKind.Gloop, 10), h = world(b);
  h.zap([0, 1, 0], [10, 0.8, 0], false, true); expect(dying(b)).toBe(false);
  h.poof(10, 0.8, 0); expect(dying(b)).toBe(true);
});
it('the living boss calls its helpers with a poof while we zap it: not a defeat; the real one is', () => {
  const b = bot(1, BotKind.Overlord, 10), h = world(b);
  h.zap([0, 1, 0], [10, 0.8, 0], true, false); h.poof(10, 2, 0); h.zap([0, 1, 0], [10, 0.8, 0], true, false);
  expect(dying(b)).toBe(false);
  h.poof(10, 3, 0); expect(dying(b)).toBe(true);
});
it('a poof without a hit (a building, the end of a siege) beats nobody', () => {
  const b = bot(1, BotKind.Gloop, 10), h = world(b); h.poof(10, 0.8, 0); expect(dying(b)).toBe(false);
});
