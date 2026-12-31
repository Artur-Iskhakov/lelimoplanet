// World system: 🌗 the flip (docs/specs/glowside.md, slice 2). A flipped player stands GLOW_DX metres to the west of the same spot,
// so the systems of the normal side never meet them. Going in has rules (flipBlocker); going home is NEVER refused.
import { inBounds, onNova } from '../../shared/planets';
import { biomeAt, heightAt, slopeAt } from '../../shared/terrain';
import { resolveCollision } from '../../shared/world';
import { FLIP_PAUSE, GLOWSIDE, LAND_CLEAR, flipBlocker, homeX, inGlow, sideX, stoneAt } from '../../shared/glowside';
import { PEARLS, PEARL_COINS, PEARL_REACH } from '../../shared/glowFinds';
import { CALL_COINS, CREATURE_COINS, FLOWER_COINS, callStep, callView, canFind, type GlowCallAct, type GlowFindKind } from '../../shared/glowLife';
import type { GlowFindsView } from '../../shared/glowFinds';
import { dayKey } from '../../shared/arcade';
import { isHostile } from '../../shared/crews';
import { LifeState } from '../../shared/protocol';
import { shoreAllowed } from '../guard';
import type { World } from '../room';
import { BOT_DEF, type Player } from './common';

/** Nobody lands this near to a building of another team (m): walking through on the other side must not open a walled base. */
const BASE_CLEAR = 16;
/** Search step (m) and how far to look: every point of the map has a beach nearer than this. */
const STEP = 2, FAR = 420;

/** Where a player who goes home from (x, z) lands: the same spot when it is dry, flat, free, calm and outside the danger zones, else the nearest spot that is. */
function landingFor(this: World, p: Player, x: number, z: number): { x: number; y: number; z: number } {
  const team = this.teamOf(p.profile.name), tf = this.teamFn();
  const danger: { x: number; z: number; r: number }[] = [];
  for (const b of this.bots) if (b.alive && BOT_DEF[b.kind].dmg > 0) danger.push({ x: b.x, z: b.z, r: LAND_CLEAR });
  for (const n of this.npcs) if (n.alive) danger.push({ x: n.x, z: n.z, r: n.raid || isHostile(n.crew, p.profile.friends[n.crew], this.night) ? LAND_CLEAR : 2 });
  for (const m of this.save.data.modules) if (!onNova(m.x) && tf(m.owner) !== team) danger.push({ x: m.x, z: m.z, r: BASE_CLEAR });
  for (const b of this.bombs) danger.push({ x: b.x, z: b.z, r: 5 });
  if (this.meteor) danger.push({ x: this.meteor.x, z: this.meteor.z, r: 10 });
  const good = (px: number, pz: number) => {
    const b = biomeAt(px, pz); if (b === 3 || b === 4) return false; // the Volcano and Ice Island: monsters hunt in packs there, nobody is dropped into that
    if (!inBounds(px, pz, 2) || onNova(px) || heightAt(px, pz) < 0.3 || slopeAt(px, pz) > 0.9) return false;
    for (const d of danger) if (Math.abs(d.x - px) < d.r && Math.abs(d.z - pz) < d.r && Math.hypot(d.x - px, d.z - pz) < d.r) return false;
    const c = resolveCollision(px, pz, 0.6);
    return Math.hypot(c.x - px, c.z - pz) < 0.01;
  };
  const at = (px: number, pz: number) => ({ x: px, y: heightAt(px, pz) + 0.3, z: pz });
  if (good(x, z)) return at(x, z);
  for (let r = STEP; r <= FAR; r += r < 40 ? STEP : STEP * 2) {
    const n = Math.min(120, Math.ceil((Math.PI * 2 * r) / STEP));
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (good(px, pz)) return at(px, pz); }
  }
  return this.spawnPoint(); // a planet full of monsters: the plaza is always safe
}

function onFlip(this: World, p: Player, to: number) {
  if (!GLOWSIDE) return;
  if (to === 0) {
    if (!inGlow(p.x)) return; // already home (the message came twice)
    p.flipHomeAt = this.time;
    this.teleport(p, this.landingFor(p, homeX(p.x), p.z));
    this.metric(p, 'glow_home');
    return;
  }
  if (inGlow(p.x)) return;
  const why = flipBlocker({
    alive: p.life === LifeState.Alive, frozen: p.frozenUntil > this.time, riding: p.rover || !!p.ride, studying: p.studying, battle: p.battle,
    sinceHit: this.time - p.lastHitAt, sinceHome: this.time - (p.flipHomeAt ?? -FLIP_PAUSE), atStone: !onNova(p.x) && stoneAt(p.x, p.z) >= 0,
  });
  if (why) return this.err(p, why);
  p.hover = false; p.hunter = undefined; p.training = null;
  for (const n of this.npcs) if (n.follow === p.id) n.follow = 0; // a crew astronaut who walks with me goes back to its own things
  this.teleport(p, { x: sideX(p.x, true), y: heightAt(p.x, p.z) + 0.05, z: p.z });
  this.metric(p, 'glow_enter');
  this.sendYou(p); // hover is off now
}

/** 🌗 "I picked up pearl i": only on the other side, only near it, paid once per pearl and player. No answer on a refusal; a find comes back in `you.glow`. */
function onPearl(this: World, p: Player, i: number) {
  if (!GLOWSIDE || !shoreAllowed(p.pearlGuard ??= { times: [] })) return;
  const at = PEARLS[i];
  if (!at || !inGlow(p.x) || Math.hypot(homeX(p.x) - at.x, p.z - at.z) > PEARL_REACH) return;
  const found = (p.profile.glow ??= { pearls: [] }).pearls;
  if (found.includes(i)) return;
  found.push(i);
  this.glowPay(p, PEARL_COINS, 'a glow pearl');
  this.metric(p, 'glow_pearl', i);
  this.dirty(p);
}

function glowPay(this: World, p: Player, n: number, what: string) {
  p.profile.coins += n; p.profile.stats.coins += n;
  this.send(p, { t: 'gain', amount: n, x: p.x, y: p.y + 1.5, z: p.z, what });
}

/** 🌗 "I opened flower i" / "I met creature i" (slice 3b): the same rules as a pearl. */
function onGlowFind(this: World, p: Player, k: GlowFindKind, i: number) {
  if (!GLOWSIDE || !shoreAllowed(p.pearlGuard ??= { times: [] }) || !inGlow(p.x) || !canFind(k, i, homeX(p.x), p.z)) return;
  const g = (p.profile.glow ??= { pearls: [] }), list = k === 'flower' ? (g.flowers ??= []) : (g.seen ??= []);
  if (list.includes(i)) return;
  list.push(i);
  if (k === 'flower') this.glowPay(p, FLOWER_COINS, 'a striped flower'); else this.glowPay(p, CREATURE_COINS, 'a new friend');
  this.metric(p, k === 'flower' ? 'glow_flower' : 'glow_creature', i);
  this.dirty(p);
}

/** 📻 Dr. Molly's one call on Glowside: yes, no (or leave it), or "the group reached flower i". Paid once in a lifetime of the player. */
function onGlowCall(this: World, p: Player, act: GlowCallAct, i: number) {
  if (!GLOWSIDE || !inGlow(p.x)) return;
  if (act === 'led' && !shoreAllowed(p.pearlGuard ??= { times: [] })) return;
  const g = (p.profile.glow ??= { pearls: [] }), next = callStep(g.call, g.flowers?.length ?? 0, dayKey(new Date(Date.now())), act, i, homeX(p.x), p.z);
  if (!next) return;
  g.call = next;
  if (next.s === 'done') this.glowPay(p, CALL_COINS, "Dr. Molly's call");
  this.dirty(p);
}
const glowView = (p: Player): GlowFindsView => { const g = p.profile.glow, flowers = g?.flowers ?? []; return { pearls: g?.pearls ?? [], flowers, seen: g?.seen ?? [], call: callView(g?.call, flowers.length, dayKey(new Date(Date.now()))) }; };

declare module '../room' {
  interface World { onPearl: typeof onPearl; glowPay: typeof glowPay; onGlowFind: typeof onGlowFind; onGlowCall: typeof onGlowCall; glowView: typeof glowView; onFlip: typeof onFlip; landingFor: typeof landingFor }
}
export const glowsideMethods = { onFlip, onPearl, glowPay, onGlowFind, onGlowCall, glowView, landingFor };
