// World system: 🪐 flights between Leo Planet and Nova, and the first colonies on Nova.
import { isBroken } from '../../shared/buildings';
import { FLY_FUEL, LIBI_STAGES, NOVA, onNova } from '../../shared/planets';
import { heightAt } from '../../shared/terrain';
import { LifeState } from '../../shared/protocol';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import { rand, type Player } from './common';

const FUEL = Number(process.env.LEO_FLY_FUEL ?? FLY_FUEL);

/** E next to your team's Landing Pad (a ship has landed there): fly to Nova for rocket fuel. On Nova, E at the spaceport: fly home. */
function onFly(this: World, p: Player) {
  if (p.life !== LifeState.Alive || p.studying || p.ride || p.rover) return;
  if (onNova(p.x)) {
    if (Math.hypot(p.x - NOVA.x, p.z - NOVA.z) > NOVA.portR + 2) return this.err(p, 'Walk to the spaceport in the middle of Nova to fly home.');
    const k = this.teamOf(p.profile.name), pad = this.teamPad(k); // always a pad on Leo Planet
    const to = pad && !isBroken(pad) ? { x: pad.x + 4.5, z: pad.z } : this.spawnPoint();
    this.flyTo(p, to.x, to.z, 0);
    return;
  }
  const k = this.teamOf(p.profile.name), st = this.teamState(k), tf = this.teamFn();
  const pads = this.save.data.modules.filter(m => m.type === 'pad' && tf(m.owner) === k && Math.hypot(m.x - p.x, m.z - p.z) <= 6);
  const pad = pads.find(m => !isBroken(m)) ?? pads[0];
  if (!pad) return this.err(p, 'Rockets start from your team\'s Landing Pad.');
  if (isBroken(pad)) return this.err(p, 'Your Landing Pad is broken — repair it first (E).');
  if (!st.landed) return this.err(p, 'Your team has no rocket yet — land your first ship (100% readiness) to get one.');
  const res = (st.res ??= { ore: 0, ice: 0, fuel: 0 });
  if (res.fuel < FUEL) return this.err(p, `A flight to Libi Planet needs ${FUEL} ⛽ rocket fuel (your team has ${res.fuel}). Make fuel: Mine on ice + Fuel Plant.`);
  res.fuel -= FUEL; this.save.markDirty();
  const a = Math.random() * Math.PI * 2;
  this.flyTo(p, NOVA.x + Math.cos(a) * rand(4, 9), NOVA.z + Math.sin(a) * rand(4, 9), 1);
  this.updateTeams(true); // the storage changed
}

function flyTo(this: World, p: Player, x: number, z: number, planet: 0 | 1) {
  const y = Math.max(heightAt(x, z), 0) + 0.5;
  this.send(p, { t: 'travel', planet });
  this.teleport(p, { x, y, z });
  this.sys(planet ? `🚀 ${p.profile.name} flew to LIBI PLANET!` : `🚀 ${p.profile.name} flew home to Leo Planet.`);
  log.event(`[fly] ${ltag(p.profile.name)} → ${planet ? 'Libi' : 'Leo'}`);
  if (planet) this.event(p, 'biome_new');
}

/** 🚩 Colonies on Libi Planet grow: ⛺ Outpost → 🏘️ Town → 🏙️ City (from the team's working buildings there, see updateTeams).
 *  When a team reaches a new stage, its online players get the stage reward — each player once per stage, whatever the team
 *  (clan-hopping can't farm it). The very first colony on the planet pays the Outpost reward twice. */
function checkNovaColonies(this: World) {
  const founded = (this.save.data.novaColonies ??= []);
  for (const [k, v] of this.readyByTeam) {
    const st = this.teamState(k), stage = v.libi ?? 0, from = st.libi ?? 0;
    if (stage <= from) continue;
    st.libi = stage; this.save.markDirty();
    const firstEver = from === 0 && founded.length === 0;
    if (!founded.includes(k)) founded.push(k);
    const l = this.teamLabel(k), S = LIBI_STAGES[stage - 1];
    this.sys(`🚩 [${l.tag}] ${l.name}: ${S.icon} ${S.name.toUpperCase()} on LIBI PLANET!${firstEver ? ' The FIRST colony on a new planet!' : ''}`);
    for (const p of this.teamPlayers(k)) {
      const paid = Math.max(p.profile.libiPaid ?? 0, p.profile.novaPaid ? 1 : 0);
      let amt = 0;
      for (let n = paid + 1; n <= stage; n++) amt += LIBI_STAGES[n - 1].reward * (n === 1 && firstEver ? 2 : 1);
      if (!amt) continue;
      p.profile.libiPaid = stage; this.store.markDirty(p.profile.name);
      p.profile.vault += amt; this.send(p, { t: 'gain', amount: amt, x: p.x, y: p.y + 2.5, z: p.z, what: `LIBI ${S.name.toUpperCase()}` }); this.sendYou(p);
    }
  }
}

declare module '../room' {
  interface World { onFly: typeof onFly; flyTo: typeof flyTo; checkNovaColonies: typeof checkNovaColonies }
}

export const planetsMethods = { onFly, flyTo, checkNovaColonies };
