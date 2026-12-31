// Protection against guessing passwords / PINs and against join floods.
// Friends come through a tunnel, so the real address is in a header set by the tunnel:
//  - Cloudflare quick tunnel (default): CF-Connecting-IP (Cloudflare overwrites it, so it can't be faked);
//  - Tailscale Funnel (LEO_PROXY=tailscale, set by the start script): the LAST X-Forwarded-For entry is the one
//    tailscaled added (it drops what the visitor sent), and a CF-Connecting-IP sent by a visitor is ignored.
//  - Fly.io (LEO_PROXY=fly, set in fly.toml): Fly's edge proxy sets Fly-Client-IP itself; a CF-Connecting-IP
//    sent by a visitor is ignored (the domain is DNS-only, Cloudflare does not proxy it).
import type { IncomingMessage } from 'node:http';
import { TM_MAX_PER_SESSION, TM_MIN_GAP_MS } from '../shared/telemetry';
import { SHORE_PER_SEC } from '../shared/shore';

const one = (h: string | string[] | undefined) => (Array.isArray(h) ? h[h.length - 1] : h);

export function clientIp(req: IncomingMessage): string {
  let v: string | undefined;
  const proxy = process.env.LEO_PROXY;
  if (proxy === 'tailscale') v = one(req.headers['x-forwarded-for'])?.split(',').pop()?.trim();
  else if (proxy === 'fly') v = one(req.headers['fly-client-ip']);
  else v = one(req.headers['cf-connecting-ip']);
  return (v && v.length < 64 ? v : req.socket.remoteAddress) || 'unknown';
}

/** True when the request came through a tunnel (never treat it as this Mac). */
export function viaTunnel(req: IncomingMessage): boolean {
  const h = req.headers;
  return !!(h['cf-connecting-ip'] || h['cf-ray'] || h['x-forwarded-for'] || h['x-forwarded-host'] || h['tailscale-funnel-request'] || h['fly-client-ip'] || h['fly-forwarded-port'] || h.forwarded);
}

interface Bucket { times: number[]; blockedUntil: number }

class Limiter {
  private m = new Map<string, Bucket>();
  constructor(private max: number, private windowMs: number, private blockMs: number) {}
  blocked(key: string, now = Date.now()) { const b = this.m.get(key); return b ? b.blockedUntil > now : false; }
  hit(key: string, now = Date.now()) {
    let b = this.m.get(key);
    if (!b) { b = { times: [], blockedUntil: 0 }; this.m.set(key, b); }
    b.times = b.times.filter(t => now - t < this.windowMs);
    b.times.push(now);
    if (b.times.length >= this.max) { b.blockedUntil = now + this.blockMs; b.times = []; }
  }
  /** Count without blocking (for quotas). */
  count(key: string, now = Date.now()) { const b = this.m.get(key); return b ? b.times.filter(t => now - t < this.windowMs).length : 0; }
  clear(key: string) { this.m.delete(key); }
  sweep(now = Date.now()) { for (const [k, b] of this.m) if (b.blockedUntil < now && b.times.every(t => now - t > this.windowMs)) this.m.delete(k); }
}

export class Guard {
  /** 5 wrong room passwords in 10 min → that address waits 10 min. */
  private pass = new Limiter(5, 600_000, 600_000);
  /** 5 wrong PINs for one name from one address → 5 min for that name from that address (the owner elsewhere can still log in). */
  private pinName = new Limiter(5, 600_000, 300_000);
  /** 15 wrong PINs from one address in an hour → 30 min block. */
  private pinIp = new Limiter(15, 3600_000, 1800_000);
  /** New players: 10 per address per hour (a playtest: six children behind one home address), 20 in total per hour. */
  private regIp = new Limiter(1e9, 3600_000, 0);
  private regAll = new Limiter(1e9, 3600_000, 0);
  /** "Delete my player" (VS-19): 3 tries per address AND name per hour, right or wrong; the 3rd closes it for an hour. */
  private del = new Limiter(3, 3600_000, 3600_000);
  /** ...and a looser cap per address as a backstop (many names from one network): 10 per hour. */
  private delIp = new Limiter(10, 3600_000, 3600_000);
  newPlayersLocked = false;

  constructor() { setInterval(() => { for (const l of [this.pass, this.pinName, this.pinIp, this.regIp, this.regAll, this.del, this.delIp]) l.sweep(); }, 60_000).unref(); }

  passwordBlocked(ip: string) { return this.pass.blocked(ip) ? 'Too many wrong passwords. Wait 10 minutes.' : null; }
  passwordWrong(ip: string) { this.pass.hit(ip); }
  pinBlocked(ip: string, name: string) {
    if (this.pinIp.blocked(ip)) return 'Too many wrong PINs. Wait 30 minutes.';
    if (this.pinName.blocked(ip + '|' + name)) return 'Too many wrong PINs for this name. Wait 5 minutes.';
    return null;
  }
  pinWrong(ip: string, name: string) { this.pinName.hit(ip + '|' + name); this.pinIp.hit(ip); }
  pinOk(ip: string, name: string) { this.pinName.clear(ip + '|' + name); }
  /** Can this address create a new player now? Returns an error text or null. */
  canRegister(ip: string) {
    if (this.newPlayersLocked) return 'New players are paused by the host. Ask them to open it.';
    if (this.regIp.count(ip) >= 10) return 'Too many new players from your network. Try again later.';
    if (this.regAll.count('all') >= 20) return 'Too many new players right now. Try again later.';
    return null;
  }
  deleteBlocked(ip: string, name: string) { return this.del.blocked(ip + '|' + name) || this.delIp.blocked(ip) ? 'Too many tries. Please wait an hour.' : null; }
  deleteTry(ip: string, name: string) { this.del.hit(ip + '|' + name); this.delIp.hit(ip); }
  registered(ip: string) { this.regIp.hit(ip); this.regAll.hit('all'); }
}

/** 📊 `tm` telemetry limit per session: at most 1 per second for each kind and 100 in all; extra messages are dropped without an answer. */
export interface TmState { last: Record<string, number>; n: number }
export function tmAllowed(st: TmState, kind: string, now = Date.now()): boolean {
  if (st.n >= TM_MAX_PER_SESSION || now - (st.last[kind] ?? -Infinity) < TM_MIN_GAP_MS) return false;
  st.last[kind] = now; st.n++;
  return true;
}

/** 🐚 `shore` messages (and, with a guard of their own, 🌗 `pearl` messages): at most SHORE_PER_SEC handled per player in any one second (on top of the connection's cap); the rest are dropped without an answer. */
export interface ShoreGuard { times: number[] }
export function shoreAllowed(st: ShoreGuard, now = Date.now()): boolean {
  st.times = st.times.filter(t => now - t < 1000);
  if (st.times.length >= SHORE_PER_SEC) return false;
  st.times.push(now);
  return true;
}
