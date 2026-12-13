// Test helpers: start a real game server on a free port with a temporary data folder, and talk to it like a browser would.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import WebSocket from 'ws';
import { GAME_VERSION } from '../shared/config';
import { heightAt } from '../shared/terrain';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

export async function freePort(): Promise<number> {
  return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => res(p)); }); s.on('error', rej); });
}

export interface TestServer { port: number; dir: string; proc: ChildProcess; out: string[]; admin(cmd: string): Promise<string>; stop(): Promise<void>; restart(env?: Record<string, string>): Promise<void> }

export async function startServer(env: Record<string, string> = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-test-')), runtime = process.env.LEO_TEST_RUNTIME || 'node'): Promise<TestServer> {
  const port = await freePort();
  const out: string[] = [];
  const launch = async (extra: Record<string, string>) => {
    const proc = spawn(runtime, [path.join(ROOT, 'dist/server.mjs')], {
      env: { ...process.env, PORT: String(port), LEO_DATA: dir, LEO_PASSWORD: 'test', LEO_FIRST_METEOR: '99999', LEO_ERUPT_AT: '99999', LEO_BOSS_AT: '99999', ...env, ...extra },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error('server did not start: ' + out.join(''))), 15_000);
      const on = (d: Buffer) => { out.push(d.toString()); if (out.join('').includes('server is running')) { clearTimeout(t); res(); } };
      proc.stdout!.on('data', on); proc.stderr!.on('data', on);
      proc.on('exit', c => { clearTimeout(t); rej(new Error(`server exited ${c}: ${out.join('')}`)); });
    });
    return proc;
  };
  const s: TestServer = {
    port, dir, out, proc: await launch({}),
    async admin(cmd) {
      const tok = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).adminToken;
      const r = await fetch(`http://127.0.0.1:${port}/admin`, { method: 'POST', headers: { 'x-admin-token': tok }, body: cmd });
      return r.text();
    },
    async stop() {
      if (s.proc.exitCode !== null || s.proc.signalCode !== null) return; // already exited (or killed by a signal)
      await new Promise<void>(res => { s.proc.once('exit', () => res()); s.proc.kill('SIGTERM'); });
    },
    async restart(extra = {}) { await s.stop(); out.length = 0; s.proc = await launch(extra); },
  };
  return s;
}

type Msg = { t: string; [k: string]: any };
export class Client {
  ws!: WebSocket;
  msgs: Msg[] = [];
  you: any = null;
  welcome: any = null;
  tps = 0;
  closed = false;
  pos = { x: 0, y: 0, z: 0 };
  private waiters: { pred: (m: Msg) => boolean; res: (m: Msg) => void }[] = [];

  static async open(port: number, headers: Record<string, string> = {}) {
    const c = new Client();
    c.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    c.ws.on('message', d => {
      const m = JSON.parse(d.toString()) as Msg;
      c.msgs.push(m);
      if (m.t === 'welcome') { c.welcome = m; c.you = m.you; c.pos = { x: m.spawn[0], y: m.spawn[1], z: m.spawn[2] }; }
      if (m.t === 'you') c.you = m.you;
      if (m.t === 'tp') { c.tps++; c.pos = { x: m.x, y: m.y, z: m.z }; }
      for (const w of [...c.waiters]) if (w.pred(m)) { c.waiters.splice(c.waiters.indexOf(w), 1); w.res(m); }
    });
    c.ws.on('close', () => { c.closed = true; });
    await new Promise<void>((res, rej) => { c.ws.on('open', () => res()); c.ws.on('error', rej); });
    return c;
  }
  send(m: unknown) { if (this.ws.readyState === 1) this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  /** Index of the next message; pass it to wait() to only look at messages that arrive after this point. */
  mark() { return this.msgs.length; }
  wait(pred: (m: Msg) => boolean, since = 0, ms = 8000): Promise<Msg> {
    const found = this.msgs.slice(since).find(pred);
    if (found) return Promise.resolve(found);
    // created now, so a timeout points at the test line that waited (not at this timer)
    const err = new Error(`timeout waiting for message (${ms} ms): ${pred.toString().slice(0, 160)}`);
    return new Promise((res, rej) => {
      const w = { pred, res: (m: Msg) => { clearTimeout(t); res(m); } };
      const t = setTimeout(() => { this.waiters.splice(this.waiters.indexOf(w), 1); rej(err); }, ms);
      this.waiters.push(w);
    });
  }
  /** The next message of a type that arrives from now on. */
  next(t: string, ms = 5000) { return this.wait(m => m.t === t, this.mark(), ms); }
  /** Do something, then wait for a matching message caused by it. */
  async act(fn: () => unknown, pred: (m: Msg) => boolean, ms = 8000) { const i = this.mark(); await fn(); return this.wait(pred, i, ms); }
  async join(name: string, pin = '1234', extra: Record<string, unknown> = {}) {
    return this.act(() => this.send({ t: 'join', name, pin, pass: 'test', ver: GAME_VERSION, ...extra }), m => m.t === 'welcome' || m.t === 'err' || m.t === 'kicked');
  }
  /** A round trip (WebSocket ping → pong): resolves once the server has handled every message sent before it,
   *  so their replies are already in `msgs`. Use it instead of a sleep before checking that something did NOT happen. */
  flush(ms = 8000): Promise<void> {
    const err = new Error(`no pong in ${ms} ms`);
    return new Promise((res, rej) => {
      const on = () => { clearTimeout(t); res(); };
      const t = setTimeout(() => { this.ws.off('pong', on); rej(err); }, ms);
      this.ws.once('pong', on);
      this.ws.ping();
    });
  }
  /** Wait until the server has run at least `n` ticks after message index `since`. Game time (World.time) moves only
   *  in ticks, and a busy server runs them late, so a wall-clock sleep says nothing about game time. Every 'snap' follows
   *  at least one tick (a late catch-up batch sends one snap for several), so n snaps ⇒ game time moved ≥ n / TICK_HZ s. */
  ticks(n: number, since = this.mark(), ms = 8000): Promise<Msg> {
    let seen = 0;
    return this.wait(m => m.t === 'snap' && ++seen >= n, since, ms);
  }
  /** Walk to (x, z) in small steps along the ground (gives up after maxSteps). */
  async walkTo(x: number, z: number, stepLen = 0.6, ms = 50, maxSteps = 400) {
    for (let i = 0; i < maxSteps && Math.hypot(x - this.pos.x, z - this.pos.z) > 0.3; i++) {
      const d = Math.hypot(x - this.pos.x, z - this.pos.z), s = Math.min(stepLen, d);
      this.pos.x += (x - this.pos.x) / d * s; this.pos.z += (z - this.pos.z) / d * s;
      this.pos.y = Math.max(heightAt(this.pos.x, this.pos.z), -0.9);
      this.send({ t: 'in', x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: 0, anim: 1 });
      await sleep(ms);
    }
  }
  close() { this.ws.close(); }
}

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
