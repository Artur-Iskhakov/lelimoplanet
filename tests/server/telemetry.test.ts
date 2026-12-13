// 📊 VS-16 slice telemetry: strict zod, rate limit, one row per event, inst_open server-side, retention.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAB_POS } from '../../shared/config';
import { ClientMsgSchema } from '../../shared/schema';
import { parseNeuroBus } from '../../shared/neuro';
import { goalTm, instBucket, labTm, TM_COUNT } from '../../shared/telemetry';
import { learningMethods } from '../../server/world/learning';
import { tmAllowed } from '../../server/guard';
import { Database } from '../../server/store';
import { pruneData } from '../../server/retention';
import { Client, sleep, startServer, type TestServer } from '../helpers';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ok = (m: unknown) => ClientMsgSchema.safeParse(m).success;

describe('tm schema', () => {
  it('accepts allowed k/v only', () => {
    expect(ok({ t: 'tm', k: 'lab_open', v: 0 })).toBe(true);
    expect(ok({ t: 'tm', k: 'lab_open', v: TM_COUNT.lab_open - 1 })).toBe(true);
    expect(ok({ t: 'tm', k: 'neuro_open', v: 1 })).toBe(true);
    expect(ok({ t: 'tm', k: 'neuro_goal', v: 17 })).toBe(true);
  });
  it('rejects strings, unknown k, out-of-range v, extra keys, and client inst_open', () => {
    expect(ok({ t: 'tm', k: 'lab_open', v: 'neuro' })).toBe(false);
    expect(ok({ t: 'tm', k: 'lab_open', v: '1' })).toBe(false);
    expect(ok({ t: 'tm', k: 'neuro_goal', v: 'findFood' })).toBe(false);
    expect(ok({ t: 'tm', k: 'name', v: 1 })).toBe(false);
    expect(ok({ t: 'tm', k: 'inst_open', v: 1 })).toBe(false);
    expect(ok({ t: 'tm', k: 'lab_open', v: TM_COUNT.lab_open })).toBe(false);
    expect(ok({ t: 'tm', k: 'neuro_open', v: 2 })).toBe(false);
    expect(ok({ t: 'tm', k: 'neuro_goal', v: 18 })).toBe(false);
    expect(ok({ t: 'tm', k: 'lab_open', v: 1.5 })).toBe(false);
    expect(ok({ t: 'tm', k: 'lab_open', v: -1 })).toBe(false);
    expect(ok({ t: 'tm', k: 'lab_open', v: 1, text: 'hi' })).toBe(false);
    expect(ok({ t: 'tm', k: 'lab_open' })).toBe(false);
  });
  it('neuroTm on the bus is enum-checked', () => {
    expect(parseNeuroBus({ t: 'neuroTm', k: 'neuro_goal', v: 4 })).toEqual({ t: 'neuroTm', k: 'neuro_goal', v: 4 });
    expect(parseNeuroBus({ t: 'neuroTm', k: 'neuro_goal', v: 'x' })).toBeNull();
    expect(parseNeuroBus({ t: 'neuroTm', k: 'lab_open', v: 0 })).toBeNull();
    expect(parseNeuroBus({ t: 'neuroTm', k: 'inst_open', v: 0 })).toBeNull();
  });
  it('encodings', () => {
    expect(labTm('neuro')).toBe(3);
    expect(goalTm('free', 'helper')).toBe(17);
    expect(goalTm('nope', 'card')).toBe(-1);
    expect([0, 59, 60, 119, 120, 299, 300, 599, 600, 9999].map(instBucket)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('tm rate limit', () => {
  it('1 per second per kind and 100 per session', () => {
    const st = { last: {}, n: 0 };
    expect(tmAllowed(st, 'lab_open', 10_000)).toBe(true);
    expect(tmAllowed(st, 'lab_open', 10_500)).toBe(false);
    expect(tmAllowed(st, 'neuro_goal', 10_500)).toBe(true); // another kind has its own bucket
    expect(tmAllowed(st, 'lab_open', 11_000)).toBe(true);
    let t = 11_000, accepted = 3;
    for (let i = 0; i < 200; i++) { t += 1000; if (tmAllowed(st, 'lab_open', t)) accepted++; }
    expect(accepted).toBe(100);
  });
});

describe('retention covers telemetry rows', () => {
  it('prunes tm kinds older than 90 days, keeps newer', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-tm-'));
    const d = await Database.open(dir);
    const ins = (days: number, kind: string) => d.db.prepare('INSERT INTO metrics (ts, player, kind, value) VALUES (?, ?, ?, 1)').run(new Date(Date.now() - days * 86400_000).toISOString(), 'p', kind);
    for (const k of ['lab_open', 'neuro_open', 'neuro_goal', 'inst_open']) { ins(91, k); ins(5, k); }
    expect(pruneData(d.db, dir).metrics).toBe(4);
    expect(d.db.prepare('SELECT COUNT(*) AS n FROM metrics').get<{ n: number }>()?.n).toBe(4);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('server', () => {
  let srv: TestServer;
  beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3' }); });
  afterAll(async () => { await srv.stop(); });
  const rows = (kind: string) => {
    const d = new (require('node:sqlite').DatabaseSync)(path.join(srv.dir, 'leo.db'), { readOnly: true });
    try { return d.prepare('SELECT player, value, info FROM metrics WHERE kind = ?').all(kind) as { player: string; value: number; info: string | null }[]; } finally { d.close(); }
  };

  it('writes one metric per tm event and drops the rest', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.44.0.1' });
    await c.join('Tmer');
    c.send({ t: 'tm', k: 'lab_open', v: 3 });
    await sleep(1150);
    c.send({ t: 'tm', k: 'lab_open', v: 'neuro' } as any); // refused by zod
    c.send({ t: 'tm', k: 'neuro_goal', v: 5 });
    c.send({ t: 'tm', k: 'neuro_open', v: 1 });
    c.send({ t: 'tm', k: 'neuro_goal', v: 6 }); // same kind < 1 s later: dropped
    await sleep(500);
    expect(rows('lab_open').map(r => r.value)).toEqual([3]);
    expect(rows('neuro_goal').map(r => r.value)).toEqual([5]);
    expect(rows('neuro_open').map(r => r.value)).toEqual([1]); // own bucket: not dropped by neuro_goal
    expect(rows('lab_open')[0].info).toBeNull();
    c.close();
  }, 30_000);

  it('a tm flood leaves stars and state unchanged', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.44.0.3' });
    await c.join('Flooder');
    const before = JSON.stringify(c.you);
    for (let i = 0; i < 150; i++) c.send({ t: 'tm', k: 'neuro_goal', v: i % 18 });
    await c.flush();
    const after = JSON.stringify(c.you);
    expect(c.msgs.some(m => m.t === 'neuro')).toBe(false); // no stars, no neuro answer
    expect(after).toBe(before);
    expect(rows('neuro_goal').filter(r => r.player === 'flooder').length).toBeLessThanOrEqual(1);
    c.close();
  }, 30_000);

  it('inst_open is written server-side, once per player, as a bucket 0 for a quick visit', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.44.0.2' });
    await c.join('Visitor');
    await c.walkTo(LAB_POS.x + 1, LAB_POS.z + 1);
    c.send({ t: 'study', open: true });
    await sleep(400);
    c.send({ t: 'study', open: false });
    await sleep(100);
    c.send({ t: 'study', open: true });
    await sleep(400);
    const r = rows('inst_open').filter(x => x.player === 'visitor');
    expect(r).toHaveLength(1);
    expect(r[0].value).toBe(0);
    expect(r[0].info).toBeNull();
    c.close();
  }, 30_000);
});

describe('inst_open lookup is cached per session', () => {
  it('hasMetric is called at most once however often the Institute opens', () => {
    const calls: string[] = [], written: string[] = [];
    const w: any = { database: { hasMetric: (_p: string, k: string) => { calls.push(k); return false; } }, metric: (_p: unknown, k: string) => written.push(k), atLab: () => true, err() {}, sendYou() {} };
    const p: any = { life: 0, x: LAB_POS.x, z: LAB_POS.z, profile: { name: 'A' }, loginAt: Date.now() };
    for (let i = 0; i < 20; i++) learningMethods.onStudy.call(w, p, true);
    expect(calls).toEqual(['inst_open']);
    expect(written).toEqual(['inst_open']);
  });
});
