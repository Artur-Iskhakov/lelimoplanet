// World system: events (methods of World, split out of room.ts)
import { TICK_HZ, ISLAND_RADIUS, isNight, VOLCANO, } from '../../shared/config';
import { heightAt, } from '../../shared/terrain';
import { isSpawnable, } from '../../shared/world';
import { TEAM_QUESTS, isNewScout, } from '../../shared/missions';
import { BotKind, ItemKind, LifeState, Weather, } from '../../shared/protocol';
import type { World } from '../room';
import { rand, r2, } from './common';

// ---------- world events ----------
function updateEnv(this: World) {
  const night = isNight(this.phase);
  if (night !== this.night) {
    this.night = night;
    if (night) { this.nightStartMs = Date.now(); this.nightNo++; }
    this.recompute(); // batteries take over at night, panels in the morning
    if (night) {
      this.sys('🌙 Night falls… Shadow creatures are coming out!');
      for (const p of this.players.values()) p.nightWatch = p.life === LifeState.Alive;
      for (const p of this.players.values()) if (isNewScout(p.profile.mission) && !p.little) this.send(p, { t: 'radio', title: 'It is getting dark', text: 'Shadow creatures come out at night. They cannot enter the plaza.', goal: 'Stay on the plaza until morning, or be brave and careful!' });
      for (let i = 0; i < 8; i++) { const s = this.randomSpot(35, ISLAND_RADIUS - 15); this.addBot(BotKind.Shadow, s.x, s.z, true); }
      this.startNpcRaids();
      this.nightMeteors();
    } else {
      this.sys('☀️ Morning! The shadows run away.');
      for (const b of this.bots) if (b.temp && b.kind === BotKind.Shadow && b.alive) this.broadcast({ t: 'poof', x: b.x, y: b.y + 0.8, z: b.z, color: 0xb04fff });
      this.bots = this.bots.filter(b => !(b.temp && b.kind === BotKind.Shadow));
      for (const p of this.players.values()) if (p.nightWatch) { p.nightWatch = false; this.event(p, 'survive_night'); this.sendYou(p); }
    }
    this.broadcast({ t: 'env', phase: this.phase, weather: this.weather });
  }
  if (this.time >= this.nextWeatherAt && !process.env.LEO_WEATHER) {
    const r = Math.random();
    this.weather = r < 0.55 ? Weather.Clear : r < 0.88 ? Weather.Rain : Weather.Storm;
    this.nextWeatherAt = this.time + rand(140, 280);
    this.broadcast({ t: 'env', phase: this.phase, weather: this.weather });
  }
  if (Math.round(this.time * TICK_HZ) % (TICK_HZ * 10) === 0) this.broadcast({ t: 'env', phase: this.phase, weather: this.weather });
  // meteors
  if (!this.meteor && this.time >= this.nextMeteorAt && this.players.size) {
    const s = this.randomSpot(30, 120);
    this.meteor = { x: s.x, z: s.z, at: this.time + 7 };
    this.broadcast({ t: 'meteor', x: r2(s.x), y: r2(heightAt(s.x, s.z)), z: r2(s.z), eta: 7 });
    this.sys('☄️ METEOR INCOMING! Look at the sky — run to the crash site!');
  }
  if (this.meteor && this.time >= this.meteor.at) {
    const { x, z } = this.meteor; this.meteor = null;
    this.nextMeteorAt = this.time + rand(150, 260);
    this.broadcast({ t: 'impact', x: r2(x), y: r2(heightAt(x, z)), z: r2(z) });
    for (let i = 0; i < 2; i++) this.dropItem(ItemKind.Crystal, { x: x + rand(-2, 2), z: z + rand(-2, 2) }, 10, true);
    this.scatterCoins(x, z, 8);
    if (Math.random() < 0.3) this.dropItem(ItemKind.Diamond, { x: x + rand(-1.5, 1.5), z: z + rand(-1.5, 1.5) });
    for (const p of this.players.values()) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < 8) this.hurt(p, 1, ((p.x - x) / (d || 1)) * 14, ((p.z - z) / (d || 1)) * 14, undefined, { x, z });
    }
  }
  // volcano eruptions
  if (this.time >= this.nextEruptAt && this.players.size) {
    this.nextEruptAt = this.time + rand(170, 280);
    const list: [number, number, number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, d = rand(14, 50);
      const x = VOLCANO.x + Math.cos(a) * d, z = VOLCANO.z + Math.sin(a) * d, delay = rand(1.5, 6);
      list.push([r2(x), r2(Math.max(heightAt(x, z), 0)), r2(z), r2(delay)]);
      this.bombs.push({ x, z, at: this.time + delay });
    }
    this.broadcast({ t: 'erupt', bombs: list });
    this.sys('🌋 The VOLCANO is erupting! Lava bombs are falling around it.');
  }
  for (let i = this.bombs.length - 1; i >= 0; i--) {
    const b = this.bombs[i]; if (this.time < b.at) continue;
    this.bombs.splice(i, 1);
    for (const p of this.players.values()) {
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < 3.5) this.hurt(p, 1, ((p.x - b.x) / (d || 1)) * 12, ((p.z - b.z) / (d || 1)) * 12, undefined, b);
    }
    if (Math.random() < 0.3 && isSpawnable(b.x, b.z)) this.dropItem(ItemKind.Crystal, { x: b.x, z: b.z }, 15);
  }
  // Meteor Overlord (boss)
  this.updateBoss();
  // team quests
  if (!this.team && this.time >= this.nextTeamAt && this.players.size) {
    const def = TEAM_QUESTS[Math.floor(Math.random() * TEAM_QUESTS.length)];
    this.team = { def, prog: 0, who: new Set(), endsAt: this.time + 600 };
    this.sys(`🤝 New team quest: ${def.goal}! Reward +${def.reward} for everyone who helps.`);
    for (const p of this.players.values()) this.sendYou(p);
  }
  if (this.team && this.time > this.team.endsAt) { this.team = null; this.nextTeamAt = this.time + 30; }
}

declare module '../room' {
  interface World {
    updateEnv: typeof updateEnv;
  }
}

export const eventsMethods = { updateEnv };
