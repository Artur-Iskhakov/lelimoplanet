// 📡 Mission journal (D4): after the story, a player may switch to one of 3 bonus missions.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({}); });
afterAll(async () => { await srv.stop(); });

describe('mission journal', () => {
  it('no bonus choice during the story', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.7.0.1' });
    const w = await c.join('Storyteller');
    expect(w.you.mission.choices).toEqual([]);
    const r = await c.act(() => c.send({ t: 'missionPick', k: 1 }), m => m.t === 'err');
    expect(r.msg).toMatch(/story/);
    c.close();
  });

  it('after the story: pick another bonus mission, it starts from 0', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.7.0.2' });
    await c.join('Chooser');
    const y = await c.act(() => srv.admin('mission Chooser r0'), m => m.t === 'you' && m.you.mission.choices?.length === 3);
    const want = y.you.mission.choices[1].title;
    const radio = await c.act(() => c.send({ t: 'missionPick', k: 1 }), m => m.t === 'radio');
    expect(radio.title).toBe(want);
    const you = await c.wait(m => m.t === 'you' && m.you.mission.title === want, 0, 3000);
    expect(you.you.mission.prog).toBe(0);
    expect(you.you.mission.choices.map((q: { now: boolean }) => q.now)).toEqual([false, true, false]);
    c.close();
  });
});
