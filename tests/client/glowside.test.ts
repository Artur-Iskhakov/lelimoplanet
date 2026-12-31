// 🌗 The page side of the flip (docs/specs/glowside.md, slice 2a): the wave never flickers, and messages of the other side are translated or dropped.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ServerMsg } from '../../shared/protocol';

let SideMap: typeof import('../../client/src/net').SideMap, FlipWave: typeof import('../../client/src/flipWave').FlipWave, G: typeof import('../../shared/glowside');
beforeAll(async () => {
  process.env.LEO_GLOWSIDE = '1'; vi.resetModules();
  G = await import('../../shared/glowside'); ({ SideMap } = await import('../../client/src/net')); ({ FlipWave } = await import('../../client/src/flipWave'));
});
const M = (m: unknown) => m as ServerMsg;
const snap = () => M({ t: 'snap', p: [[1, 'me', 0, 10 + G.GLOW_DX, 1, 2], [2, 'home', 0, 30, 1, 2], [3, 'too', 0, 40 + G.GLOW_DX, 1, 2]], b: [[9]], k: [8], n: [[7]] });

describe('the wave', () => {
  it('goes one way only, in at most 0.7 s, at any frame rate', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20]) for (const on of [true, false]) {
      const w = new FlipWave(); if (!on) w.start(true, true);
      w.start(on);
      let last = w.k, secs = 0, r = 0;
      while (w.moving) { w.step(dt); secs += dt; expect(on ? w.k >= last : w.k <= last).toBe(true); expect(w.radius).toBeGreaterThan(r); last = w.k; r = w.radius; }
      expect(w.k).toBe(on ? 1 : 0); expect(secs).toBeLessThanOrEqual(0.7);
    }
  });
  it('turning back in the middle does not jump', () => {
    const w = new FlipWave(); w.start(true); for (let i = 0; i < 15; i++) w.step(1 / 60);
    const k = w.k; w.start(false); w.step(1 / 60);
    expect(k - w.k).toBeGreaterThanOrEqual(0); expect(k - w.k).toBeLessThan(0.15);
  });
});

describe('messages', () => {
  it('on Glowside: normal coordinates everywhere, no monsters, the players at home are marked', () => {
    const s = new SideMap();
    expect(s.incoming(M({ t: 'tp', x: 10 + G.GLOW_DX, y: 1, z: 2 }))).toMatchObject({ x: 10 });
    expect(s.glow).toBe(true);
    const m = s.incoming(snap()) as Extract<ServerMsg, { t: 'snap' }>;
    expect(m.p.map(p => p[3])).toEqual([10, 30, 40]); expect(m.b).toEqual([]); expect(m.n).toEqual([]);
    expect([...s.far]).toEqual([2]);
    expect(s.outgoing({ t: 'in', x: 11, y: 1, z: 2, yaw: 0, anim: 0 })).toMatchObject({ x: 11 + G.GLOW_DX });
    for (const t of ['meteor', 'poof', 'super', 'impact']) expect(s.incoming(M({ t, x: 5, y: 1, z: 2 }))).toBeNull();
    expect(s.incoming(M({ t: 'erupt', bombs: [] }))).toBeNull();
    expect(s.incoming(M({ t: 'zap', from: [5, 1, 1], to: [6, 1, 1] }))).toBeNull();
  });
  it('at home: nothing changes, and a `welcome` always means home', () => {
    const s = new SideMap();
    s.incoming(M({ t: 'tp', x: G.GLOW_DX, y: 1, z: 2 })); s.incoming(M({ t: 'welcome' })); expect(s.glow).toBe(false);
    const m = s.incoming(snap()) as Extract<ServerMsg, { t: 'snap' }>;
    expect(m.b).toHaveLength(1); expect([...s.far]).toEqual([1, 3]);
    const mine = { t: 'in' as const, x: 11, y: 1, z: 2, yaw: 0, anim: 0 }; expect(s.outgoing(mine)).toBe(mine);
    expect(s.incoming(M({ t: 'zap', from: [5, 1, 1], to: [6, 1, 1] }))).not.toBeNull();
  });
});
