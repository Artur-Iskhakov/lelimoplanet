// World system: 📍 team pings (Warcraft-style): "look here!" / "danger!" on the minimap and in the world for my team.
import { WORLD_HALF } from '../../shared/config';
import { homeX } from '../../shared/glowside';
import { NOVA } from '../../shared/planets';
import type { World } from '../room';
import { r2, type Player } from './common';

const GAP = 2; // seconds between pings of one player

function onPing(this: World, p: Player, x: number, z: number) {
  if (this.time - (p.lastPingAt ?? -99) < GAP) return;
  if (Math.hypot(x - homeX(p.x), z - p.z) > 220) return; // only around you (🌗 pings use normal coordinates on both sides)
  const onHome = Math.abs(x) <= WORLD_HALF + 5 && Math.abs(z) <= WORLD_HALF + 5;
  const onLibi = Math.abs(x - NOVA.x) <= NOVA.half + 5 && Math.abs(z - NOVA.z) <= NOVA.half + 5;
  if (!onHome && !onLibi) return;
  p.lastPingAt = this.time;
  const danger = this.bots.some(b => b.alive && Math.hypot(b.x - x, b.z - z) < 12);
  const k = this.teamOf(p.profile.name);
  for (const q of this.teamPlayers(k)) this.send(q, { t: 'ping', from: p.profile.name, x: r2(x), z: r2(z), color: p.color, danger });
  this.metric(p, 'ping', 1);
}

declare module '../room' { interface World { onPing: typeof onPing } }
export const pingsMethods = { onPing };
