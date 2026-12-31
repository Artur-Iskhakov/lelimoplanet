
import { advance, bonusChoices, counts, currentMission, STORY, wants, type MissionEvent, } from '../../shared/missions';
import type { World } from '../room';
import type { Player, } from './common';

// ---------- missions ----------
function event(this: World, p: Player, ev: MissionEvent, n = 1) {
  const prof = p.profile;
  const m = currentMission(prof.mission);
  const r = advance(m, prof.mission, ev, n); // mission engine v2: one part, steps in order, or any one of several ways
  if (r.step !== undefined && m.steps) { // a step is done: HQ radios the next one
    const next = m.steps[r.step + 1];
    this.send(p, { t: 'radio', title: m.title, text: `Step ${r.step + 2} of ${m.steps.length}: ${next.goal}`, goal: next.goal, done: `✅ Step ${r.step + 1} done!` });
  }
  if (r.done) {
    let rewardText = '';
    if (m.reward) { prof.coins += m.reward; rewardText = `+${m.reward} Levi Coins`; }
    if (m.diamond) { prof.vault += 100; rewardText = '💎 Diamond Levi Coin (100) sent to your Vault'; }
    prof.mission = { i: prof.mission.i + 1, p: 0 };
    const next = currentMission(prof.mission);
    this.send(p, { t: 'radio', title: next.title, text: next.radio, goal: next.goal, done: `✅ ${m.title} complete! ${rewardText}` });
    if (next.event === 'upgrade' && Object.values(prof.arts).some(lv => (lv ?? 0) >= 2)) this.event(p, 'upgrade'); // already has an upgraded gadget: 'Upgrade!' is done at once
    if (wants(next, prof.mission, 'stage_done') && this.readyFor(p).parts.some(x => x >= 25)) this.event(p, 'stage_done'); // the team's base already has a full stage (it fires only when a stage fills up)
    if (prof.mission.i === STORY.length) this.sys(`🏆 ${prof.name} finished the HQ story missions!`);
  }
  if (r.changed) this.store.markDirty();
  if (this.team && counts(this.team.def.event, ev)) {
    this.team.prog = Math.min(this.team.def.count, this.team.prog + n);
    this.team.who.add(p.profile.name.toLowerCase());
    if (this.team.prog >= this.team.def.count) {
      for (const id of this.team.who) {
        const q = this.findOnline(id); if (!q) continue;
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

/** 📡 Journal: after the story the player may switch to another bonus mission (one of 3 on offer). Progress starts again. */
function onMissionPick(this: World, p: Player, k: number) {
  const prof = p.profile;
  const idx = bonusChoices(prof.mission.i)[k];
  if (idx === undefined) return this.err(p, 'Finish the HQ story first — then you can choose bonus missions.');
  const before = currentMission(prof.mission);
  prof.mission = { i: prof.mission.i, p: 0, pick: idx };
  const m = currentMission(prof.mission);
  if (m.title !== before.title) this.send(p, { t: 'radio', title: m.title, text: m.radio, goal: m.goal });
  this.store.markDirty(prof.name);
  this.sendYou(p);
  this.checkPowerMissions(); // a watt or greenhouse mission may already be done by the base you have
}

declare module '../room' {
  interface World {
    event: typeof event;
    onMissionPick: typeof onMissionPick;
  }
}

export const missionsMethods = { event, onMissionPick };
