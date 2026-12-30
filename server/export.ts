// 📦 "Download my data" (GDPR Art. 15 / 20): everything the server keeps about ONE player, as plain JSON the family can read or take away.
// Never included: the PIN hash and its salt, and other players' names, except the parent this player linked and whoever set this week's goal.
import type { Database, Profile, WorldData } from './store';

const parse = (s: string | null) => { try { return s === null ? null : JSON.parse(s); } catch { return s; } };

export function exportPlayer(database: Database, world: WorldData, profile: Profile, everyone: Profile[], now = new Date()) {
  const key = profile.name.toLowerCase();
  const { salt: _salt, hash: _hash, ...progress } = profile;
  const clan = (world.clans ?? []).find(c => c.members.includes(key));
  return {
    about: 'Everything the Leo Planet server keeps about this player. Times are UTC. The PIN is kept only in scrambled form and is not in this file. Settings and lab saves on your own device are not here.',
    made: now.toISOString(),
    nickname: profile.name,
    progress,
    buildings: world.modules.filter(m => m.owner === key).map(({ owner: _owner, occupiers: _occupiers, ...m }) => m),
    // goals this player set for a child who linked them (the child is not named: that is the child's data)
    goalsYouSet: everyone.filter(p => p !== profile && p.goal?.by?.toLowerCase() === key).map(p => ({ tasks: p.goal!.tasks, reward: p.goal!.reward, week: p.goal!.week })),
    clan: clan ? { name: clan.name, tag: clan.tag, leader: clan.leader === key, role: clan.roles?.[key] ?? null, joined: clan.joined?.[key] ? new Date(clan.joined[key]).toISOString() : null } : null,
    answers: database.db.prepare('SELECT ts, topic, level, mode, ok, task, resp, stars FROM attempts WHERE lower(player) = ? ORDER BY id')
      .all<{ ts: string; topic: string; level: number; mode: string; ok: number; task: string; resp: string; stars: number }>(key)
      .map(r => ({ ...r, ok: !!r.ok, task: parse(r.task), resp: parse(r.resp) })),
    playCounts: database.db.prepare('SELECT ts, kind, value, info FROM metrics WHERE lower(player) = ? ORDER BY id')
      .all<{ ts: string; kind: string; value: number; info: string | null }>(key),
  };
}
