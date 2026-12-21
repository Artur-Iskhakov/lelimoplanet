// 📡 H10: snapshot traffic. Far monsters get a new position every other snapshot (listed in `k` in between, so the
// client keeps them); every snapshot stays small enough for school Wi-Fi.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({}); });
afterAll(async () => { await srv.stop(); });

describe('snapshots', () => {
  it('far monsters skip every other snapshot but are never dropped; the size stays in budget', async () => {
    const cs: Client[] = [];
    for (let i = 0; i < 6; i++) { const c = await Client.open(srv.port, { 'cf-connecting-ip': `10.6.0.${i}` }); await c.join(`Snapper${'abcdef'[i]}`); cs.push(c); }
    const c = cs[0];
    const m0 = c.mark();
    await new Promise(r => setTimeout(r, 1500));
    const snaps = c.msgs.slice(m0).filter(m => m.t === 'snap');
    expect(snaps.length).toBeGreaterThan(15);
    const bytes = snaps.reduce((a, s) => a + JSON.stringify(s).length, 0) / snaps.length;
    expect(bytes).toBeLessThan(1600); // 6 players at the plaza: was ≈1665 before H10
    let kept = 0;
    for (let i = 1; i < snaps.length; i++) {
      const ids = (s: { b: number[][]; k?: number[] }) => new Set([...s.b.map(b => b[0]), ...(s.k ?? [])]);
      const a = snaps[i - 1], b = snaps[i];
      // a far monster kept without a position was updated in the snapshot before (unless it just came into view)
      for (const id of b.k ?? []) { kept++; if (ids(a).has(id)) expect(a.b.some((x: number[]) => x[0] === id), `bot ${id} skipped twice`).toBe(true); }
    }
    expect(kept).toBeGreaterThan(0);
    for (const x of cs) x.close();
  });
});
