// World system: player clans and diplomacy (ally / neutral / war), invitations and proposals.
import { CLAN_COLORS, CLAN_MAX, OFFER_TTL, REL_COOLDOWN, ROLES, ROLE_COOLDOWN, isRole, relKey, validClanName, validTag, type Clan, type ClanView, type Rel, type Role } from '../../shared/clans';
import type { ClientMsg } from '../../shared/protocol';
import type { TeamRes } from '../../shared/resources';
import { FREE_TEAM } from '../../shared/buildings';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import type { Player } from './common';

type ClanMsg = Extract<ClientMsg, { t: 'clan' }>;
const key = (p: Player) => p.profile.name.toLowerCase();

/** In-memory offers: invitations to players and proposals between clans (they expire, they are not saved). */
const invites = new Map<string, Map<number, number>>(); // player key → clan id → expires at (ms)
const proposals = new Map<string, { rel: 'ally' | 'neutral' | 'merge'; exp: number }>(); // "from>to" → proposal (expires at, ms); merge = "to" joins "from"
/** The name of a proposal in messages. */
const offerKind = (r: 'ally' | 'neutral' | 'merge') => (r === 'neutral' ? 'peace' : r);
const COOLDOWN_MS = Number(process.env.LEO_REL_COOLDOWN ?? REL_COOLDOWN) * 1000; // shorter in tests
const PROPOSAL_TTL_MS = 600_000; // a leader who is offline sees it when they come back (within 10 min)
const LEADER_AWAY_DAYS = 3;     // an absent leader passes the lead to an active member
/** Spam guard: clan actions per player (and a pause between founding clans). */
const actions = new Map<number, number[]>(), lastFounded = new Map<number, number>();
const relAt = (r?: { at: number }) => (r && r.at > 1e12 ? r.at : 0); // older saves stored game seconds

/** Drop expired invitations and proposals (and those of clans that no longer exist). */
function pruneOffers(this: World) {
  const now = Date.now();
  for (const [k, inv] of invites) { for (const [cid, exp] of inv) if (exp < now || !this.clanById(cid)) inv.delete(cid); if (!inv.size) invites.delete(k); }
  for (const [k, pr] of proposals) { const [a, b] = k.split('>').map(Number); if (pr.exp < now || !this.clanById(a) || !this.clanById(b)) proposals.delete(k); }
}
/** Forget per-connection state when a player leaves. */
function forgetClanPlayer(p: Player) { actions.delete(p.id); lastFounded.delete(p.id); }

/** May this attacker raid that clan right now? War must be older than tonight, and the attacker must have joined before tonight. */
function warReady(this: World, attacker: string, mine: Clan, theirs: Clan): string | null {
  const st = this.save.data.rels?.[relKey(mine.id, theirs.id)];
  if (st?.rel !== 'war') return `You are not at war with [${theirs.tag}].`;
  if (process.env.LEO_WAR_NOW) return null; // tests: no waiting for the next night
  if (relAt(st) > this.nightStartMs) return `The war with [${theirs.tag}] started tonight — raids are possible from the next night.`;
  if ((mine.joined?.[attacker] ?? 0) > this.nightStartMs) return 'You joined your clan tonight — you can raid from the next night.';
  return null;
}
/** Is the clan at war with anyone (then nobody may leave it at night). */
function atWar(this: World, c: Clan) { return Object.entries(this.save.data.rels ?? {}).some(([k, r]) => r.rel === 'war' && k.split(':').map(Number).includes(c.id)); }

function clans(this: World): Clan[] { return (this.save.data.clans ??= []); }
function clanById(this: World, id: number) { return this.clans().find(c => c.id === id); }
/** The clan of a player (by name, online or not). */
function clanOf(this: World, name: string) { const k = name.toLowerCase(); return this.clans().find(c => c.members.includes(k)); }

/** Relation between two clans (same clan = ally). */
function relBetween(this: World, a: number | undefined, b: number | undefined): Rel {
  if (!a || !b) return 'neutral';
  if (a === b) return 'ally';
  return this.save.data.rels?.[relKey(a, b)]?.rel ?? 'neutral';
}
/** Two players who must never hurt each other: same clan or allied clans. */
function friendly(this: World, a: Player, b: Player) {
  return this.relBetween(this.clanOf(a.profile.name)?.id, this.clanOf(b.profile.name)?.id) === 'ally' && !!this.clanOf(a.profile.name);
}

function clanViews(this: World): ClanView[] {
  return this.clans().map(c => ({ id: c.id, name: c.name, tag: c.tag, color: c.color, leader: c.leader, members: c.members, roles: c.roles }));
}
function sendClans(this: World, to?: Player) {
  const rels = Object.entries(this.save.data.rels ?? {}).filter(([, r]) => r.rel !== 'neutral')
    .map(([k, r]) => { const [a, b] = k.split(':').map(Number); return [a, b, r.rel] as [number, number, Rel]; });
  const msg = { t: 'clans' as const, clans: this.clanViews(), rels };
  if (to) this.send(to, msg); else this.broadcast(msg);
}

function setRel(this: World, a: number, b: number, rel: Rel) {
  (this.save.data.rels ??= {})[relKey(a, b)] = { rel, at: Date.now() };
  proposals.delete(`${a}>${b}`); proposals.delete(`${b}>${a}`); // a new relation makes old proposals void
  this.save.markDirty();
}
function membersOnline(this: World, c: Clan) { return c.members.map(m => this.findOnline(m)).filter((p): p is Player => !!p); }
/** Clans keep lower-case keys; messages show the name as the player wrote it. */
const realName = (w: World, k: string) => w.store.get(k)?.name ?? k;
function tellClan(this: World, c: Clan, text: string) { for (const p of this.membersOnline(c)) this.send(p, { t: 'sys', text }); }

function disband(this: World, c: Clan) {
  this.save.data.clans = this.clans().filter(x => x.id !== c.id);
  const rels = this.save.data.rels ?? {};
  for (const k of Object.keys(rels)) if (k.split(':').map(Number).includes(c.id)) delete rels[k];
  // bases this clan occupied are free again
  for (const m of this.save.data.modules) if (m.occupiedBy === c.id) { delete m.occupiedBy; delete m.occupiedUntil; delete m.occupiers; this.broadcast({ t: 'mods', add: [this.modSnap(m)] }); }
  this.pruneOffers();
  this.save.markDirty();
  this.sys(`🏳️ Clan [${c.tag}] ${c.name} is no more.`);
  this.teamsChanged(); // its players build for the Free Colonists again
}

/** Clan `b` joins clan `a` (both agreed, allies, room for everyone): one team, one rocket — the higher level of the two. */
function mergeClans(this: World, a: Clan, b: Clan) {
  const t = Date.now(), ka = `c${a.id}`, kb = `c${b.id}`;
  for (const m of b.members) {
    if (!a.members.includes(m)) a.members.push(m);
    // they built for the joining clan, so landing rewards go on without a new wait (offline members too). Counted from the day the joining
    // clan was founded at the earliest: "found a clan and merge at once" must not be a way round the wait for new members.
    const prof = this.store.get(m);
    if (prof && (prof.teamKey === kb || prof.teamKey === undefined)) { prof.teamSince = Math.max((prof.teamKey ? prof.teamSince : b.joined?.[m]) ?? 0, Date.parse(b.createdAt) || 0); prof.teamKey = ka; this.store.markDirty(m); }
    (a.joined ??= {})[m] = t;
    const role = b.roles?.[m], at = b.roleAt?.[m]; // 🎭 roles move along, with the time of their last change
    if (role) (a.roles ??= {})[m] = role; else if (a.roles) delete a.roles[m];
    if (at) (a.roleAt ??= {})[m] = at;
  }
  const teams = (this.save.data.teams ??= {});
  const ta = teams[ka] ?? { level: 1, landed: false }, tb = teams[kb] ?? { level: 1, landed: false };
  const kept = tb.level > ta.level ? tb : ta; // its level goes on, with its deadline and play time
  const sum = (x?: TeamRes, y?: TeamRes) => ({ ore: (x?.ore ?? 0) + (y?.ore ?? 0), ice: (x?.ice ?? 0) + (y?.ice ?? 0), fuel: (x?.fuel ?? 0) + (y?.fuel ?? 0) });
  const max = (k: 'libi' | 'lastLanding' | 'turboUntil' | 'sieges') => Math.max(ta[k] ?? 0, tb[k] ?? 0) || undefined;
  teams[ka] = { ...kept, landed: ta.landed || tb.landed, res: sum(ta.res, tb.res), libiRes: ta.libiRes || tb.libiRes ? sum(ta.libiRes, tb.libiRes) : undefined,
    libi: max('libi'), lastLanding: max('lastLanding'), turboUntil: max('turboUntil'), sieges: max('sieges') };
  if (this.siege?.team === kb) { if (ta.sieges) this.siege.practice = false; this.siege.team = ka; this.siege.tag = a.tag; for (const s of this.siege.bots) if (s.siege) s.siege.team = ka; } // ☠️ a siege of the joining clan goes on for the new one
  b.members = [];
  this.save.data.clans = this.clans().filter(x => x.id !== b.id);
  const rels = this.save.data.rels ?? {};
  for (const k of Object.keys(rels)) if (k.split(':').map(Number).includes(b.id)) delete rels[k];
  for (const m of this.save.data.modules) if (m.occupiedBy === b.id || (m.occupiedBy === a.id && a.members.includes(m.owner))) { delete m.occupiedBy; delete m.occupiedUntil; delete m.occupiers; this.broadcast({ t: 'mods', add: [this.modSnap(m)] }); }
  this.pruneOffers();
  this.save.markDirty();
  log.event(`[clan] [${ltag(b.tag)}] merged into [${ltag(a.tag)}]`);
  this.sys(`🔗 [${b.tag}] ${b.name} joined [${a.tag}] ${a.name} — one clan, one rocket!`);
}

function onClan(this: World, p: Player, m: ClanMsg) {
  const me = key(p), mine = this.clanOf(me), t = Date.now();
  const recent = (actions.get(p.id) ?? []).filter(x => t - x < 10_000);
  if (recent.length >= 8) return this.err(p, 'Slow down with clan actions.');
  recent.push(t); actions.set(p.id, recent);
  this.pruneOffers();
  switch (m.act) {
    case 'create': {
      if (mine) return this.err(p, 'Leave your clan first.');
      if (t - (lastFounded.get(p.id) ?? 0) < 60_000) return this.err(p, 'Wait a minute before founding another clan.');
      const name = String(m.name).trim(), tag = String(m.tag).trim().toUpperCase();
      if (!validClanName(name)) return this.err(p, 'Clan name: 3–18 letters, numbers or spaces.');
      if (!validTag(tag)) return this.err(p, 'Clan tag: 2–4 capital letters or numbers, e.g. LEO.');
      if (this.clans().some(c => c.name.toLowerCase() === name.toLowerCase() || c.tag === tag)) return this.err(p, 'That clan name or tag is taken.');
      const color = CLAN_COLORS[m.color ?? 0] ?? CLAN_COLORS[0];
      const c: Clan = { id: (this.save.data.nextClanId ??= 1), name, tag, color, leader: me, members: [me], createdAt: new Date().toISOString(), joined: { [me]: t } };
      lastFounded.set(p.id, t);
      this.save.data.nextClanId = c.id + 1;
      this.clans().push(c); this.save.markDirty();
      if (p.profile.teamKey === FREE_TEAM) p.profile.teamKey = `c${c.id}`; // the founder's base comes along: teamSince goes on (the 10-minute wait is for those who join)
      log.event(`[clan] ${ltag(p.profile.name)} created [${ltag(tag)}]`);
      this.sys(`🏴 ${p.profile.name} founded the clan [${tag}] ${name}!`);
      break;
    }
    case 'invite': {
      if (!mine) return this.err(p, 'Create or join a clan first.');
      if (mine.members.length >= CLAN_MAX) return this.err(p, `A clan has at most ${CLAN_MAX} players.`);
      const o = this.findOnline(String(m.name));
      if (!o || o === p) return this.err(p, 'That player is not online.');
      if (this.clanOf(o.profile.name)) return this.err(p, `${o.profile.name} is already in a clan.`);
      const inv = invites.get(key(o)) ?? new Map<number, number>();
      inv.set(mine.id, t + OFFER_TTL * 1000); invites.set(key(o), inv);
      this.send(o, { t: 'clanOffer', kind: 'invite', clan: mine.id, from: p.profile.name });
      this.send(p, { t: 'sys', text: `📨 Invitation sent to ${o.profile.name}.` });
      return;
    }
    case 'join': {
      if (mine) return this.err(p, 'Leave your clan first.');
      const c = this.clanById(m.clan ?? 0), exp = invites.get(me)?.get(m.clan ?? 0) ?? 0;
      if (!c || exp < t) return this.err(p, 'That invitation has expired.');
      if (c.members.length >= CLAN_MAX) return this.err(p, 'That clan is full.');
      c.members.push(me); (c.joined ??= {})[me] = t; invites.delete(me); this.save.markDirty();
      this.sys(`🤝 ${p.profile.name} joined [${c.tag}] ${c.name}!`);
      break;
    }
    case 'decline': { invites.get(me)?.delete(m.clan ?? 0); return; }
    case 'leave': {
      if (!mine) return;
      if (this.night && this.atWar(mine)) return this.err(p, 'Your clan is at war — nobody can leave it at night. Try in the morning.');
      mine.members = mine.members.filter(x => x !== me);
      this.dropRole(mine, me);
      this.tellClan(mine, `${p.profile.name} left the clan.`);
      this.send(p, { t: 'sys', text: `You left [${mine.tag}] ${mine.name}.` });
      if (!mine.members.length) this.disband(mine);
      else if (mine.leader === me) { mine.leader = mine.members[0]; this.tellClan(mine, `👑 ${realName(this, mine.leader)} is the new clan leader.`); }
      this.save.markDirty();
      break;
    }
    case 'kick': case 'lead': {
      if (!mine || mine.leader !== me) return this.err(p, 'Only the clan leader can do that.');
      const who = String(m.name).toLowerCase();
      if (!mine.members.includes(who) || who === me) return this.err(p, 'Not a member of your clan.');
      if (m.act === 'kick') {
        if (this.night && this.atWar(mine)) return this.err(p, 'Your clan is at war — nobody can be removed at night.');
        mine.members = mine.members.filter(x => x !== who);
        this.dropRole(mine, who);
        this.tellClan(mine, `${realName(this, who)} was removed from the clan.`);
        const o = this.findOnline(who); if (o) this.send(o, { t: 'sys', text: `You were removed from [${mine.tag}] ${mine.name}.` });
      } else { mine.leader = who; this.tellClan(mine, `👑 ${realName(this, who)} is the new clan leader.`); }
      this.save.markDirty();
      break;
    }
    case 'rel': {
      if (!mine || mine.leader !== me) return this.err(p, 'Only the clan leader can change relations.');
      const other = this.clanById(m.clan ?? 0);
      if (!other || other.id === mine.id || !m.rel) return;
      const cur = this.relBetween(mine.id, other.id), since = relAt(this.save.data.rels?.[relKey(mine.id, other.id)]);
      if (cur === m.rel) return;
      if (t - since < COOLDOWN_MS) return this.err(p, `Wait ${Math.ceil((COOLDOWN_MS - (t - since)) / 60000)} min before changing this relation again.`);
      if (m.rel === 'war') {
        if (cur === 'ally') return this.err(p, 'You are allies. End the alliance first.');
        this.setRel(mine.id, other.id, 'war');
        this.sys(`⚔️ [${mine.tag}] declared WAR on [${other.tag}]! Raids are possible from the next night.`);
      } else if (m.rel === 'neutral' && cur === 'ally') {
        this.setRel(mine.id, other.id, 'neutral');
        this.sys(`💔 [${mine.tag}] ended the alliance with [${other.tag}].`);
      } else {
        // peace (from war) and alliances (from neutral) need the other clan to agree
        if (m.rel === 'ally' && cur === 'war') return this.err(p, 'Make peace first.');
        proposals.set(`${mine.id}>${other.id}`, { rel: m.rel === 'ally' ? 'ally' : 'neutral', exp: t + PROPOSAL_TTL_MS });
        const lead = this.findOnline(other.leader);
        if (lead) this.send(lead, { t: 'clanOffer', kind: m.rel === 'ally' ? 'ally' : 'peace', clan: mine.id, from: p.profile.name });
        this.send(p, { t: 'sys', text: `📨 Proposal sent to [${other.tag}]. ${lead ? 'Their leader can answer in the Clan panel (K).' : 'Their leader is offline — they will see it within 10 minutes of coming back.'}` });
        return;
      }
      break;
    }
    case 'role': {
      if (!mine || mine.leader !== me) return this.err(p, 'Only the clan leader can give roles.');
      const who = String(m.name).toLowerCase();
      if (!mine.members.includes(who)) return this.err(p, 'Not a member of your clan.');
      const since = mine.roleAt?.[who] ?? 0, cd = Number(process.env.LEO_ROLE_COOLDOWN ?? ROLE_COOLDOWN) * 1000;
      if (t - since < cd) return this.err(p, `Wait ${Math.ceil((cd - (t - since)) / 60000)} min before changing ${realName(this, who)}'s role again.`);
      mine.roles ??= {}; mine.roleAt ??= {};
      const o = this.findOnline(who), old = o ? this.maxHearts(o) : 0;
      if (isRole(m.role)) mine.roles[who] = m.role; else delete mine.roles[who];
      mine.roleAt[who] = t; this.save.markDirty();
      this.tellClan(mine, isRole(m.role) ? `🎭 ${realName(this, who)} is now the clan's ${ROLES[m.role].icon} ${ROLES[m.role].name}: ${ROLES[m.role].perk}` : `🎭 ${realName(this, who)} has no role now.`);
      if (o) { o.hearts = Math.min(this.maxHearts(o), o.hearts + Math.max(0, this.maxHearts(o) - old)); this.sendYou(o); }
      break;
    }
    case 'merge': {
      // "join us": the other clan (an ally) moves into mine — their leader must agree
      if (!mine || mine.leader !== me) return this.err(p, 'Only the clan leader can offer to merge.');
      const other = this.clanById(m.clan ?? 0);
      if (!other || other.id === mine.id) return;
      if (this.relBetween(mine.id, other.id) !== 'ally') return this.err(p, 'Only allies can merge. Offer an alliance first.');
      if (mine.members.length + other.members.length > CLAN_MAX) return this.err(p, `Together you would be ${mine.members.length + other.members.length} — a clan has at most ${CLAN_MAX} players.`);
      proposals.set(`${mine.id}>${other.id}`, { rel: 'merge', exp: t + PROPOSAL_TTL_MS });
      const lead = this.findOnline(other.leader);
      if (lead) this.send(lead, { t: 'clanOffer', kind: 'merge', clan: mine.id, from: p.profile.name });
      this.send(p, { t: 'sys', text: `📨 You invited [${other.tag}] to join your clan. ${lead ? 'Their leader can answer in the Clan panel (K).' : 'Their leader is offline — they will see it within 10 minutes of coming back.'}` });
      return;
    }
    case 'answer': {
      if (!mine || mine.leader !== me) return this.err(p, 'Only the clan leader can answer proposals.');
      const k = `${m.clan}>${mine.id}`, pr = proposals.get(k), from = this.clanById(m.clan ?? 0);
      // the answer is for another kind of offer (an old card on the screen): nothing is agreed, show the offer that is really waiting
      if (pr && pr.exp >= t && m.kind && m.kind !== offerKind(pr.rel)) { this.err(p, 'That offer has changed. Look at the new one.'); return this.offersFor(p); }
      proposals.delete(k);
      if (!pr || pr.exp < t || !from) return this.err(p, 'That proposal has expired.');
      if (!m.yes) { this.tellClan(from, `[${mine.tag}] said no.`); return; }
      if (pr.rel === 'merge') {
        if (this.relBetween(from.id, mine.id) !== 'ally') return this.err(p, 'You are no longer allies.');
        if (from.members.length + mine.members.length > CLAN_MAX) return this.err(p, `Together you would be more than ${CLAN_MAX} players.`);
        if (this.night && (this.atWar(mine) || this.atWar(from))) return this.err(p, 'A clan at war cannot merge at night. Try in the morning.');
        this.mergeClans(from, mine);
        this.sendClans(); this.teamsChanged();
        return;
      }
      // the relation may have changed since the proposal was made
      const cur = this.relBetween(from.id, mine.id);
      if ((pr.rel === 'neutral' && cur !== 'war') || (pr.rel === 'ally' && cur !== 'neutral')) return this.err(p, 'That proposal no longer fits your relation.');
      const since = relAt(this.save.data.rels?.[relKey(from.id, mine.id)]);
      if (t - since < COOLDOWN_MS) return this.err(p, `Wait ${Math.ceil((COOLDOWN_MS - (t - since)) / 60000)} min — this relation changed only just now.`);
      this.setRel(from.id, mine.id, pr.rel);
      this.sys(pr.rel === 'ally' ? `🤝 [${from.tag}] and [${mine.tag}] are now ALLIES!` : `🕊️ [${from.tag}] and [${mine.tag}] made peace.`);
      break;
    }
  }
  this.sendClans();
  // a new leader sees the offers that wait for an answer
  if ((m.act === 'lead' || m.act === 'leave') && mine && mine.leader !== me) { const lead = this.findOnline(mine.leader); if (lead) this.offersFor(lead); }
  // membership changed: power grids and rocket bases follow the clans
  if (m.act === 'create' || m.act === 'join' || m.act === 'leave' || m.act === 'kick') this.teamsChanged();
}

/** 🎭 A player's clan role (none without a clan). */
function roleOf(this: World, name: string): Role | undefined {
  const k = name.toLowerCase(), c = this.clanOf(k);
  return c?.roles?.[k];
}

/** A member left the clan: forget the role, and an online ex-Defender loses the extra hearts. */
function dropRole(this: World, c: Clan, who: string) {
  if (c.roles) delete c.roles[who];
  if (c.roleAt) delete c.roleAt[who];
  const o = this.findOnline(who);
  if (o && o.hearts > this.maxHearts(o)) { o.hearts = this.maxHearts(o); this.sendYou(o); }
}

/** Pending offers for a player (shown again when the Clan panel opens or the player rejoins). */
function offersFor(this: World, p: Player) {
  const t = Date.now(), me = key(p), mine = this.clanOf(me);
  // a leader who has been away for days passes the lead to an active member (so the clan can still make peace)
  if (mine && mine.leader !== me) {
    const lead = this.store.get(mine.leader);
    if (!this.findOnline(mine.leader) && (!lead || t - Date.parse(lead.lastSeen) > LEADER_AWAY_DAYS * 86400_000)) {
      mine.leader = me; this.save.markDirty(); this.tellClan(mine, `👑 ${p.profile.name} is the new clan leader (the old leader was away for ${LEADER_AWAY_DAYS}+ days).`); this.sendClans();
    }
  }
  for (const [cid, exp] of invites.get(me) ?? []) if (exp > t) { const c = this.clanById(cid); if (c) this.send(p, { t: 'clanOffer', kind: 'invite', clan: cid, from: c.leader }); }
  if (mine && mine.leader === me) for (const [k, pr] of proposals) {
    const [from, to] = k.split('>').map(Number);
    if (to === mine.id && pr.exp > t) this.send(p, { t: 'clanOffer', kind: offerKind(pr.rel), clan: from, from: this.clanById(from)?.leader ?? '' });
  }
}

declare module '../room' {
  interface World {
    clans: typeof clans; clanById: typeof clanById; clanOf: typeof clanOf; relBetween: typeof relBetween; friendly: typeof friendly;
    clanViews: typeof clanViews; sendClans: typeof sendClans; setRel: typeof setRel; membersOnline: typeof membersOnline;
    tellClan: typeof tellClan; disband: typeof disband; onClan: typeof onClan; offersFor: typeof offersFor;
    pruneOffers: typeof pruneOffers; warReady: typeof warReady; atWar: typeof atWar; mergeClans: typeof mergeClans; roleOf: typeof roleOf; dropRole: typeof dropRole;
  }
}

export { forgetClanPlayer };
export const clansMethods = { roleOf, dropRole, mergeClans, pruneOffers, warReady, atWar, clans, clanById, clanOf, relBetween, friendly, clanViews, sendClans, setRel, membersOnline, tellClan, disband, onClan, offersFor };
