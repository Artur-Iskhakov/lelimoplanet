// 📍 Team pings: my team sees them, other clans don't, spam is limited, far-away spots are ignored.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('a ping reaches my team (free colonists) with my name, at most one per 2 s', async () => {
  const a = await Client.open(srv.port, { 'cf-connecting-ip': '10.41.0.1' }); await a.join('Pinger');
  const b = await Client.open(srv.port, { 'cf-connecting-ip': '10.41.0.2' }); await b.join('Mate');
  const got = await b.act(() => a.send({ t: 'ping', x: 20, z: 10 }), m => m.t === 'ping');
  expect(got).toMatchObject({ from: 'Pinger', x: 20, z: 10, danger: false });
  const mark = b.mark();
  a.send({ t: 'ping', x: 21, z: 10 }); // too soon
  a.send({ t: 'ping', x: 900, z: 900 }); // too far
  await new Promise(r => setTimeout(r, 600));
  expect(b.msgs.slice(mark).some(m => m.t === 'ping')).toBe(false);
  a.close(); b.close();
}, 30_000);
