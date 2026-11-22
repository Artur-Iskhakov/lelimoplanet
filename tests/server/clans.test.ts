// Clans and diplomacy on a real server: found, invite, join, limits, leader rights, war / alliance / peace, persistence.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_REL_COOLDOWN: '2' }); });
afterAll(async () => { await srv.stop(); });

let ip = 1;
async function player(name: string) {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': `10.7.0.${ip++}` });
  await c.join(name);
  return c;
}
const lastClans = (c: Client) => [...c.msgs].reverse().find(m => m.t === 'clans');

describe('clans', () => {
  it('found a clan, invite friends, max 4, leader rights, leaving', async () => {
    const a = await player('Alpha'), b = await player('Bravo'), c = await player('Charlie'), d = await player('Delta'), e = await player('Echo');
    const bad = await a.act(() => a.send({ t: 'clan', act: 'create', name: 'x', tag: 'W' }), m => m.t === 'err');
    expect(bad.msg).toMatch(/Clan name/);
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Star Wolves', tag: 'WOLF', color: 2 }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'WOLF'));
    const taken = await b.act(() => b.send({ t: 'clan', act: 'create', name: 'Other', tag: 'WOLF' }), m => m.t === 'err');
    expect(taken.msg).toMatch(/taken/);
    const wolf = lastClans(a).clans.find((x: any) => x.tag === 'WOLF');
    expect(wolf.leader).toBe('alpha');
    // joining needs an invitation
    const noInv = await b.act(() => b.send({ t: 'clan', act: 'join', clan: wolf.id }), m => m.t === 'err');
    expect(noInv.msg).toMatch(/expired/);
    for (const [x, name] of [[b, 'Bravo'], [c, 'Charlie'], [d, 'Delta']] as const) {
      const offer = await x.act(() => a.send({ t: 'clan', act: 'invite', name }), m => m.t === 'clanOffer');
      expect(offer.kind).toBe('invite');
      await x.act(() => x.send({ t: 'clan', act: 'join', clan: wolf.id }), m => m.t === 'clans' && m.clans.find((y: any) => y.id === wolf.id)?.members.length >= 2);
    }
    const four = await a.wait(m => m.t === 'clans' && m.clans.find((y: any) => y.id === wolf.id)?.members.length === 4, 0, 5000); // a gets the update a moment after the joiner
    expect(four.clans.find((x: any) => x.id === wolf.id).members).toEqual(['alpha', 'bravo', 'charlie', 'delta']);
    const full = await a.act(() => a.send({ t: 'clan', act: 'invite', name: 'Echo' }), m => m.t === 'err');
    expect(full.msg).toMatch(/at most 4/);
    // only the leader can remove players
    const notLeader = await b.act(() => b.send({ t: 'clan', act: 'kick', name: 'charlie' }), m => m.t === 'err');
    expect(notLeader.msg).toMatch(/leader/);
    await a.act(() => a.send({ t: 'clan', act: 'kick', name: 'delta' }), m => m.t === 'clans' && m.clans.find((y: any) => y.id === wolf.id)?.members.length === 3);
    // the leader leaves → the next member leads
    await b.act(() => a.send({ t: 'clan', act: 'leave' }), m => m.t === 'clans' && m.clans.find((y: any) => y.id === wolf.id)?.leader === 'bravo');
    // the board shows clan ids
    const board = await e.wait(m => m.t === 'board' && m.rows.some((r: any[]) => r[0] === 'Bravo' && r[4] === wolf.id), e.mark(), 5000);
    expect(board.rows.find((r: any[]) => r[0] === 'Echo')[4]).toBe(0);
    for (const x of [a, b, c, d, e]) x.close();
  });

  it('war, alliance and peace between clans; allies never hurt each other', async () => {
    const x = await player('Xeno'), y = await player('Yuki'), z = await player('Zed');
    await x.act(() => x.send({ t: 'clan', act: 'create', name: 'Red Comets', tag: 'RED' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'RED'));
    await y.act(() => y.send({ t: 'clan', act: 'create', name: 'Blue Moons', tag: 'BLUE' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'BLUE'));
    const cl = lastClans(y).clans, red = cl.find((c: any) => c.tag === 'RED'), blue = cl.find((c: any) => c.tag === 'BLUE');
    // only leaders change relations
    await z.act(() => x.send({ t: 'clan', act: 'invite', name: 'Zed' }), m => m.t === 'clanOffer');
    await z.act(() => z.send({ t: 'clan', act: 'join', clan: red.id }), m => m.t === 'clans' && m.clans.find((c: any) => c.id === red.id).members.length === 2);
    const nope = await z.act(() => z.send({ t: 'clan', act: 'rel', clan: blue.id, rel: 'war' }), m => m.t === 'err');
    expect(nope.msg).toMatch(/leader/);
    // war is one-sided
    await y.act(() => x.send({ t: 'clan', act: 'rel', clan: blue.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war'));
    // too soon to change again (cooldown is 2 s in this test)
    const soon = await x.act(() => x.send({ t: 'clan', act: 'rel', clan: blue.id, rel: 'neutral' }), m => m.t === 'err');
    expect(soon.msg).toMatch(/Wait/);
    await sleep(2200);
    // peace needs the other side to agree
    const offer = await y.act(() => x.send({ t: 'clan', act: 'rel', clan: blue.id, rel: 'neutral' }), m => m.t === 'clanOffer');
    expect(offer.kind).toBe('peace');
    await y.act(() => y.send({ t: 'clan', act: 'answer', clan: red.id, yes: true }), m => m.t === 'clans' && !m.rels.length);
    await sleep(2200);
    // alliance: proposal + yes
    await y.act(() => x.send({ t: 'clan', act: 'rel', clan: blue.id, rel: 'ally' }), m => m.t === 'clanOffer' && m.kind === 'ally');
    await x.act(() => y.send({ t: 'clan', act: 'answer', clan: red.id, yes: true }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'ally'));
    // allies in Battle Mode can't zap each other
    await x.walkTo(36, 4); await y.walkTo(40, 4);
    await x.act(() => x.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    await y.act(() => y.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    await x.act(() => x.send({ t: 'zap', yaw: Math.atan2(y.pos.x - x.pos.x, y.pos.z - x.pos.z) }), m => m.t === 'zap' && m.id === x.welcome.id);
    const hearts = [...y.msgs].reverse().find(m => m.t === 'you').you.hearts;
    await sleep(300);
    expect([...y.msgs].reverse().find(m => m.t === 'you').you.hearts).toBe(hearts);
    // clans survive a server restart
    for (const c of [x, y, z]) c.close();
    await srv.restart({ LEO_REL_COOLDOWN: '2' });
    const again = await player('Xeno');
    const saved = await again.wait(m => m.t === 'clans');
    expect(saved.clans.find((c: any) => c.tag === 'RED').members).toEqual(['xeno', 'zed']);
    expect(saved.rels.some((r: any[]) => r[2] === 'ally')).toBe(true);
    again.close();
  });
});


describe('clan roles', () => {
  it('the leader gives roles; a Defender gets +2 hearts; roles change only every 10 minutes', async () => {
    const a = await player('Rolf'), b = await player('Rhea');
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Role Players', tag: 'ROLE' }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'ROLE'));
    const cl = lastClans(a).clans.find((x: any) => x.tag === 'ROLE');
    await b.act(() => a.send({ t: 'clan', act: 'invite', name: 'Rhea' }), m => m.t === 'clanOffer');
    await b.act(() => b.send({ t: 'clan', act: 'join', clan: cl.id }), m => m.t === 'clans' && m.clans.find((x: any) => x.id === cl.id)?.members.length === 2);
    const notLeader = await b.act(() => b.send({ t: 'clan', act: 'role', name: 'rolf', role: 'scientist' }), m => m.t === 'err');
    expect(notLeader.msg).toMatch(/leader/);
    const before = b.you.maxHearts;
    const y = await b.act(() => a.send({ t: 'clan', act: 'role', name: 'rhea', role: 'defender' }), m => m.t === 'you' && m.you.maxHearts === before + 2);
    expect(y.you.maxHearts).toBe(before + 2);
    const withRole = await a.wait(m => m.t === 'clans' && m.clans.find((x: any) => x.id === cl.id)?.roles?.rhea === 'defender', 0, 5000);
    expect(withRole).toBeTruthy();
    const soon = await a.act(() => a.send({ t: 'clan', act: 'role', name: 'rhea', role: 'engineer' }), m => m.t === 'err');
    expect(soon.msg).toMatch(/Wait/);
    // leaving the clan drops the role and the extra hearts
    const left = await b.act(() => b.send({ t: 'clan', act: 'leave' }), m => m.t === 'you' && m.you.maxHearts === before);
    expect(left.you.hearts).toBeLessThanOrEqual(before);
    const gone = await a.wait(m => m.t === 'clans' && m.clans.find((x: any) => x.id === cl.id)?.members.length === 1, 0, 5000);
    expect(gone.clans.find((x: any) => x.id === cl.id).roles?.rhea).toBeUndefined();
    a.close(); b.close();
  }, 30_000);
});
