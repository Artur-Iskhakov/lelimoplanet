import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { GAME_VERSION, MAX_PLAYERS_PER_ROOM, SUIT_COLORS, VISOR_COLORS } from '../shared/config';
import { speciesOk } from '../shared/species';
import type { ServerMsg } from '../shared/protocol';
import { parseClientMsg, type ValidClientMsg } from '../shared/schema';
import { Database, Store, WorldSave, type Profile } from './store';
import { World, newPlayer, type Player } from './room';
import { Guard, clientIp, tmAllowed, viaTunnel } from './guard';
import { log } from './log';
import { exportPlayer } from './export';
import { forgetInactive, forgetPlayer, runAdmin, type AdminCtx } from './admin';
import { createFlyGoalHandler, serveFlyGoal } from './flygoal';
import { Watchdog, fileBudget, startStallWorker, watchdogEnv } from './watchdog';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const CLIENT_DIR = path.join(ROOT, 'dist', 'client');
const DATA_DIR = process.env.LEO_DATA || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_SOCKETS = 40, MAX_SOCKETS_PER_IP = 8, JOIN_TIMEOUT_MS = 10_000, MSGS_PER_SEC = 60;
const SESSION_TTL_MS = 2 * 3600_000;
/** LEO_OPEN=1: anyone with the link can play, no room password (the public server). PIN still protects each player. */
const OPEN = process.env.LEO_OPEN === '1';
/** commit the server was built from (set by the Docker build); shown on /health so a deploy can check itself */
const BUILD = process.env.LEO_BUILD || 'dev';

fs.mkdirSync(DATA_DIR, { recursive: true });
log.init(DATA_DIR);

// Only one server at a time: if the port is busy, another Leo Planet is already running — stop BEFORE touching the saves.
await new Promise<void>(resolve => {
  const probe = net.createServer();
  probe.once('error', (e: NodeJS.ErrnoException) => {
    if (e.code === 'EADDRINUSE') { log.error(`Leo Planet is already running (port ${PORT} is busy). Close the other Terminal window first.`); process.exit(1); }
    resolve();
  });
  probe.listen(PORT, HOST, () => probe.close(() => resolve()));
});


// ---------- config: room password + admin token ----------
const cfgFile = path.join(DATA_DIR, 'config.json');
const cfg: { password: string; adminToken?: string; newPlayersLocked?: boolean } = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : { password: '' };
const WORDS = ['comet', 'rocket', 'nova', 'orbit', 'crystal', 'meteor', 'galaxy', 'lunar', 'solar', 'pixel', 'turbo', 'zap', 'quasar', 'nebula', 'photon', 'plasma', 'astro', 'cosmic', 'gravity', 'ion', 'laser', 'magnet', 'neutron', 'pulsar'];
export function newPassword() {
  const pick = () => WORDS[crypto.randomInt(WORDS.length)];
  return `${pick()}-${pick()}-${pick()}-${crypto.randomInt(100, 1000)}`; // ~12 million combinations
}
// old short passwords (word-word-NN) were too easy to guess: replace them (the link is printed fresh on every start anyway)
if (!cfg.password || /^[a-z]+-[a-z]+-\d{2}$/.test(cfg.password)) cfg.password = newPassword();
cfg.adminToken ||= crypto.randomBytes(24).toString('hex');
let filePassword = cfg.password; // what config.json holds; a LEO_PASSWORD from the environment is never written to disk
const saveCfg = () => { // write a copy, then swap: a crash in the middle never leaves half a config
  fs.writeFileSync(cfgFile + '.tmp', JSON.stringify({ ...cfg, password: filePassword }, null, 2), { mode: 0o600 });
  fs.renameSync(cfgFile + '.tmp', cfgFile);
};
saveCfg();
if (process.env.LEO_PASSWORD) cfg.password = process.env.LEO_PASSWORD;

// ---------- storage ----------
// one-time restore: a copy of leo.db put at <data>/restore.db (e.g. the Mac's saves uploaded to the Fly volume) replaces
// the current save on the next start; the current save is kept in backups/ first. Anything that is not SQLite is refused.
{
  const restore = path.join(DATA_DIR, 'restore.db'), live = path.join(DATA_DIR, 'leo.db');
  if (fs.existsSync(restore)) {
    const head = Buffer.alloc(16);
    const fd = fs.openSync(restore, 'r'); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd);
    if (head.toString('latin1') !== 'SQLite format 3\0') {
      fs.renameSync(restore, restore + '.rejected');
      log.error('[restore] restore.db is not a SQLite database, left as restore.db.rejected');
    } else {
      fs.mkdirSync(path.join(DATA_DIR, 'backups'), { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      if (fs.existsSync(live)) fs.renameSync(live, path.join(DATA_DIR, 'backups', `before-restore-${stamp}.db`));
      for (const ext of ['-wal', '-shm', '-journal']) if (fs.existsSync(live + ext)) fs.renameSync(live + ext, path.join(DATA_DIR, 'backups', `before-restore-${stamp}.db${ext}`));
      fs.renameSync(restore, live);
      log.info('[restore] restore.db is now the live save (the old one is in backups/)');
    }
  }
}
let database: Database;
try { database = await Database.open(DATA_DIR); }
catch (e) { log.error('Cannot open the saved game:', e); process.exit(1); }
const store = new Store(database);
const online = new Map<string, Player>();
store.online = () => [...online.values()].map(p => p.profile);
const worldSave = new WorldSave(database);
const world = new World(store, n => online.get(n.toLowerCase()), worldSave);
world.database = database;
const guard = new Guard();
guard.newPlayersLocked = cfg.newPlayersLocked === true; // `newplayers off` stays off after a restart or a deploy (BACKLOG E9)
const flyGoal = createFlyGoalHandler();
const sessions = new Map<string, { name: string; exp: number }>();

// ---------- http: static files + local admin ----------
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
};
const adminCtx: AdminCtx = {
  world, store, guard, online, database, sessions,
  password: () => cfg.password,
  rotatePassword: () => { cfg.password = filePassword = newPassword(); saveCfg(); for (const s of sessions.keys()) sessions.delete(s); return cfg.password; },
  lockNewPlayers: locked => { guard.newPlayersLocked = locked; cfg.newPlayersLocked = locked; saveCfg(); },
  kick: (p, why, detach, deleted) => { if (detach) for (const x of conns) if (x.player === p) x.player = null; /* forget: in-flight messages must not write under that name */ send(p.ws, { t: 'kicked', msg: why, ...(deleted ? { deleted: true } : {}) }); p.ws.close(); },
};

// Players who stopped playing: OFF unless the host sets LEO_INACTIVE_MONTHS (Q-S4, Artur decides). At start and once a day.
// Before switching it on, change the "For grown-ups" page (client/src/ui/grownups.tsx): it says players are not removed automatically.
const INACTIVE_MONTHS = Number(process.env.LEO_INACTIVE_MONTHS || 0);
if (INACTIVE_MONTHS) {
  const run = () => { try { forgetInactive(adminCtx, INACTIVE_MONTHS); } catch (e) { log.error('[inactive] failed', e); } };
  setTimeout(run, Number(process.env.LEO_INACTIVE_FIRST_MS || 60_000)).unref(); setInterval(run, 86400_000).unref();
}

const server = http.createServer((req, res) => {
  let url: URL, rel: string;
  try { url = new URL(req.url || '/', 'http://x'); rel = decodeURIComponent(url.pathname); }
  catch { res.writeHead(400).end(); return; }
  // host console: only from this Mac (never through the tunnel), with the secret token from data/config.json
  if (rel === '/admin') {
    const local = !viaTunnel(req) && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
    const tok = String(req.headers['x-admin-token'] || '');
    const ok = local && tok.length === cfg.adminToken!.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(cfg.adminToken!));
    if (!ok || req.method !== 'POST') { res.writeHead(403).end(); return; }
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', () => { const out = runAdmin(adminCtx, body.trim()); res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(out + '\n'); });
    return;
  }
  // health + public info: the deploy waits for 0 players and checks the build; the login screen hides the password field when open
  if (rel === '/health' || rel === '/api/info') {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    // /health also shows how the server is doing (numbers only, no names, no secrets): uptime, memory, last minute's
    // tick lag and the sizes of the in-memory collections, so a slow leak is visible before players notice it
    const info: Record<string, unknown> = { ok: true, version: GAME_VERSION, build: BUILD, online: online.size, open: OPEN };
    if (rel === '/health') Object.assign(info, {
      uptime: Math.round(process.uptime()), memMB: Math.round(process.memoryUsage().rss / 1048576), lag: world.lag,
      counts: { ...world.counts(), conns: conns.size, sessions: sessions.size },
    });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      .end(JSON.stringify(info));
    return;
  }
  // Neuro Lab: optional text -> goal helper (404 unless ANTHROPIC_API_KEY is set)
  if (rel === '/api/fly-goal') { serveFlyGoal(flyGoal, req, res, clientIp(req)); return; }
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(CLIENT_DIR, rel));
  if (!file.startsWith(CLIENT_DIR + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': /-[A-Za-z0-9_-]{8}\.(js|css|woff2?|ttf)$/.test(rel) ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    res.end(data);
  });
});

// ---------- websocket ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 3 } } });
let nextId = 1;
const NAME_RE = /^[A-Za-z0-9_ -]{2,16}$/;
interface Conn { ws: WebSocket; ip: string; missed: number; msgs: number; player: Player | null; joining: boolean; wrongPass: number; deleting?: boolean }
const conns = new Set<Conn>();
const perIp = new Map<string, number>();
const send = (ws: WebSocket, m: ServerMsg) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

// one shared timer: reset message counters, ping, drop dead connections
setInterval(() => { for (const c of conns) c.msgs = 0; }, 1000).unref();
setInterval(() => {
  for (const c of conns) {
    if (c.missed >= 3) { c.ws.terminate(); continue; } // ~30 s without any sign of life
    c.missed++;
    try { c.ws.ping(); } catch { /* closed */ }
  }
  const now = Date.now();
  for (const [k, s] of sessions) if (s.exp < now) sessions.delete(k);
}, 10_000).unref();

wss.on('connection', (ws: WebSocket, req) => {
  const ip = clientIp(req);
  if (conns.size >= MAX_SOCKETS || (perIp.get(ip) ?? 0) >= MAX_SOCKETS_PER_IP) { ws.close(1013, 'busy'); return; }
  const c: Conn = { ws, ip, missed: 0, msgs: 0, player: null, joining: false, wrongPass: 0 };
  conns.add(c); perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
  const joinTimer = setTimeout(() => { if (!c.player) ws.close(4000, 'join timeout'); }, JOIN_TIMEOUT_MS);
  const fail = (msg: string) => { send(ws, { t: 'err', msg }); ws.close(); };
  ws.on('pong', () => { c.missed = 0; });
  ws.on('message', () => { c.missed = 0; }); // any message also proves the connection is alive

  ws.on('message', (raw) => {
    if (++c.msgs > MSGS_PER_SEC) return; // flood guard
    const m = parseClientMsg(raw.toString());
    if (!m) return; // anything malformed or out of range is ignored
    if (!c.player) {
      if (m.t !== 'join' || c.joining) return;
      c.joining = true;
      handleJoin(c, m).catch(e => { log.error('[join]', e); fail('Server error. Try again.'); }).finally(() => { c.joining = false; clearTimeout(joinTimer); });
      return;
    }
    if (m.t === 'deleteMe') { handleDelete(c, c.player, m).catch(e => { log.error('[delete]', e); send(ws, { t: 'deleteResult', ok: false, msg: 'Server error. Try again.' }); }); return; }
    if (m.t === 'exportMe') { handleExport(c, c.player, m.pin).catch(e => { log.error('[export]', e); send(ws, { t: 'exportResult', ok: false, msg: 'Server error. Try again.' }); }); return; }
    try { route(c.player, m); }
    catch (e) { log.error('[error] message', m.t, e); }
  });

  ws.on('close', () => {
    clearTimeout(joinTimer);
    conns.delete(c);
    const n = (perIp.get(ip) ?? 1) - 1; if (n > 0) perIp.set(ip, n); else perIp.delete(ip);
    const p = c.player;
    if (p && online.get(p.profile.name.toLowerCase()) === p) {
      online.delete(p.profile.name.toLowerCase());
      world.remove(p);
      log.info(`[leave] (${world.players.size} online)`);
    }
  });
  ws.on('error', () => {});

  /** VS-19: the player deletes their own data. Same scrypt check as login, then the SAME `forget` as the host console. Never logs the name or PIN. */
  async function handleDelete(c: Conn, p: Player, m: Extract<ValidClientMsg, { t: 'deleteMe' }>) {
    const reply = (ok: boolean, msg: string) => send(ws, { t: 'deleteResult', ok, msg });
    if (c.deleting) return; // one at a time: a second message while the first runs is dropped
    c.deleting = true;
    try {
      if (p.little) return reply(false, 'Ask a grown-up to do this.');
      const key = p.profile.name.toLowerCase();
      const block = guard.deleteBlocked(ip, key); if (block) return reply(false, block);
      guard.deleteTry(ip, key);
      if (p.profile.pinReset) return reply(false, 'Your PIN was reset. Log in again with your new PIN first.');
      if (!(await store.verifyPin(key, m.pin))) return reply(false, 'Wrong PIN. Nothing was deleted.');
      if (c.player !== p || online.get(key) !== p) return; // left or replaced while we were checking
      try { forgetPlayer(adminCtx, key, 'Your player was deleted. Everything is gone.', true); }
      catch (e) { log.error('[delete] forget failed', e); return reply(false, 'Something went wrong. Please try again.'); }
      reply(true, 'Your player was deleted.'); // best effort: the player's connection was closed by the kick above; the client acts on `kicked.deleted`
    } finally { c.deleting = false; }
  }

  /** 📦 the player's own data as JSON. The PIN is checked again: an open tab is not enough to read a child's answers. Never logs the name. */
  async function handleExport(c: Conn, p: Player, pin: string) {
    const reply = (ok: boolean, msg: string, data?: unknown) => send(ws, { t: 'exportResult', ok, msg, ...(data ? { data } : {}) });
    if (p.little) return reply(false, 'Ask a grown-up to do this.');
    const key = p.profile.name.toLowerCase();
    const block = guard.exportBlocked(ip, key); if (block) return reply(false, block);
    guard.exportTry(ip, key);
    if (p.profile.pinReset) return reply(false, 'Your PIN was reset. Log in again with your new PIN first.');
    if (!(await store.verifyPin(key, pin))) return reply(false, 'Wrong PIN. Try again.');
    if (c.player !== p || online.get(key) !== p) return; // left, replaced or deleted while we were checking
    reply(true, '', exportPlayer(database, worldSave.data, p.profile, store.all()));
    log.event('[export] done');
  }

  async function handleJoin(c: Conn, m: Extract<ValidClientMsg, { t: 'join' }>) {
    if (m.ver !== GAME_VERSION) return fail('Game was updated — please refresh the page.');
    if (!OPEN) {
      const pb = guard.passwordBlocked(ip); if (pb) return fail(pb);
      const a = crypto.createHash('sha256').update(m.pass).digest(), b = crypto.createHash('sha256').update(cfg.password).digest();
      if (!crypto.timingSafeEqual(a, b)) { guard.passwordWrong(ip); log.event('[auth] wrong password'); return fail('Wrong room password.'); }
    }
    const name = m.name.trim();
    if (!NAME_RE.test(name)) return fail('Name: 2–16 letters, numbers, spaces, - or _.');
    const key = name.toLowerCase();
    let prof: Profile;
    // fast re-join after a lost connection: session token instead of the PIN
    const sess = m.token ? sessions.get(m.token) : undefined;
    if (sess && sess.name === key && sess.exp > Date.now() && store.get(key) && !store.get(key)!.banned) {
      prof = store.get(key)!;
    } else {
      if (!/^\d{4,6}$/.test(m.pin ?? '')) return fail(m.token ? 'Please log in again.' : 'PIN must be 4–6 digits.');
      const pinBlock = guard.pinBlocked(ip, key); if (pinBlock) return fail(pinBlock);
      if (!online.has(key) && world.players.size >= MAX_PLAYERS_PER_ROOM) return fail(`The planet is full (${MAX_PLAYERS_PER_ROOM} players).`);
      const r = await store.login(name, m.pin!, () => guard.canRegister(ip));
      if (typeof r === 'string') {
        if (r.startsWith('Wrong PIN')) { guard.pinWrong(ip, key); log.event('[auth] wrong PIN'); }
        return fail(r);
      }
      guard.pinOk(ip, key);
      if (r.created) { guard.registered(ip); log.info(`[new] player created (${store.count()} saved)`); }
      prof = r.p;
    }
    if (ws.readyState !== 1) return; // left while we were checking the PIN
    // the same name is already playing (old tab, dead connection): the new login takes over
    const old = online.get(key);
    if (old) { adminCtx.kick(old, 'You joined from another window.'); online.delete(key); world.remove(old); }
    if (world.players.size >= MAX_PLAYERS_PER_ROOM) return fail(`The planet is full (${MAX_PLAYERS_PER_ROOM} players).`);
    if (Number.isInteger(m.suit) && m.suit! < SUIT_COLORS.length) prof.look.suit = m.suit!;
    if (Number.isInteger(m.visor) && m.visor! < VISOR_COLORS.length) prof.look.visor = m.visor!;
    if (speciesOk(m.species)) prof.look.species = m.species;
    prof.lastSeen = new Date().toISOString(); // also for a quick re-join without the PIN: the inactive rule counts from here
    store.markDirty(key);
    for (const [k, s] of sessions) if (s.name === key) sessions.delete(k); // one session per name
    const token = crypto.randomBytes(24).toString('base64url');
    sessions.set(token, { name: key, exp: Date.now() + SESSION_TTL_MS });
    const player = newPlayer(nextId++, ws, prof, ip);
    c.player = player;
    online.set(key, player);
    world.add(player, token);
    if (m.little) world.littleStart(player); // 🧸 little astronaut: straight to Toy Moon, games from a tap menu
    log.info(`[join] (${world.players.size} online)`);
  }
});

function route(p: Player, m: ValidClientMsg) {
  const w = world;
  switch (m.t) {
    case 'in': w.onInput(p, m.x, m.y, m.z, m.yaw, m.anim); break;
    case 'zap': w.onZap(p, m.yaw); break;
    case 'buy': w.onBuy(p, m.id as any); break;
    case 'upgrade': w.onUpgrade(p, m.id as any); break;
    case 'sellback': w.onSellBack(p, m.id as any); break;
    case 'vault': w.onVault(p, m.op, m.amount); break;
    case 'battle': w.onBattle(p, m.on); break;
    case 'ability': w.onAbility(p, m.a, m.yaw); break;
    case 'offer': w.onOffer(p, m.to, m.id as any, m.price); break;
    case 'offerReply': w.onOfferReply(p, m.accept, m.offer, m.price); break;
    case 'emote': w.onEmote(p); break;
    case 'revive': w.onRevive(p, m.id); break;
    case 'ride': w.onRide(p, m.id); break;
    case 'crew': w.onCrew(p, m.npc, m.act, m.id as any); break;
    case 'build': w.onBuild(p, m.m as any, m.x, m.z, m.rot); break;
    case 'demolish': w.onDemolish(p, m.id); break;
    case 'super': w.onSuper(p); break;
    case 'say': w.onSay(p, m.k); break;
    case 'give': w.onGive(p, m.to, m.amount); break;
    case 'study': w.onStudy(p, m.open); if (m.open && p.studying) w.event(p, 'study'); break;
    case 'learnLevel': w.onLearnLevel(p, m.level); break;
    case 'missionPick': w.onMissionPick(p, m.k); break;
    case 'research': w.onResearch(p, m.node); break;
    case 'task': w.onTaskRequest(p, m.topic as any, m.mode, m.diff); break;
    case 'pick': w.onPick(p, m.tid); break;
    case 'answer': w.onAnswer(p, m.tid, m.resp, m.hint); break;
    case 'hint': w.onHint(p, m.tid); break;
    case 'library': w.onLibrary(p); break;
    case 'clan': w.onClan(p, m as any); break;
    case 'repair': w.onRepair(p, m.id); break;
    case 'gym': w.onGym(p, m.id); break;
    case 'tune': w.onTune(p, m.id); break;
    case 'mk': w.onMk(p, m.topic as any); break;
    case 'callReply': w.onCall(p, m.id, m.accept); break;
    case 'gearTune': w.onGearTune(p, m.id as any); break;
    case 'progress': w.onProgress(p, m); break;
    case 'tm': if (tmAllowed(p.tm ??= { last: {}, n: 0 }, m.k)) w.metric(p, m.k, m.v); break; // 📊 numbers only; never stars, never NEURO_KINDS
    case 'feedback': if (Date.now() - (p.lastFeedbackAt ?? 0) > 5000) { p.lastFeedbackAt = Date.now(); w.metric(p, 'feedback', m.face, p.little ? undefined : m.text.replace(/[\x00-\x1f\x7f]+/g, ' ').slice(0, 300)); } break;
    case 'toy': w.onToyMoon(p, m); break;
    case 'fly': w.onFly(p); break;
    case 'reinforce': w.onReinforce(p, m.id); break;
    case 'collect': w.onCollect(p, m.id); break;
    case 'fund': w.onFund(p, m.amount); break;
    case 'siegeEarly': w.onSiegeEarly(p); break;
    case 'ping': w.onPing(p, m.x, m.z); break;
    case 'arcade': w.onArcade(p, m.act, m.a); break;
    case 'neuro': w.onNeuro(p, m.kind, m.ts); break;
    case 'flypet': w.onFlyPet(p, m); break;
  }
}

server.listen(PORT, HOST, () => {
  log.info('');
  log.info('  🪐  LEO PLANET server is running');
  log.info(`  Local:          http://localhost:${PORT}`);
  log.info(OPEN ? '  Room:           open (no password)' : `  Room password:  ${cfg.password}`);
  log.info(`  Players saved:  ${store.count()}`);
  log.info('');
});

let stopping = false, closed = false;
/** write every save, then close the database. Throws (database left open, nothing dropped from memory) when a write
 *  failed, e.g. a locked database. Safe to call again: after a successful close it does nothing. */
const saveAll = () => {
  if (closed) return;
  store.markDirty();
  const players = store.flush(), worldOk = worldSave.flush(); // both, even when the first one failed
  if (!players || !worldOk) throw new Error(`saves NOT written (${[!players && 'players', !worldOk && 'world'].filter(Boolean).join(' + ')}; database locked?)`);
  database.close(); closed = true;
};
const shutdown = () => {
  if (stopping) return; stopping = true;
  try { saveAll(); log.info('Saved. Bye!'); } catch (e) { log.error('[shutdown] !!! SAVES NOT WRITTEN, recent progress is lost:', e); }
  log.close();
  process.exit(0);
};
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(sig, shutdown);
// self-heal on Fly (LEO_WATCHDOG=1, ADR 002): a stuck tick loop → save everything, exit 70, Fly restarts us (with a restart budget)
const wd = watchdogEnv(process.env);
if (wd) {
  const bootAt = Date.now();
  const watchdog = new Watchdog({
    ...wd, bootAt, budget: fileBudget(path.join(DATA_DIR, 'watchdog.json')), log,
    save: () => {
      if (stopping) throw new Error('already shutting down');
      saveAll(); stopping = true; log.info('Saved.');
    },
    exit: code => { log.close(); process.exit(code); },
  });
  world.onLag = lag => watchdog.report(lag);
  const stall = startStallWorker(new URL('./watchdog-worker.mjs', import.meta.url), { stallMs: wd.stallMs, hardMs: wd.hardMs, graceMs: wd.graceMs, bootAt, dataDir: DATA_DIR },
    quietMs => watchdog.trip(`no game tick for ${Math.round(quietMs / 1000)} s`), log);
  world.onTick = stall.beat;
  log.info(`[watchdog] on: restart after ${watchdog.windows} lag reports in a row with ${watchdog.pct}%+ late ticks or ${wd.stallMs / 1000} s without a tick (not in the first ${wd.graceMs / 1000} s; budget: 30 min apart, 3 per 6 h)`);
  // automated tests only: pretend to hang (busy = the main thread never returns to the event loop: an endless synchronous
  // loop that sleeps inside, so it does not eat a CPU other tests need; ticks = the tick loop stops beating)
  const hang = process.env.LEO_TEST_HANG;
  if (hang) setTimeout(() => {
    if (hang === 'busy') { const z = new Int32Array(new SharedArrayBuffer(4)); for (;;) Atomics.wait(z, 0, 0, 100); }
    world.onTick = undefined;
  }, Number(process.env.LEO_TEST_HANG_AFTER ?? 1) * 1000).unref();
}
// one bug must not end everyone's game: log it, save, keep running
process.on('uncaughtException', e => { log.error('[error] uncaught', e); if (!closed) { store.flush(); worldSave.flush(); } });
process.on('unhandledRejection', e => { log.error('[error] unhandled rejection', e); });
