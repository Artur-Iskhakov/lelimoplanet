
import { activeParts, advance, bonusChoices, counts, currentMission, STORY, wants, type MissionDef, type MissionEvent, } from '../../shared/missions';
import type { World } from '../room';
import type { Player, } from './common';

// ---------- missions ----------
/** Missions a 🌿 peaceful player cannot do: they need a zap, a freeze or a Super. */
const needsZap = (ev: MissionEvent) => ev.startsWith('kill_') || ev === 'boss' || ev === 'super' || ev === 'freeze';
export const PEACE_NOTE = ' (needs Peaceful mode off)';
/** The goal line HQ radios for the player's current part of mission `m`. A peaceful player is told when it needs zapping. */
function radioGoal(this: World, p: Player, m: MissionDef, note = true) {
  const parts = activeParts(m, p.profile.mission), goal = m.steps ? parts[0].goal : m.goal;
  return note && p.profile.peace && parts.every(q => needsZap(q.event)) ? goal + PEACE_NOTE : goal;
}
/** 'Safe Keeping' (m4): the coins already in the Vault when the mission starts count. */
function vaultCounts(this: World, p: Player) {
  const prof = p.profile;
  if (currentMission(prof.mission).id === 'm4' && prof.mission.p === 0 && prof.vault > 0) this.event(p, 'deposit', prof.vault);
}

function event(this: World, p: Player, ev: MissionEvent, n = 1) {
  const prof = p.profile;
  const m = currentMission(prof.mission);
  const r = advance(m, prof.mission, ev, n); // mission engine v2: one part, steps in order, or any one of several ways
  if (r.step !== undefined && m.steps) { // a step is done: HQ radios the next one
    const next = m.steps[r.step + 1];
    this.send(p, { t: 'radio', title: m.title, text: `Step ${r.step + 2} of ${m.steps.length}: ${next.goal}`, goal: this.radioGoal(p, m), done: `✅ Step ${r.step + 1} done!` });
  }
  if (r.done) {
    let rewardText = '';
    if (m.reward) { prof.coins += m.reward; rewardText = `+${m.reward} Levi Coins`; }
    if (m.diamond) { prof.vault += 100; rewardText = '💎 Diamond Levi Coin (100) sent to your Vault'; }
    prof.mission = { i: prof.mission.i + 1, p: 0 };
    const next = currentMission(prof.mission);
    this.send(p, { t: 'radio', title: next.title, text: next.radio, goal: this.radioGoal(p, next), done: `✅ ${m.title} complete! ${rewardText}` });
    this.vaultCounts(p);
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
  if (m.title !== before.title) this.send(p, { t: 'radio', title: m.title, text: m.radio, goal: this.radioGoal(p, m) });
  this.store.markDirty(prof.name);
  this.sendYou(p);
  this.checkPowerMissions(); // a watt or greenhouse mission may already be done by the base you have
}

declare module '../room' {
  interface World {
    event: typeof event;
    onMissionPick: typeof onMissionPick;
    radioGoal: typeof radioGoal;
    vaultCounts: typeof vaultCounts;
  }
}

export const missionsMethods = { radioGoal, vaultCounts, event, onMissionPick };
