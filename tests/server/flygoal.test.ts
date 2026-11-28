import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FlyGoalLimiter, FlyGoalResultSchema, createFlyGoalHandler, parseModelReply } from '../../server/flygoal';
import { startServer, type TestServer } from '../helpers';

const KEY = 'sk-test-not-real';
const good = { kind: 'conditionOdor', odor: 'blue' };
const reply = (text: string) => ({ ok: true, json: async () => ({ content: [{ type: 'text', text }] }) }) as unknown as Response;
const mk = (text: string | (() => Promise<Response>), extra: Record<string, unknown> = {}) => {
  const f = vi.fn(typeof text === 'string' ? async () => reply(text) : text);
  return { f, h: createFlyGoalHandler({ fetch: f as unknown as typeof fetch, env: { ANTHROPIC_API_KEY: KEY }, now: () => 1_000_000, ...extra }) };
};
const body = (text: unknown) => JSON.stringify({ text });

describe('fly-goal handler', () => {
  it('404 without a key, no fetch', async () => {
    const f = vi.fn();
    const h = createFlyGoalHandler({ fetch: f as unknown as typeof fetch, env: {} });
    expect((await h('POST', '1.1.1.1', body('find sugar'))).status).toBe(404);
    expect((await createFlyGoalHandler({ fetch: f as unknown as typeof fetch, env: { ANTHROPIC_API_KEY: '  ' } })('POST', 'x', body('a'))).status).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });
  it('valid JSON passes the schema and the request is well formed', async () => {
    const { f, h } = mk('Sure!\n```json\n' + JSON.stringify(good) + '\n```');
    const r = await h('POST', '1.1.1.1', body('learn that blue means food'));
    expect(r.status).toBe(200);
    expect(FlyGoalResultSchema.safeParse(r.body).success).toBe(true);
    expect(r.body).toEqual({ kind: 'conditionOdor', odor: 'blue' });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    const hd = init.headers as Record<string, string>;
    expect(hd['x-api-key']).toBe(KEY); expect(hd['anthropic-version']).toBe('2023-06-01'); expect(hd['content-type']).toBe('application/json');
    const sent = JSON.parse(init.body as string);
    expect(sent.model).toBe('claude-haiku-5-5');
    expect(sent.messages).toHaveLength(1);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(r)).not.toContain(KEY);
  });
  it('model comes from FLY_GOAL_MODEL', async () => {
    const { f, h } = mk(JSON.stringify(good), { env: { ANTHROPIC_API_KEY: KEY, FLY_GOAL_MODEL: 'my-model' } });
    await h('POST', 'a', body('x'));
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string).model).toBe('my-model');
  });
  it('garbage, wrong kind, an injected extra field, non-JSON and failures give {kind:null}', async () => {
    for (const t of ['I cannot do that', '{not json}', '{"kind":"hack"}', '{"kind":null}', '{"kind":"hack","odor":"blue"}',
      JSON.stringify({ ...good, odor: 'rm -rf' }), JSON.stringify({ ...good, explanation_en: 'Blue is a treat' }), JSON.stringify({ ...good, extra: 1 }),
      JSON.stringify({ kind: 5 }), '[1,2]', 'null', '"conditionOdor"', '']) {
      const r = await mk(t).h('POST', 'a', body('hello'));
      expect(r).toEqual({ status: 200, body: { kind: null } });
    }
    expect((await mk(async () => ({ ok: false }) as Response).h('POST', 'a', body('x'))).body).toEqual({ kind: null });
    expect((await mk(async () => { throw new Error('net'); }).h('POST', 'a', body('x'))).body).toEqual({ kind: null });
  });
  it('drops the odour for goals that have none; a bare kind is fine', () => {
    expect(parseModelReply('{"kind":"escape","odor":"blue"}')).toEqual({ kind: 'escape' });
    expect(parseModelReply('{"kind":"free"}')).toEqual({ kind: 'free' });
    expect(parseModelReply('{"kind":"avoidOdor","odor":"orange"}')).toEqual({ kind: 'avoidOdor', odor: 'orange' });
  });
  it('the schema is strict: only kind and odor', () => {
    expect(FlyGoalResultSchema.safeParse({ kind: 'groom' }).success).toBe(true);
    expect(FlyGoalResultSchema.safeParse({ kind: 'groom', explanation_en: 'x' }).success).toBe(false);
    expect(FlyGoalResultSchema.safeParse({ kind: 'nope' }).success).toBe(false);
  });
  it('never logs the sentence or the key, even on failures', async () => {
    const logs: unknown[][] = [];
    const w = vi.spyOn(console, 'warn').mockImplementation((...a) => { logs.push(a); });
    const l = vi.spyOn(console, 'log').mockImplementation((...a) => { logs.push(a); });
    try {
      await mk(async () => ({ ok: false, status: 500 }) as Response).h('POST', 'a', body('my secret sentence'));
      await mk(async () => { throw new Error('boom my secret sentence ' + KEY); }).h('POST', 'a', body('my secret sentence'));
    } finally { w.mockRestore(); l.mockRestore(); }
    expect(logs.length).toBeGreaterThan(0);
    const all = JSON.stringify(logs);
    expect(all).not.toContain('secret sentence'); expect(all).not.toContain(KEY);
  });
  it('input checks: long text 400, big body 413, bad json 400, wrong method 405', async () => {
    const { f, h } = mk(JSON.stringify(good));
    expect((await h('POST', 'a', body('x'.repeat(201)))).status).toBe(400);
    expect((await h('POST', 'a', body(''))).status).toBe(400);
    expect((await h('POST', 'a', body(5))).status).toBe(400);
    expect((await h('POST', 'a', 'nope')).status).toBe(400);
    expect((await h('POST', 'a', body('x'.repeat(2000)))).status).toBe(413);
    expect((await h('PUT', 'a', '')).status).toBe(405);
    expect(f).not.toHaveBeenCalled();
    expect((await h('POST', 'a', body('x'.repeat(200)))).status).toBe(200);
  });
  it('GET probe: 200 {on:true} with a key, {on:false} without, never an error, not rate limited', async () => {
    const { f, h } = mk(JSON.stringify(good));
    for (let i = 0; i < 20; i++) expect(await h('GET', '1.1.1.1', '')).toEqual({ status: 200, body: { on: true } });
    expect((await h('POST', '1.1.1.1', body('x'))).status).toBe(200);
    for (const env of [{}, { ANTHROPIC_API_KEY: '  ' }]) expect(await createFlyGoalHandler({ env })('GET', 'a', '')).toEqual({ status: 200, body: { on: false } });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('10 per minute per address', async () => {
    const { h } = mk(JSON.stringify(good));
    for (let i = 0; i < 10; i++) expect((await h('POST', '9.9.9.9', body('find sugar'))).status).toBe(200);
    const r = await h('POST', '9.9.9.9', body('find sugar'));
    expect(r.status).toBe(429); expect(r.retryAfter).toBeGreaterThan(0);
    expect((await h('POST', '8.8.8.8', body('find sugar'))).status).toBe(200);
  });
  it('100 per day in total, and the window moves on', async () => {
    let t = 0;
    const { h } = mk(JSON.stringify(good), { now: () => t, limiter: new FlyGoalLimiter() });
    for (let i = 0; i < 100; i++) { t += 7000; expect((await h('POST', 'ip' + (i % 50), body('hi'))).status).toBe(200); }
    t += 7000;
    expect((await h('POST', 'fresh', body('hi'))).status).toBe(429);
    t += 86_400_000;
    expect((await h('POST', 'fresh', body('hi'))).status).toBe(200);
  });
  it('times out after 10 s with {kind:null}', async () => {
    vi.useFakeTimers();
    try {
      const { h } = mk(() => new Promise<Response>(() => { /* never answers */ }));
      // the mock ignores the signal, so emulate fetch: reject on abort
      const f = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted')))));
      const h2 = createFlyGoalHandler({ fetch: f as unknown as typeof fetch, env: { ANTHROPIC_API_KEY: KEY } });
      void h;
      const p = h2('POST', 'a', body('x'));
      await vi.advanceTimersByTimeAsync(10_001);
      expect(await p).toEqual({ status: 200, body: { kind: null } });
    } finally { vi.useRealTimers(); }
  });
});

describe('fly-goal route on the real server', () => {
  let off: TestServer, on: TestServer;
  beforeAll(async () => {
    off = await startServer({ ANTHROPIC_API_KEY: '' });
    on = await startServer({ ANTHROPIC_API_KEY: 'sk-test-not-real', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9' });
  });
  afterAll(async () => { await off.stop(); await on.stop(); });
  it('404 when no key is set', async () => {
    const r = await fetch(`http://127.0.0.1:${off.port}/api/fly-goal`, { method: 'POST', body: body('find sugar') });
    expect(r.status).toBe(404);
    const g = await fetch(`http://127.0.0.1:${off.port}/api/fly-goal`);
    expect(g.status).toBe(200); expect(await g.json()).toEqual({ on: false });
  });
  it('with a key: rejects bad input before any network call', async () => {
    const u = `http://127.0.0.1:${on.port}/api/fly-goal`;
    expect(await (await fetch(u, { method: 'GET' })).json()).toEqual({ on: true });
    expect((await fetch(u, { method: 'POST', body: body('x'.repeat(201)) })).status).toBe(400);
    expect((await fetch(u, { method: 'POST', body: body('x'.repeat(3000)) })).status).toBe(413);
    expect((await fetch(u, { method: 'POST', body: '{' })).status).toBe(400);
  });
});
