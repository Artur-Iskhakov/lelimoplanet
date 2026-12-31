// World system: items (methods of World, split out of room.ts)
import { ISLAND_RADIUS, VOLCANO, ICE, } from '../../shared/config';
import { heightAt, slopeAt, } from '../../shared/terrain';
import { NOVA, onNova } from '../../shared/planets';
import { groves, isSpawnable, resolveCollision, } from '../../shared/world';
import { NEW_LANDS, SHORE_COINS_MAX, TIDE, onTide } from '../../shared/shore';
import { ItemKind, } from '../../shared/protocol';
import type { World } from '../room';
import { log } from '../log';
import { ZONE_COIN_VALUE } from '../../shared/danger';
import { rand, r2, inZone, COIN_TARGET, CRYSTAL_TARGET, CHEST_TARGET, LOOT_MAX, LOOT_TTL, ZONE_COINS, ZONE_CRYSTALS, type Item } from './common';

/** A spawnable point inside a zone (volcano / ice) between minR and maxR from its centre. */
function zoneSpot(this: World, c: { x: number; z: number; r: number }, minR: number, maxR: number) {
  for (let k = 0; k < 200; k++) {
    const a = Math.random() * Math.PI * 2, d = rand(minR, maxR);
    const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    if (isSpawnable(x, z)) return { x, z };
  }
  return { x: c.x + minR, z: c.z };
}

/** 🐚 A dry, flat, free point on Tide Shore (isSpawnable is false there on purpose: nothing else spawns on the island). */
function tideSpot() {
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * Math.PI * 2, d = rand(6, TIDE.r - 22);
    const x = TIDE.x + Math.cos(a) * d, z = TIDE.z + Math.sin(a) * d;
    if (heightAt(x, z) < 0.6 || slopeAt(x, z) > 0.8) continue;
    const p = resolveCollision(x, z, 0.8);
    if (Math.abs(p.x - x) < 1e-3 && Math.abs(p.z - z) < 1e-3) return { x, z };
  }
  return null;
}

function randomSpot(this: World, minD: number, maxD: number) {
  for (let k = 0; k < 200; k++) {
    const a = Math.random() * Math.PI * 2, d = rand(minD, maxD);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (isSpawnable(x, z)) return { x, z };
  }
  return { x: 20, z: 20 };
}

function spawnItem(this: World, kind: ItemKind, at?: { x: number; z: number }, value?: number, meteor = false) {
  let p = at;
  if (!p) {
    if (kind === ItemKind.Crystal) {
      const g = groves[Math.floor(Math.random() * groves.length)];
      for (let k = 0; k < 30; k++) { const c = { x: g.x + rand(-12, 12), z: g.z + rand(-12, 12) }; if (isSpawnable(c.x, c.z)) { p = c; break; } }
    }
    if (!p) p = this.randomSpot(kind === ItemKind.Chest || kind === ItemKind.Diamond ? 50 : 22, ISLAND_RADIUS - 10);
  }
  const ground = Math.max(heightAt(p.x, p.z), 0);
  const it: Item = { id: this.nextItemId++, kind, x: p.x, z: p.z, y: ground + (kind === ItemKind.Chest || kind === ItemKind.Bag ? 0 : 1), meteor,
    value: value ?? (kind === ItemKind.Coin ? 1 : kind === ItemKind.Crystal ? 10 : kind === ItemKind.Diamond ? 100 : Math.round(rand(20, 45))) };
  this.items.set(it.id, it);
  this.pendingAdd.push([it.id, it.kind, r2(it.x), r2(it.y), r2(it.z), it.value]);
  return it;
}

function removeItem(this: World, it: Item, by: number) { this.items.delete(it.id); this.pendingRem.push([it.id, by]); }

/** Loot dropped on the ground (monsters, meteors, knock-outs): it expires and is capped, see LOOT_TTL / LOOT_MAX.
 *  keep = never removed by the cap (boss loot); Bags and Diamonds are always kept. */
function dropItem(this: World, kind: ItemKind, at: { x: number; z: number }, value?: number, meteor = false, keep = false) {
  const it = this.spawnItem(kind, at, value, meteor);
  it.dropAt = this.time;
  if (keep) it.keep = true;
  return it;
}

/** Dropped coins and crystals: the only loot the TTL and the cap may remove (a knock-out Bag, Diamonds, boss loot stay). */
const expirable = (it: Item) => it.dropAt !== undefined && (it.kind === ItemKind.Coin || it.kind === ItemKind.Crystal);
let lastLootWarn = -Infinity;

/** Old dropped coins and crystals vanish; above LOOT_MAX of them the oldest go. Returns how many were removed. */
function expireLoot(this: World) {
  const t = this.time;
  let capped = 0, kept = 0, gone = 0;
  for (const it of this.items.values()) {
    if (it.dropAt === undefined) continue;
    if (expirable(it) && t - it.dropAt > LOOT_TTL) { this.removeItem(it, 0); gone++; continue; }
    if (expirable(it) && !it.keep) capped++; else kept++;
  }
  if (capped > LOOT_MAX) { // a Map keeps insertion order: the first dropped items are the oldest
    for (const it of this.items.values()) {
      if (capped <= LOOT_MAX) break;
      if (!expirable(it) || it.keep) continue;
      this.removeItem(it, 0); capped--; gone++;
    }
  }
  // protected loot (Bags, Diamonds, boss loot) may go over the cap: allowed, but say so (counts only, at most every 10 game minutes)
  if (capped + kept > LOOT_MAX && t - lastLootWarn > 600) { lastLootWarn = t; log.warn(`[loot] ${capped + kept} dropped items on the ground (cap ${LOOT_MAX} for coins and crystals; ${kept} protected)`); }
  return gone;
}

function refill(this: World) {
  this.expireLoot();
  const count = [0, 0, 0, 0, 0];
  const zc = new Map<object, [number, number]>([[VOLCANO, [0, 0]], [ICE, [0, 0]]]);
  let novaCoins = 0, novaCrystals = 0, tide = 0;
  for (const it of this.items.values()) {
    if (onTide(it.x, it.z)) { tide++; continue; } // 🐚 the island has its own counter (every item there counts)
    if (onNova(it.x)) { if (it.kind === ItemKind.Coin) novaCoins++; if (it.kind === ItemKind.Crystal) novaCrystals++; continue; }
    const z = inZone(it.x, it.z, VOLCANO) ? VOLCANO : inZone(it.x, it.z, ICE) ? ICE : null;
    if (z) { const c = zc.get(z)!; if (it.kind === ItemKind.Coin) c[0]++; if (it.kind === ItemKind.Crystal) c[1]++; continue; }
    count[it.kind]++;
  }
  for (const [z, c] of zc) {
    const zone = z as typeof VOLCANO;
    if (c[0] < ZONE_COINS) this.spawnItem(ItemKind.Coin, this.zoneSpot(zone, 18, zone.r - 16), ZONE_COIN_VALUE);
    if (c[1] < ZONE_CRYSTALS && Math.random() < 0.25) this.spawnItem(ItemKind.Crystal, this.zoneSpot(zone, 18, zone.r - 16), zone === VOLCANO ? 15 : 12);
  }
  // 🪐 Nova has its own coins and crystals (only while someone is there)
  if ([...this.players.values()].some(p => onNova(p.x))) {
    const nova = { x: NOVA.x, z: NOVA.z, r: NOVA.r };
    if (novaCoins < 30) this.spawnItem(ItemKind.Coin, this.zoneSpot(nova, NOVA.portR + 6, NOVA.r - 18));
    if (novaCrystals < 5 && Math.random() < 0.25) this.spawnItem(ItemKind.Crystal, this.zoneSpot(nova, NOVA.portR + 10, NOVA.r - 18), 15);
  }
  // 🐚 Tide Shore: coins of value 1, never more than SHORE_COINS_MAX items on the island, and only while someone is there
  if (NEW_LANDS && [...this.players.values()].some(p => onTide(p.x, p.z))) {
    for (let i = 0; i < 4 && tide + i < SHORE_COINS_MAX; i++) { const s = tideSpot(); if (s) this.spawnItem(ItemKind.Coin, s, 1); }
  }
  for (let i = 0; i < 6 && count[0] + i < COIN_TARGET; i++) this.spawnItem(ItemKind.Coin);
  if (count[1] < CRYSTAL_TARGET && Math.random() < 0.3) this.spawnItem(ItemKind.Crystal);
  if (count[2] < CHEST_TARGET && Math.random() < 0.15) this.spawnItem(ItemKind.Chest);
  if (count[3] < 1 && Math.random() < 0.03) this.spawnItem(ItemKind.Diamond);
}

function scatterCoins(this: World, x: number, z: number, n: number, value = 1, keep = false) {
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 10; k++) {
      const c = { x: x + rand(-2.5, 2.5), z: z + rand(-2.5, 2.5) };
      if (heightAt(c.x, c.z) > 0.2) { this.dropItem(ItemKind.Coin, c, value, false, keep); break; }
    }
  }
}

declare module '../room' {
  interface World {
    zoneSpot: typeof zoneSpot;
    randomSpot: typeof randomSpot;
    spawnItem: typeof spawnItem;
    removeItem: typeof removeItem;
    dropItem: typeof dropItem;
    expireLoot: typeof expireLoot;
    refill: typeof refill;
    scatterCoins: typeof scatterCoins;
  }
}

export const itemsMethods = { zoneSpot, randomSpot, spawnItem, removeItem, dropItem, expireLoot, refill, scatterCoins };
