// World system: movement (methods of World, split out of room.ts)
import { PLAYER } from '../../shared/config';
import { gravityAt, inBounds, onNova } from '../../shared/planets';
import { inGlow } from '../../shared/glowside';
import { FIT_MUL } from '../../shared/buildings';
import { heightAt, } from '../../shared/terrain';
import { LifeState, } from '../../shared/protocol';
import type { World } from '../room';
import type { Player, } from './common';

/** Server-side teleport: the client is moved, and inputs far from the new spot are ignored until it arrives. */
function teleport(this: World, p: Player, s: { x: number; y: number; z: number }) {
  p.x = s.x; p.y = s.y; p.z = s.z; p.prevX = s.x; p.prevZ = s.z;
  p.tpPending = { ...s, until: this.time + 3 };
  this.send(p, { t: 'tp', ...s });
}

/** How many metres a player may rise before touching the ground again (jump + air jumps + jet pack + margin). */
function riseBudget(this: World, p: Player) {
  // low gravity on Nova: jumps go higher
  return (2.6 * (p.hover ? 1.25 : 1) + p.st.airJumps * 1.8 + p.st.jetFuel * 8.5 + (p.rover ? 2 : 0)) / gravityAt(p.x) + 3;
}

function maxSpeed(this: World, p: Player) {
  const foot = PLAYER.walkSpeed * PLAYER.sprintMul * p.st.speedMul * ((p.profile.fitUntil ?? 0) > Date.now() ? FIT_MUL : 1);
  const hover = p.hover ? PLAYER.walkSpeed * p.st.hoverMul * 1.15 : 0;
  const rover = p.rover ? p.st.roverSpeed * 1.15 : 0;
  return Math.max(foot, hover, rover);
}

// ---------- messages ----------
function onInput(this: World, p: Player, x: number, y: number, z: number, yaw: number, anim: number) {
  const now = this.time;
  const elapsed = Math.min(2, Math.max(0, now - p.lastInputAt));
  p.lastInputAt = now;
  p.kbBudget = Math.max(0, p.kbBudget - elapsed * 6);
  // refill the movement allowance with time (a little extra for dashes and network jitter)
  const rate = this.maxSpeed(p) * 1.3 + 3.5;
  p.moveAllowance = Math.min(rate * 2 + 6, p.moveAllowance + rate * elapsed);
  if (p.life !== LifeState.Alive || p.frozenUntil > now || p.studying) return;
  // after a server teleport, ignore stale positions until the client has arrived
  if (p.tpPending) {
    const tp = p.tpPending;
    if (Math.hypot(x - tp.x, z - tp.z) > 8) {
      if (now > tp.until) { tp.until = now + 3; this.send(p, { t: 'tp', x: tp.x, y: tp.y, z: tp.z }); }
      return;
    }
    p.tpPending = null; p.moveAllowance = rate; p.riseLeft = this.riseBudget(p);
  }
  if (p.ride) { // passenger: must stay next to the driver
    const d = this.players.get(p.ride);
    if (!d?.rover || Math.hypot(d.x - x, d.z - z) > 6) { p.ride = 0; this.sendYou(p); }
    else { p.x = x; p.y = y; p.z = z; p.yaw = yaw; p.anim = anim | 0; p.moveAllowance = rate; return; }
  }
  const dist = Math.hypot(x - p.x, z - p.z);
  const glow = inGlow(x);
  const ground = glow ? heightAt(x, z) : Math.max(heightAt(x, z), -0.9); // 🌗 no sea on the other side: the seabed is ground
  const dy = y - p.y;
  const grounded = y - ground < 0.7;
  let bad = !inBounds(x, z, -8) || onNova(x) !== onNova(p.x) || glow !== inGlow(p.x) || y < ground - 3; // no walking between planets or sides
  if (!bad && dist > p.moveAllowance + p.kbBudget) bad = true;
  if (!bad && !grounded && dy > 0 && dy > p.riseLeft + (p.kbBudget > 0 ? 4 : 0)) bad = true;
  if (bad) { this.send(p, { t: 'tp', x: p.x, y: p.y, z: p.z }); return; }
  const used = Math.max(0, dist - p.kbBudget * 0.5);
  p.moveAllowance = Math.max(0, p.moveAllowance - used);
  if (grounded) p.riseLeft = this.riseBudget(p);
  else if (dy > 0) p.riseLeft = Math.max(0, p.riseLeft - dy);
  p.x = x; p.y = y; p.z = z; p.yaw = yaw; p.anim = anim | 0;
}

declare module '../room' {
  interface World {
    teleport: typeof teleport;
    riseBudget: typeof riseBudget;
    maxSpeed: typeof maxSpeed;
    onInput: typeof onInput;
  }
}

export const movementMethods = { teleport, riseBudget, maxSpeed, onInput };
