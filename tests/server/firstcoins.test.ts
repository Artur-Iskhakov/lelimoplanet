import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';
import { SAFE_RADIUS, introCamYaw } from '../../shared/config';
import { ItemKind } from '../../shared/protocol';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

const coins = (c: Client) => {
  const all = [...c.welcome.items, ...c.msgs.filter(m => m.t === 'items').flatMap(m => m.add ?? [])] as number[][];
  return [...new Map(all.map(i => [i[0], i])).values()].filter(i => i[1] === ItemKind.Coin && Math.hypot(i[2], i[4]) < SAFE_RADIUS);
};
const join = async (name: string) => { const c = await Client.open(srv.port); await c.join(name); await c.ticks(3); return c; };

it('a brand-new scout sees a line of coins ahead; a second one does not add more', async () => {
  const a = await join('CoinKidA'), first = coins(a), yaw = introCamYaw(a.welcome.spawn[0], a.welcome.spawn[2]);
  expect(first.length).toBeGreaterThanOrEqual(3); expect(first.length).toBeLessThanOrEqual(5);
  for (const i of first) { // on the line the first camera looks along
    const dx = i[2] - a.welcome.spawn[0], dz = i[4] - a.welcome.spawn[2];
    expect(Math.abs(Math.sin(yaw) * dz - Math.cos(yaw) * dx)).toBeLessThan(0.05);
    expect(Math.sin(yaw) * dx + Math.cos(yaw) * dz).toBeGreaterThan(5);
  }
  const b = await join('CoinKidB');
  expect(coins(b).length).toBe(first.length);
  a.ws.close(); b.ws.close();
});
