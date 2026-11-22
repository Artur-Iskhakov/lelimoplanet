// 🐸 Animal astronauts: the hero picked at login is saved and everyone sees it.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('the picked animal astronaut is in every snapshot; bad values are ignored', async () => {
  const a = await Client.open(srv.port, { 'cf-connecting-ip': '10.21.0.1' });
  await a.join('Froggy', '1234', { species: 1 });
  const b = await Client.open(srv.port, { 'cf-connecting-ip': '10.21.0.2' });
  await b.join('Plain', '1234', { species: 12 });
  const s = await b.wait(m => m.t === 'snap' && m.p.some((p: any[]) => p[1] === 'Froggy') && m.p.some((p: any[]) => p[1] === 'Plain'), 0, 8000);
  expect(s.p.find((p: any[]) => p[1] === 'Froggy')[14]).toBe(1);
  expect(s.p.find((p: any[]) => p[1] === 'Plain')[14]).toBe(0);
  a.close(); b.close();
}, 30_000);
