
import { missionAt, STORY, type MissionEvent, } from '../../shared/missions';
import type { World } from '../room';
import type { Player, } from './common';

// ---------- missions ----------
function event(this: World, p: Player, ev: MissionEvent, n = 1) {
  const prof = p.profile;
  const m = missionAt(prof.mission.i);
  if (m.event === ev || (m.event === 'kill_any' && ev.startsWith('kill_'))) {
    prof.mission.p = m.state ? Math.max(prof.mission.p, Math.min(m.count, n)) : Math.min(m.count, prof.mission.p + n);
    if (prof.mission.p >= m.count) {
      let rewardText = '';
      if (m.reward) { prof.coins += m.reward; rewardText = `+${m.reward} Levi Coins`; }
      if (m.diamond) { prof.vault += 100; rewardText = '💎 Diamond Levi Coin (100) sent to your Vault'; }
      prof.mission = { i: prof.mission.i + 1, p: 0 };
      const next = missionAt(prof.mission.i);
      this.send(p, { t: 'radio', title: next.title, text: next.radio, goal: next.goal, done: `✅ ${m.title} complete! ${rewardText}` });
      if (prof.mission.i === STORY.length) this.sys(`🏆 ${prof.name} finished the HQ story missions!`);
    }
    this.store.markDirty();
  }
  if (this.team && (this.team.def.event === ev || (this.team.def.event === 'kill_any' && ev.startsWith('kill_')))) {
    this.team.prog = Math.min(this.team.def.count, this.team.prog + n);
    this.team.who.add(p.id);
    if (this.team.prog >= this.team.def.count) {
      for (const id of this.team.who) {
        const q = this.players.get(id); if (!q) continue;
        q.profile.coins += this.team.def.reward;
        this.send(q, { t: 'gain', amount: this.team.def.reward, x: q.x, y: q.y + 2.4, z: q.z, what: 'team quest' });
        this.sendYou(q);
      }
      this.sys(`🤝 Team quest done: ${this.team.def.title.replace('Team: ', '')}! Everyone who helped gets +${this.team.def.reward}.`);
      this.team = null; this.nextTeamAt = this.time + 45;
      this.store.markDirty();
    }
  }
}

declare module '../room' {
  interface World {
    event: typeof event;
  }
}

export const missionsMethods = { event };
