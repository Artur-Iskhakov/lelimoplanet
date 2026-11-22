import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

describe('movement checks', () => {
  it('accepts normal running', async () => {
    const c = await Client.open(srv.port);
    await c.join('Runner');
    const start = { ...c.pos };
    await c.walkTo(start.x + 30, start.z, 0.7, 66); // ~10.6 m/s, a sprint
    expect(c.tps).toBe(0);
    c.close();
  });

  it('rejects a long jump (teleport hack)', async () => {
    const c = await Client.open(srv.port);
    await c.join('Cheater');
    await c.act(() => c.send({ t: 'in', x: c.pos.x + 180, y: 5, z: c.pos.z, yaw: 0, anim: 1 }), m => m.t === 'tp');
    expect(c.tps).toBe(1);
    c.close();
  });

  it('rejects speed hacks done with many small steps', async () => {
    const c = await Client.open(srv.port);
    await c.join('Speedy');
    await c.walkTo(c.pos.x + 60, c.pos.z, 2.0, 30, 60); // ~66 m/s
    expect(c.tps).toBeGreaterThan(3);
    c.close();
  });

  it('rejects flying straight up', async () => {
    const c = await Client.open(srv.port);
    await c.join('Flyer');
    for (let i = 1; i <= 20; i++) { c.send({ t: 'in', x: c.pos.x, y: c.pos.y + i * 1.5, z: c.pos.z, yaw: 0, anim: 3 }); await sleep(70); }
    expect(c.tps).toBeGreaterThan(0);
    c.close();
  });
});
