// World system: players (methods of World, split out of room.ts)
import { TICK_HZ, VISOR_COLORS, VOLCANO, ICE, LAVA_Y, } from '../../shared/config';
import { heightAt, biomeAt } from '../../shared/terrain';
import { currentMission, wants } from '../../shared/missions';
import { Anim, BotKind, F, ItemKind, LifeState, type BoardRow, type BotSnap, type NpcSnap, type PlayerSnap, } from '../../shared/protocol';
import { variantOf } from '../../shared/danger';
import { flyView, packPet } from '../../shared/flypet';
import type { World } from '../room';
import { isBroken } from '../../shared/buildings';
import { NEW_LANDS, POOL_COUNT, POOL_RIM, SHORE_ANIMALS, SHORE_CHEST_COINS, SHORE_GIFT, SHORE_REACH, TIDE_BIOME, emptyShore, onTide, poolAt, shoreSpot, type ShoreKind } from '../../shared/shore';
import { shoreAllowed } from '../guard';
import { GLOW_BIOME, inGlow } from '../../shared/glowside';
import { DT, r2, inSafe, inZone, HEAL, type Item, type Player } from './common';

/** 💚 Hearts come back by themselves: fast in a safe place (the plaza, Toy Moon, or within HEAL.baseDist of a working building of the
 *  player's team — not while a siege attacks that base), slowly anywhere else. Never above the maximum, never while downed. */
function heal(this: World, p: Player) {
  const t = this.time, since = t - p.lastHitAt;
  if (since < HEAL.nearWait || p.hearts >= this.maxHearts(p)) return;
  if (t >= (p.healCheckAt ?? 0)) { // where the player stands: looked up twice a second
    p.healCheckAt = t + 0.5;
    p.healNear = inSafe(p.x, p.z);
    if (!p.healNear) {
      const tf = this.teamFn(), k = tf(p.profile.name), S = this.siege;
      if (!(S && S.team === k && t >= S.startAt)) p.healNear = this.save.data.modules.some(m => Math.abs(m.x - p.x) <= HEAL.baseDist && Math.hypot(m.x - p.x, m.z - p.z) <= HEAL.baseDist && !isBroken(m) && tf(m.owner) === k);
    }
  }
  const wait = p.healNear ? HEAL.nearWait : HEAL.farWait, every = p.healNear ? HEAL.nearEvery : HEAL.farEvery;
  if (since < wait || t - (p.lastHealAt ?? -99) < every) return;
  p.lastHealAt = t; p.hearts++;
  this.sendYou(p);
}

function tickPlayers(this: World) {
  const t = this.time;
  for (const p of this.players.values()) {
    if (p.life === LifeState.Downed && t >= p.lifeUntil) this.knockOut(p);
    if (p.offer && p.offer.exp < t) p.offer = null;
    if (p.arcade && t >= p.arcade.endsAt + ARCADE_GRACE) this.arcadeFinish(p); // ⚡ time is over: the race ends by itself
    if (p.life !== LifeState.Alive) continue;
    heal.call(this, p);
    // pickups
    const rad = p.st.pickupRadius;
    let gained = 0;
    for (const it of this.items.values()) {
      const r = it.kind === ItemKind.Coin || it.kind === ItemKind.Diamond ? rad : 2.0;
      if (Math.abs(it.x - p.x) > r || Math.abs(it.z - p.z) > r) continue;
      if (Math.hypot(it.x - p.x, it.z - p.z) > r || Math.abs(it.y - p.y - 1) > 3.5) continue;
      this.removeItem(it, p.id);
      const v = this.addCoins(p, it.value);
      gained += v;
      const mi = p.profile.mission.i, dropped = it.kind === ItemKind.Bag && !!it.owner, own = dropped && it.owner === p.profile.name.toLowerCase();
      if (dropped && !own) { const o = this.findOnline(it.owner!); if (o) this.sendYou(o); } // 👜 somebody took their bag: the marker goes
      if (it.kind === ItemKind.Coin) this.event(p, 'coin', v);
      else {
        const what = it.kind === ItemKind.Chest ? 'treasure chest' : it.kind === ItemKind.Diamond ? '💎 DIAMOND LEVI COIN' : it.kind === ItemKind.Bag ? 'coin bag' : it.meteor ? 'meteor crystal' : inZone(it.x, it.z, VOLCANO) ? 'magma crystal' : inZone(it.x, it.z, ICE) ? 'ice crystal' : 'star crystal';
        this.send(p, { t: 'gain', amount: v, x: it.x, y: it.y + 1.5, z: it.z, what });
        if (it.kind === ItemKind.Chest) this.event(p, 'chest');
        if (it.kind === ItemKind.Crystal) { this.event(p, 'crystal'); if (it.meteor) this.event(p, 'meteor'); if (inZone(it.x, it.z, VOLCANO)) this.event(p, 'magma_crystal'); if (inZone(it.x, it.z, ICE)) this.event(p, 'ice_crystal'); }
        if (it.kind === ItemKind.Diamond) { this.event(p, 'diamond'); this.sys(`💎 ${p.profile.name} found a Diamond Levi Coin!`); }
        // coin missions count every coin found (chests, crystals, diamonds, bags) — but never a bag that a player dropped
        // (it was counted before: two friends could pass one bag to and fro),
        // and not the find that just finished another mission
        if (!dropped && p.profile.mission.i === mi) this.event(p, 'coin', v);
      }
    }
    // rover ramming
    if (p.rover && !p.profile.peace) {
      const v = Math.hypot(p.x - p.prevX, p.z - p.prevZ) / DT;
      if (v > 8) for (const b of this.bots) {
        if (!b.alive || (b as any).rammedAt > t - 1) continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z);
        if (d > (b.kind === BotKind.Overlord ? 3.6 : 2.4)) continue;
        (b as any).rammedAt = t;
        b.hp -= b.kind === BotKind.Overlord ? 3 : 2; b.vx += (b.x - p.x) / (d || 1) * 18; b.vz += (b.z - p.z) / (d || 1) * 18; b.windupUntil = 0;
        this.broadcast({ t: 'zap', id: p.id, from: [r2(p.x), r2(p.y + 0.6), r2(p.z)], to: [r2(b.x), r2(b.y + 0.6), r2(b.z)], hit: true, kind: 'pet' });
        if (b.kind === BotKind.Overlord) (b.hurtBy ??= new Set()).add(p.profile.name.toLowerCase());
        if (b.hp <= 0) this.killBot(b, p);
      }
    }
    p.prevX = p.x; p.prevZ = p.z;
    // pet drone
    if (p.st.petEvery && t >= p.petNext) {
      p.petNext = t + p.st.petEvery;
      let best: Item | null = null, bd = 14;
      for (const it of this.items.values()) {
        if (it.kind !== ItemKind.Coin) continue;
        const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < bd) { bd = d; best = it; }
      }
      if (best) {
        this.removeItem(best, p.id);
        gained += this.addCoins(p, best.value); this.event(p, 'coin', best.value);
        this.broadcast({ t: 'zap', id: p.id, from: [r2(p.x), r2(p.y + 2.6), r2(p.z)], to: [r2(best.x), r2(best.y), r2(best.z)], hit: false, kind: 'pet' });
      }
    }
    if (p.st.petZaps && t >= p.petZapNext && !p.profile.peace) {
      p.petZapNext = t + 3;
      const b = this.bots.find(b => b.alive && Math.hypot(b.x - p.x, b.z - p.z) < 10);
      if (b) {
        b.hp -= 1;
        this.broadcast({ t: 'zap', id: p.id, from: [r2(p.x), r2(p.y + 2.6), r2(p.z)], to: [r2(b.x), r2(b.y + 0.8), r2(b.z)], hit: true, kind: 'pet' });
        if (b.hp <= 0) this.killBot(b, p);
      }
    }
    if (gained) { this.store.markDirty(); this.sendYou(p); }
    // lava burns
    if (Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) < 9 && p.y < LAVA_Y + 0.8 && p.invulnUntil <= t) {
      this.hurt(p, 1, (p.x - VOLCANO.x) * 0.5, (p.z - VOLCANO.z) * 0.5);
      this.send(p, { t: 'kb', vx: (VOLCANO.x - p.x) * -1.5, vy: 14, vz: (VOLCANO.z - p.z) * -1.5 });
    }
    // exploration
    if (inGlow(p.x)) continue; // 🌗 the other side has the same hills, but it is not one of the areas of the missions
    if (t >= p.biomeCheck) {
      if (Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) < 19 && p.y > heightAt(VOLCANO.x + 13, VOLCANO.z) - 4) { if (wants(currentMission(p.profile.mission), p.profile.mission, 'volcano_rim')) { this.event(p, 'volcano_rim'); this.sendYou(p); } }
      p.biomeCheck = t + 1;
      const h = heightAt(p.x, p.z);
      if (onTide(p.x, p.z)) {
        // 🐚 Tide Shore: remembered as visited, but it is NOT one of the areas of the 'Scout Report' mission (no biome_new)
        const there = h > 0.3 || poolAt(p.x, p.z, POOL_RIM) >= 0; // on its land or in a pool, not swimming past
        if (there && !p.shoreIn) { p.shoreIn = true; this.metric(p, 'shore_enter'); }
        if (there && !p.profile.biomes.includes(TIDE_BIOME)) { p.profile.biomes.push(TIDE_BIOME); this.dirty(p); }
      } else if (h > 1.2 && Math.hypot(p.x, p.z) > 30) {
        const b = biomeAt(p.x, p.z);
        if (!p.profile.biomes.includes(b)) { p.profile.biomes.push(b); this.store.markDirty(); this.sendYou(p); }
      }
      // 'Scout Report': areas seen before the mission count too
      if (wants(currentMission(p.profile.mission), p.profile.mission, 'biome_new')) { const n = [0, 1, 2].filter(b => p.profile.biomes.includes(b)).length; if (n > p.profile.mission.p) { this.event(p, 'biome_new', n); this.sendYou(p); } }
      // 'Stage Complete': a stage that was full before the mission counts too (also for a player who joins with this mission saved)
      if (wants(currentMission(p.profile.mission), p.profile.mission, 'stage_done') && this.readyFor(p).parts.some(x => x >= 25)) { this.event(p, 'stage_done'); this.sendYou(p); }
      if (h > 20 && p.y > 19 && Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) > VOLCANO.r) { if (wants(currentMission(p.profile.mission), p.profile.mission, 'summit')) { this.event(p, 'summit'); this.sendYou(p); } }
    }
  }
}

/** ⚡ seconds after the Arcade clock reaches 0 before the server ends the race (an answer on its way still counts) */
const ARCADE_GRACE = 0.3;
const BOT_VIEW = 160; // m — farther than the fog on any graphics setting
/** 📡 H10: monsters farther than this get a new position 10 times a second, not 20 (half of them on each tick) */
const BOT_NEAR = 60;
/** 📡 H10: a connection that still has this much to send (a slow Wi-Fi) skips a snapshot; the next one has the newest state anyway */
export const SNAP_BACKLOG = 64 * 1024;

function sendSnapshots(this: World) {
  const t = this.time;
  if (this.pendingAdd.length || this.pendingRem.length) {
    this.broadcast({ t: 'items', add: this.pendingAdd.length ? this.pendingAdd : undefined, rem: this.pendingRem.length ? this.pendingRem : undefined });
    this.pendingAdd = []; this.pendingRem = [];
  }
  const ps: PlayerSnap[] = [...this.players.values()].map(p => {
    const flags = (p.battle ? F.Battle : 0) | (p.cloakUntil > t ? F.Invisible : 0) | (p.hover ? F.Hover : 0) | (p.st.petEvery ? F.Pet : 0)
      | (p.frozenUntil > t ? F.Frozen : 0) | (p.emoteUntil > t ? F.Emote : 0) | (p.rover ? F.Rover : 0);
    const fp = p.profile.flyPet; // 🪰 0 for everyone without a pet out (no allocation for them)
    return [p.id, p.profile.name, p.color, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), p.life !== LifeState.Alive ? Anim.Down : p.anim, p.hearts, p.life, flags, p.st.gold, VISOR_COLORS[p.profile.look.visor], p.ride, p.profile.look.species ?? 0, p.profile.junior?.hat ?? 0, fp?.released && fp.out ? packPet(flyView(fp)) : 0];
  });
  // 📡 interest management: each player gets only the living monsters near them (the danger zones made the list long);
  // siege monsters and the boss always (the minimap shows them)
  const bots = this.bots.filter(b => b.alive).map(b => ({ b, always: !!b.siege || b.kind === BotKind.Overlord,
    json: JSON.stringify([b.id, b.kind, r2(b.x), r2(b.y), r2(b.z), r2(b.yaw), b.hp, b.maxHp, 1, b.carrying, b.frozenUntil > t ? 2 : b.windupUntil ? 1 : 0, variantOf(b.zone, !!b.leader)] satisfies BotSnap) }));
  // crew astronauts: near ones every snapshot, the far ones once a second (the client keeps every crew astronaut it has seen)
  const npcs = this.npcs.map(n => ({ n, json: JSON.stringify([n.id, n.crew, n.name, r2(n.x), r2(n.y), r2(n.z), r2(n.yaw), n.anim, n.hp, n.maxHp, n.alive ? 1 : 0, n.carrying,
    n.follow && n.followUntil > t ? n.follow : 0] satisfies NpcSnap) }));
  const head = `{"t":"snap","p":${JSON.stringify(ps)},"n":[`;
  for (const p of this.players.values()) {
    if (p.ws.readyState !== 1) continue;
    if (p.ws.bufferedAmount > SNAP_BACKLOG) { this.snapSkips++; continue; } // backpressure: never pile snapshots up for a slow client
    // far monsters: half of them (by id) get a position in each snapshot THIS player gets, the other half in the next one
    const st = this.snapState.get(p) ?? { odd: 0, npcAt: 0 };
    const odd = st.odd ^= 1, npcAll = t >= st.npcAt;
    if (npcAll) st.npcAt = t + 1 - DT / 2;
    this.snapState.set(p, st);
    const near: string[] = [], keep: number[] = [];
    for (const e of bots) {
      const d = Math.max(Math.abs(e.b.x - p.x), Math.abs(e.b.z - p.z));
      if (!e.always && d >= BOT_VIEW) continue;
      if (!e.always && d > BOT_NEAR && (e.b.id & 1) !== odd) keep.push(e.b.id); // far: still there, new position in the next snapshot
      else near.push(e.json);
    }
    const ns = npcAll ? npcs : npcs.filter(e => Math.abs(e.n.x - p.x) < BOT_VIEW && Math.abs(e.n.z - p.z) < BOT_VIEW);
    p.ws.send(`${head}${ns.map(e => e.json).join(',')}],"b":[${near.join(',')}]${keep.length ? `,"k":[${keep.join(',')}]` : ''}}`);
  }
  if (Math.round(t * TICK_HZ) % (TICK_HZ * 2) === 0) {
    this.broadcast({ t: 'board', rows: [...this.players.values()].map(p => [p.profile.name, p.profile.coins + p.profile.vault, p.color, p.battle, this.clanOf(p.profile.name)?.id ?? 0, inGlow(p.x) ? GLOW_BIOME : onTide(p.x, p.z) ? TIDE_BIOME : inSafe(p.x, p.z) ? -1 : biomeAt(p.x, p.z)] as BoardRow) });
    for (const p of this.players.values()) if (this.team || p.cdCloak > t || p.cdFreeze > t || p.cdTeleport > t) this.sendYou(p);
  }
}

/** 🐚 Tide Shore: "I found this". The player must stand within SHORE_REACH of the spot; everything is per player and
 *  safe to send again (a set, and two pay-once flags). No answer on a refusal; a change comes back in `you.shore`. */
function onShore(this: World, p: Player, kind: ShoreKind, i: number) {
  if (!NEW_LANDS || !shoreAllowed(p.shoreGuard ??= { times: [] })) return;
  const spot = shoreSpot(kind, i, p);
  if (!spot || Math.hypot(p.x - spot.x, p.z - spot.z) > SHORE_REACH) return;
  const s = p.profile.shore ??= emptyShore();
  const pay = (n: number, what: string) => { p.profile.coins += n; p.profile.stats.coins += n; this.send(p, { t: 'gain', amount: n, x: spot.x, y: p.y + 1.5, z: spot.z, what }); };
  if (kind === 'pool') {
    if (s.pools.includes(i)) return;
    s.pools.push(i);
    if (!s.gift) { s.gift = true; pay(SHORE_GIFT, 'your first tide pool'); } // once per player, whatever is sent again
    if (s.pools.length === POOL_COUNT) this.metric(p, 'shore_all_pools');
  } else if (kind === 'shell') {
    if (s.shells.includes(i)) return;
    s.shells.push(i); this.metric(p, 'shore_shell');
  } else if (kind === 'seen') {
    const id = SHORE_ANIMALS[i];
    if (s.seen.includes(id)) return;
    s.seen.push(id); this.metric(p, 'shore_seen', i);
  } else if (kind === 'arch') {
    if (s.arch) return;
    s.arch = true;
  } else {
    if (s.chest) return;
    s.chest = true; pay(SHORE_CHEST_COINS, 'the chest behind the arch');
  }
  this.dirty(p);
}

declare module '../room' {
  interface World {
    onShore: typeof onShore;
    tickPlayers: typeof tickPlayers;
    sendSnapshots: typeof sendSnapshots;
  }
}

export const playersMethods = { tickPlayers, sendSnapshots, onShore };
