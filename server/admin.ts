// Host commands, typed in the Terminal window of "Start Leo Planet.command".
import { TOPIC_BY_ID } from '../shared/learning/topics';
import { missionAt, STORY } from '../shared/missions';
import type { World, Player } from './room';
import type { Database, Store } from './store';
import type { Guard } from './guard';
import { log } from './log';
import { addTombstone, emptyForget, forgetInDb, scrubWorld, type ForgetCounts } from './retention';
import { heightAt } from '../shared/terrain';
import { NOVA } from '../shared/planets';
import { TECH, TECH_BY_ID } from '../shared/learning/tech';

export interface AdminCtx {
  world: World; store: Store; guard: Guard; online: Map<string, Player>; database: Database;
  sessions: Map<string, { name: string; exp: number }>;
  password: () => string; rotatePassword: () => string;
  /** pause or allow new names; saved in config.json, so it survives a restart */
  lockNewPlayers: (locked: boolean) => void;
  kick: (p: Player, why: string, detach?: boolean, deleted?: boolean) => void;
}

/**
 * Delete one player and all their data now (profile, buildings, clan seat, metrics, answers) and write the tombstone.
 * The ONE code path for the host console `forget` and the player's own "Delete my player" (VS-19). Logs counts only.
 */
export function forgetPlayer(c: AdminCtx, key: string, kickMsg: string, deleted = false): ForgetCounts {
  key = key.toLowerCase();
  const n = emptyForget();
  // 1. off the server first (not through the normal leave path, so nothing is logged with the name)
  const pl = c.online.get(key);
  if (pl) { c.online.delete(key); c.world.remove(pl); c.kick(pl, kickMsg, true, deleted); }
  for (const [t, s] of c.sessions) if (s.name === key) c.sessions.delete(t);
  // 2. live memory: profile, links, buildings, clan seat
  c.store.flush(); c.world.save.flush();
  n.parentLinks += c.store.forget(key);
  const sc = scrubWorld(c.world.save.data, key, n);
  if (sc.changed) {
    c.world.save.markDirty();
    if (sc.removedModules.length) c.world.broadcast({ t: 'mods', rem: sc.removedModules });
    c.world.recompute(); c.world.sendClans(); c.world.teamsChanged();
  }
  c.store.flush(); c.world.save.flush();
  // 3. saved rows (metrics, attempts, whatever is left), then the tombstone for restores
  forgetInDb(c.database.db, key, n);
  addTombstone(c.database.dir, key);
  log.info(`[forget] done: profiles ${n.profiles}, metrics ${n.metrics}, attempts ${n.attempts}, buildings ${n.buildings}, clan seats ${n.clans}, parent links ${n.parentLinks}`);
  return n;
}

/** At least half a year, so a typo in a setting can never empty the server. */
export const MIN_INACTIVE_MONTHS = 6;
/** Players not seen for this long (30-day months). Never: online or banned players, or the linked parent of a player who stays. */
export function inactivePlayers(c: AdminCtx, months: number, now = Date.now()): string[] {
  if (!Number.isFinite(months) || months < MIN_INACTIVE_MONTHS) throw new Error(`months must be ${MIN_INACTIVE_MONTHS} or more`);
  const cut = now - months * 30 * 86400_000;
  const old = c.store.all().filter(p => Date.parse(p.lastSeen) < cut && !p.banned && !c.online.has(p.name.toLowerCase())).map(p => p.name.toLowerCase());
  const gone = new Set(old);
  // a parent of somebody who stays also stays, and so does that parent's own parent: repeat until nothing changes
  for (let changed = true; changed;) {
    changed = false;
    for (const p of c.store.all()) if (p.parent && !gone.has(p.name.toLowerCase()) && gone.delete(p.parent.toLowerCase())) changed = true;
  }
  return [...gone];
}
export function forgetInactive(c: AdminCtx, months: number): number {
  const list = inactivePlayers(c, months);
  for (const k of list) forgetPlayer(c, k, '');
  log.info(`[inactive] players removed after ${months} months: ${list.length}`);
  return list.length;
}

const HELP = `Commands:
  players                 who is online
  kick <name>             disconnect a player
  ban <name> / unban <name>
  resetpin <name>         the player's next login sets a new PIN
  give <name> <coins>     add coins to the player's Vault (negative = take)
  say <text>              message to everyone
  teach <name> <node|all> unlock a research for a player (e.g. teach Molly oxygen)
  stars <name> <n>        add Molly Stars (negative = take)
  mastery <name> <topic> <0-100>  set a player's mastery of a topic (tests, or after real practice outside the game)
  progress <name>         what a player has learned
  mission <name> <id>     move a player to an HQ mission (e.g. mission Molly m18a, or r3 = 4th bonus)
  clans                   list clans and their relations
  npcraid <name>          send Void Raiders to a player's base now (test your defenses; works at night)
  beacon <name> <coins>   set the coins stored in a player's Command Beacon
  siege [TAG|free]        start a ☠️ Monster Siege now (on that team, or a random one)
  fuel|ore|ice [TAG] <n>  set a team's storage (a flight to Libi Planet costs 5 fuel)
  level [TAG] [n]         show every team's rocket level / set one (free = players without a clan; 1 = Colony Ship)
  stats [days]            📊 balance report per player for the last days (default 7): play time, Lab tasks, tasks per 10 min, coins on gear vs stars, Toy Moon, tuning, sieges
  feedback                💬 the latest feedback from players (Esc menu → Tell us what you think)
  times                   how long teams played each rocket level (minutes of play / real time; to tune the levels)
  disband <TAG>           remove a clan (its members become clanless)
  newplayers [on|off]     allow or pause new names (kept after a restart); alone: show which
  password                show the room password
  newpassword             make a new room password (everyone needs the new link)
  packs                   🌋❄️ monster packs in the Volcano and the Ice Caves (alive, hunting, coming back)
  buildings <name>        list a player's buildings
  removebuilding <id>     remove a building
  tp <name> <x> <z>       move a player (tp Molly 0 0 = the plaza, tp Lev nova (or libi) = Libi Planet)
  inactive <months>       show who has not played for so long (deletes nothing)
  forget <name>           delete a player and all their data now (profile, buildings, clan seat, metrics, answers); copies in backups go within 30 days
  backup                  save a backup copy now (data/backups)
  help                    this list`;

export function runAdmin(c: AdminCtx, line: string): string {
  const [cmd, ...rest] = line.split(/\s+/);
  const arg = rest.join(' ');
  const find = (n: string) => c.store.get(n.trim());
  log.event(`[admin] ${(cmd || '').toLowerCase().slice(0, 20)}`); // R5: the command name only; arguments carry callsigns
  switch ((cmd || '').toLowerCase()) {
    case '': case 'help': return HELP;
    case 'players': {
      const list = [...c.world.players.values()].map(p => `  ${p.profile.name}  coins ${p.profile.coins}  vault ${p.profile.vault}  from ${p.ip}`);
      return (list.length ? `${list.length} online:\n${list.join('\n')}` : 'Nobody is online.') + `\n(game time ${Math.round(c.world.time)} s)`;
    }
    case 'kick': case 'ban': case 'unban': case 'resetpin': {
      const prof = find(arg); if (!prof) return `No player called "${arg}".`;
      const key = prof.name.toLowerCase();
      const pl = c.online.get(key);
      if (cmd === 'unban') { prof.banned = false; c.store.markDirty(key); return `${prof.name} is allowed again.`; }
      if (cmd === 'ban') { prof.banned = true; c.store.markDirty(key); }
      if (cmd === 'resetpin') { prof.pinReset = true; c.store.markDirty(key); }
      for (const [t, s] of c.sessions) if (s.name === key) c.sessions.delete(t);
      if (pl && cmd !== 'resetpin') c.kick(pl, cmd === 'ban' ? 'You were removed by the host.' : 'The host disconnected you.');
      return cmd === 'kick' ? `${prof.name} disconnected.` : cmd === 'ban' ? `${prof.name} is banned.` : `${prof.name}: the next login with any PIN sets the new PIN. Tell them to log in now.`;
    }
    case 'give': {
      const m = arg.match(/^(.+?)\s+(-?\d{1,7})$/); if (!m) return 'Usage: give <name> <coins>';
      const prof = find(m[1]); if (!prof) return `No player called "${m[1]}".`;
      prof.vault = Math.max(0, prof.vault + parseInt(m[2], 10));
      c.store.markDirty(prof.name);
      const pl = c.online.get(prof.name.toLowerCase()); if (pl) c.world.sendYou(pl);
      return `${prof.name} now has ${prof.vault} in the Vault.`;
    }
    case 'teach': {
      const m = arg.match(/^(.+?)\s+(\S+)$/); if (!m) return 'Usage: teach <name> <node|all>';
      const prof = find(m[1]); if (!prof) return `No player called "${m[1]}".`;
      const ids = m[2] === 'all' ? TECH.map(n => n.id) : [m[2]];
      if (ids.some(i => !TECH_BY_ID[i])) return `Unknown research. Choose: ${TECH.map(n => n.id).join(', ')}, all`;
      for (const i of ids) if (!prof.learn.nodes.includes(i)) prof.learn.nodes.push(i);
      c.store.markDirty(prof.name);
      const pl = c.online.get(prof.name.toLowerCase()); if (pl) c.world.sendYou(pl);
      return `${prof.name} can now build: ${ids.flatMap(i => TECH_BY_ID[i].unlocks).join(', ')}.`;
    }
    case 'stars': {
      const m = arg.match(/^(.+?)\s+(-?\d{1,5})$/); if (!m) return 'Usage: stars <name> <n>';
      const prof = find(m[1]); if (!prof) return `No player called "${m[1]}".`;
      prof.learn.stars = Math.max(0, prof.learn.stars + parseInt(m[2], 10));
      c.store.markDirty(prof.name);
      const pl = c.online.get(prof.name.toLowerCase()); if (pl) c.world.sendYou(pl);
      return `${prof.name} has ${prof.learn.stars} Molly Stars.`;
    }
    case 'mastery': {
      const m = arg.match(/^(.+?)\s+([a-z]+)\s+(\d{1,3})$/); if (!m) return 'Usage: mastery <name> <topic> <0-100>';
      const prof = find(m[1]); if (!prof) return `No player called "${m[1]}".`;
      if (!Object.hasOwn(TOPIC_BY_ID, m[2])) return `Topics: ${Object.keys(TOPIC_BY_ID).join(', ')}`;
      const k = (prof.learn.know[m[2]] ??= { solved: 0, tries: 0 }); k.m = Math.min(100, parseInt(m[3], 10)); k.at = new Date().toISOString();
      c.store.markDirty(prof.name);
      const pl = c.online.get(prof.name.toLowerCase()); if (pl) c.world.sendYou(pl);
      return `${prof.name}: ${m[2]} mastery ${k.m}%.`;
    }
    case 'progress': {
      const prof = find(arg); if (!prof) return `No player called "${arg}".`;
      const rows = c.database.attemptStats(prof.name.toLowerCase());
      const lvl = ['Cadet', 'Engineer', 'Scientist'][prof.learn.level] ?? 'not chosen';
      return [`${prof.name}: level ${lvl}, ${prof.learn.stars} ⭐ (earned ${prof.learn.starsTotal}), research: ${prof.learn.nodes.join(', ') || 'none'}`,
        ...rows.map(r => `  ${r.topic.padEnd(8)} ${r.correct}/${r.tries} correct, last ${r.last.slice(0, 16).replace('T', ' ')}`)].join('\n');
    }
    case 'mission': {
      const m = arg.match(/^(.+?)\s+(\S+)$/); if (!m) return 'Usage: mission <name> <mission id, e.g. m17>';
      const prof = find(m[1]); if (!prof) return `No player called "${m[1]}".`;
      const bonus = /^r(\d{1,4})$/.exec(m[2]); // r0, r1, … = the bonus missions after the story
      const i = bonus ? STORY.length + Number(bonus[1]) : STORY.findIndex(s => s.id === m[2]); if (i < 0) return `Unknown mission. Choose: ${STORY.map(s => s.id).join(', ')} or r0, r1, …`;
      prof.mission = { i, p: 0 };
      c.store.markDirty(prof.name);
      const pl = c.online.get(prof.name.toLowerCase()); if (pl) { c.world.sendYou(pl); c.world.recompute(); }
      return `${prof.name} is now on mission ${missionAt(i).id}: ${missionAt(i).title}.`;
    }
    case 'clans': {
      const list = c.world.clans();
      if (!list.length) return 'No clans.';
      const rels = Object.entries(c.world.save.data.rels ?? {}).filter(([, r]) => r.rel !== 'neutral').map(([k, r]) => {
        const [a, b] = k.split(':').map(Number); return `  [${c.world.clanById(a)?.tag}] ${r.rel} [${c.world.clanById(b)?.tag}]`;
      });
      return [...list.map(x => `[${x.tag}] ${x.name} — leader ${x.leader}, members: ${x.members.join(', ')}`), ...rels].join('\n');
    }
    case 'npcraid': {
      const k = arg.trim().toLowerCase();
      if (!c.online.get(k)) return `${arg} is not online.`;
      if (!c.world.night) return 'Void Raiders only raid at night.';
      const before = c.world.npcs.filter(n => n.raid).length;
      c.world.startNpcRaids(k);
      return c.world.npcs.filter(n => n.raid).length > before ? `Void Raiders are on their way to ${arg}'s base.` : 'No raid (no free raiders, no buildings, or they are friends with the Raiders).';
    }
    case 'beacon': {
      const m2 = arg.match(/^(.+?)\s+(\d{1,4})$/); if (!m2) return 'Usage: beacon <name> <coins>';
      const b = c.world.save.data.modules.find(x => x.type === 'beacon' && x.owner === m2[1].toLowerCase());
      if (!b) return `${m2[1]} has no Command Beacon.`;
      b.store = parseInt(m2[2], 10); c.world.save.markDirty(); c.world.broadcast({ t: 'mods', add: [c.world.modSnap(b)] });
      return `Beacon of ${m2[1]}: ${b.store} coins.`;
    }
    case 'siege': {
      const tag = arg.trim().toUpperCase();
      if (!tag) return c.world.adminSiege();
      const k = tag === 'FREE' ? 'free' : (() => { const cl = c.world.clans().find(x => x.tag === tag); return cl ? `c${cl.id}` : ''; })();
      return k ? c.world.adminSiege(k) : `No clan [${tag}].`;
    }
    case 'fuel': case 'ore': case 'ice': {
      const kind = cmd as 'fuel' | 'ore' | 'ice';
      const m2 = arg.trim().match(/^(?:(\S+)\s+)?(\d{1,3})$/); if (!m2) return `Usage: ${kind} [TAG|free] <n>`;
      const tag = (m2[1] ?? 'free').toUpperCase();
      const k = tag === 'FREE' ? 'free' : (() => { const cl = c.world.clans().find(x => x.tag === tag); return cl ? `c${cl.id}` : ''; })();
      if (!k) return `No clan [${tag}].`;
      const st = c.world.teamState(k); (st.res ??= { ore: 0, ice: 0, fuel: 0 })[kind] = parseInt(m2[2], 10); c.world.save.markDirty(); c.world.updateTeams(true);
      return `[${tag}] has ${st.res[kind]} ${kind}.`;
    }
    case 'stats': {
      const days = Math.max(1, Math.min(90, parseInt(arg.trim() || '7', 10) || 7));
      const since = new Date(Date.now() - days * 86400_000).toISOString();
      const ms = c.database.metricSums(since), at = c.database.attemptSums(since);
      const players = [...new Set([...ms.map(r => r.player), ...at.map(r => r.player)])].sort();
      if (!players.length) return `No play in the last ${days} days.`;
      const v = (pl: string, k: string) => ms.find(r => r.player === pl && r.kind === k)?.total ?? 0;
      const rows = players.map(pl => {
        const a = at.find(r => r.player === pl), min = v(pl, 'min'), little = v(pl, 'min_little');
        const tasks = a?.correct ?? 0, per10 = min ? (tasks / min) * 10 : 0;
        return `${pl.padEnd(12)} ${String(Math.round(min)).padStart(4)} min${little ? ` (+${Math.round(little)} little)` : ''} · Lab ${tasks}/${a?.tries ?? 0} right (${per10.toFixed(1)} per 10 min${min >= 10 && per10 < 1 ? ' ⚠️ low' : ''}) · ⭐ +${a?.stars ?? 0} −${v(pl, 'mk_stars')} · 🪙 gear ${v(pl, 'gear_coins')} build ${v(pl, 'build_coins')} · 🧸 ${v(pl, 'toy_ok')}/${v(pl, 'toy_ok') + v(pl, 'toy_miss')} · 🔧 ${v(pl, 'tune_ok')} · 📻 ${v(pl, 'call_ok')}/${v(pl, 'call')} · ☠️ ${v(pl, 'siege_won')}W ${v(pl, 'siege_lost')}L ⏩${v(pl, 'siege_early')}s · ⚡ arcade ${v(pl, 'arcade_race')} races ${v(pl, 'arcade')} answers · 📍 ${v(pl, 'ping')} · 🌋❄️ packs ${v(pl, 'pack_clear')} · 🪰 neuro ${v(pl, 'neuro')} (+${v(pl, 'neuro_stars')} ⭐)`;
      });
      return [`📊 Last ${days} day${days > 1 ? 's' : ''} (goal: at least 1 Lab task per 10 min of play)`, ...rows].join('\n');
    }
    case 'feedback': {
      const rows = c.database.feedback(20);
      if (!rows.length) return 'No feedback yet.';
      return rows.map(r => `${r.ts.slice(0, 16).replace('T', ' ')} ${r.player}: ${['', '🙁', '😐', '😀'][r.value] ?? ''} ${r.info ?? ''}`).join('\n');
    }
    case 'times': {
      const list = c.world.save.data.levelTimes ?? [];
      if (!list.length) return 'No level finished yet.';
      const avg = [1, 2, 3, 4, 5, 6, 7].map(n => { const xs = list.filter(e => e.level === n && e.how === 'landed'); return xs.length ? `L${n}: avg ${Math.round(xs.reduce((s, e) => s + e.playMin, 0) / xs.length)} min of play (${xs.length}×)` : ''; }).filter(Boolean);
      return [...avg, '— last 15:', ...list.slice(-15).map(e => `${e.at.slice(0, 16).replace('T', ' ')} [${e.team}] L${e.level} ${e.how}: ${e.playMin} min play${e.realMin !== undefined ? ` / ${e.realMin} min real` : ''}`)].join('\n');
    }
    case 'level': {
      c.world.recompute(false);
      if (!arg.trim()) {
        const rows = c.world.raceRows();
        return rows.length ? rows.map(r => `[${r[2]}] ${r[1]}: rocket level ${r[4]}, readiness ${r[5]}%`).join('\n') : `[FREE] Free Colonists: rocket level ${c.world.teamState('free').level}, readiness 0%`;
      }
      const m2 = arg.trim().match(/^(?:(\S+)\s+)?(\d{1,2})$/); if (!m2) return 'Usage: level [TAG|free] <1-99>';
      const tag = (m2[1] ?? 'free').toUpperCase(), n = parseInt(m2[2], 10);
      const k = tag === 'FREE' ? 'free' : (() => { const cl = c.world.clans().find(x => x.tag === tag); return cl ? `c${cl.id}` : ''; })();
      if (!k || n < 1) return `No clan [${tag}].`;
      c.world.setLevel(k, n);
      return `[${tag}] rocket level set to ${n}. Readiness now ${c.world.readyByTeam.get(k)?.total ?? 0}%.`;
    }
    case 'disband': {
      const cl = c.world.clans().find(x => x.tag === arg.trim().toUpperCase()); if (!cl) return `No clan [${arg}].`;
      c.world.disband(cl); c.world.sendClans();
      return `Clan [${cl.tag}] removed.`;
    }
    case 'say': if (!arg) return 'Usage: say <text>'; c.world.sys(`📢 Host: ${arg.slice(0, 140)}`); return 'Sent.';
    case 'newplayers':
      if (arg === 'on' || arg === 'off') c.lockNewPlayers(arg === 'off');
      else if (arg) return 'Usage: newplayers [on|off]';
      return c.guard.newPlayersLocked ? 'New players are paused.' : 'New players are allowed.';
    case 'password': return `Room password: ${c.password()}`;
    case 'newpassword': return `New room password: ${c.rotatePassword()}\nNew link for friends: <your tunnel link>/#pass=${c.password()}`;
    case 'packs': return c.world.adminPacks();
    case 'buildings': {
      const key = arg.trim().toLowerCase();
      const list = c.world.listModules(key);
      return list.length ? list.map(m => `  #${m.id} ${m.type} at (${m.x}, ${m.z})`).join('\n') : 'No buildings.';
    }
    case 'removebuilding': { const id = parseInt(arg, 10); return c.world.adminRemoveModule(id) ? `Building #${id} removed.` : `No building #${id}.`; }
    case 'tp': {
      const nova = arg.match(/^(.+?)\s+(?:nova|libi)$/i);
      if (nova) { const pl = c.online.get(nova[1].trim().toLowerCase()); if (!pl) return `${nova[1]} is not online.`; c.world.flyTo(pl, NOVA.x + 6, NOVA.z, 1); return `${pl.profile.name} flew to Libi Planet.`; }
      const m = arg.match(/^(.+?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)$/); if (!m) return 'Usage: tp <name> <x> <z>';
      const pl = c.online.get(m[1].trim().toLowerCase()); if (!pl) return `${m[1]} is not online.`;
      const x = Math.max(-290, Math.min(290, parseFloat(m[2]))), z = Math.max(-290, Math.min(290, parseFloat(m[3])));
      c.world.teleport(pl, { x, y: Math.max(heightAt(x, z), 0) + 0.5, z });
      return `${pl.profile.name} moved to (${x}, ${z}).`;
    }
    case 'forget': {
      const key = arg.trim().toLowerCase();
      if (!key) return 'Usage: forget <name>';
      const n = forgetPlayer(c, key, 'This player was removed at the request of a parent.');
      return `Forgotten. Rows removed: ${n.profiles} profile, ${n.metrics} metrics, ${n.attempts} answers, ${n.buildings} buildings, ${n.clans} clan seats, ${n.parentLinks} parent links. Old backups lose them within 30 days.`;
    }
    case 'inactive': {
      const months = parseInt(arg, 10);
      if (!(months >= MIN_INACTIVE_MONTHS)) return `Usage: inactive <months, ${MIN_INACTIVE_MONTHS} or more>`;
      const list = inactivePlayers(c, months);
      return `${list.length} of ${c.store.count()} players not seen for ${months} months${list.length ? `:\n${list.map(k => `  ${k}`).join('\n')}` : '.'}\nNothing was deleted. This only shows them.`;
    }
    case 'backup': { const f = c.database.backup('manual'); return f ? `Backup saved: ${f}` : 'Backup failed — see the log.'; }
    default: return `Unknown command "${cmd}". Type help.`;
  }
}
