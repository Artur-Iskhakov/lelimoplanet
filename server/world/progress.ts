// World system: 📈 progress — the week in numbers, the weekly Molly streak, goals from the child or a linked parent.
import { badgeOf, effectiveStreak, prevWeek, WEEK_TASKS, weekKey, weekStart, type ProgressView } from '../../shared/progress';
import { mastery } from './learning';
import { log, tag as ltag } from '../log';
import type { Profile } from '../store';
import type { World } from '../room';
import type { Player } from './common';

type ProgressMsg = { act: 'view' | 'goal' | 'parent'; who?: string; tasks?: number; reward?: string; parent?: string };

/** A right Lab answer (any mode): counts for the weekly streak and this week's goal. */
function weekRight(this: World, p: Player) {
  const wk = weekKey(), W = (p.profile.mollyWeek ??= { week: wk, count: 0, streak: 0, freezes: 1 });
  if (W.week !== wk) { W.week = wk; W.count = 0; }
  W.count++;
  if (W.count === WEEK_TASKS) {
    const last = W.last, prev = prevWeek(wk);
    if (last === prev) W.streak++;
    else if (last && last === prevWeek(prev) && W.freezes > 0) { W.freezes--; W.streak++; this.send(p, { t: 'sys', text: '🧊 A streak freeze saved your Molly Weeks (you missed one week).' }); }
    else W.streak = 1;
    W.last = wk;
    if (W.streak % 4 === 0) W.freezes++;
    const b = badgeOf(W.streak);
    this.send(p, { t: 'sys', text: `🗓️ Molly Week done! ${WEEK_TASKS} right answers this week — streak: ${W.streak} week${W.streak > 1 ? 's' : ''} in a row ${b}` });
    this.sys(`🗓️ ${p.profile.name} kept the Molly Week streak: ${W.streak} ${b}`);
  }
  const g = p.profile.goal;
  if (g && g.week === wk && !g.done && W.count >= g.tasks) {
    g.done = true;
    this.send(p, { t: 'sys', text: `🎯 GOAL REACHED: ${g.tasks} right Lab answers this week! Your reward: ${g.reward || 'well done!'}` });
    const par = p.profile.parent && this.findOnline(p.profile.parent);
    if (par) this.send(par, { t: 'sys', text: `🎯 ${p.profile.name} reached this week's goal (${g.tasks} tasks).${g.reward && g.by.toLowerCase() === p.profile.parent ? ` Reward: ${g.reward}` : ''}` });
    this.metric(p, 'goal_done', 1);
  }
  this.store.markDirty(p.profile.name);
}

function viewOf(this: World, prof: Profile): ProgressView {
  const key = prof.name.toLowerCase(), since = weekStart().toISOString(), db = this.database;
  const ms = db?.metricSumsOf(key, since) ?? [];
  const v = (k: string) => ms.find(r => r.kind === k)?.total ?? 0;
  const a = db?.attemptSumsOf(key, since);
  const m: Record<string, number> = {};
  for (const [t, k] of Object.entries(prof.learn.know)) m[t] = mastery(k);
  const wk = weekKey(), W = prof.mollyWeek;
  return {
    name: prof.name, mastery: m,
    week: { min: Math.round(v('min') + v('min_little')), tasks: a?.correct ?? 0, tries: a?.tries ?? 0, stars: a?.stars ?? 0, gearCoins: v('gear_coins'), toyOk: v('toy_ok'), tunes: v('tune_ok'), calls: v('call_ok'), neuro: v('neuro') },
    streak: effectiveStreak(W, wk), freezes: W?.freezes ?? 1, weekCount: W?.week === wk ? W.count : 0,
    goal: prof.goal?.week === wk ? prof.goal : undefined, mistakes: (db?.mistakeTopics(key, since) ?? []).map(r => [r.topic, r.n]), parent: prof.parent,
  };
}

function onProgress(this: World, p: Player, m: ProgressMsg) {
  const me = p.profile.name.toLowerCase();
  if (m.act === 'view') { if (Date.now() - (p.lastProgressAt ?? 0) < 1500) return; p.lastProgressAt = Date.now(); } // the view runs a few database queries
  const kids = () => this.store.all().filter(x => x.parent === me);
  if (m.act === 'parent') {
    const par = (m.parent ?? '').trim().toLowerCase();
    if (!par) { p.profile.parent = undefined; this.store.markDirty(me); }
    else {
      if (par === me) return this.err(p, 'That is you!');
      if (!this.store.get(par)) return this.err(p, `No player called "${m.parent}" yet — your parent must join the game once.`);
      p.profile.parent = par; this.store.markDirty(me);
      this.send(p, { t: 'sys', text: `👨‍👧 ${this.store.get(par)!.name} can now see your progress and set goals for you.` });
    }
  }
  if (m.act === 'goal') {
    const who = (m.who ?? me).toLowerCase(), prof = this.store.get(who);
    if (!prof || (who !== me && prof.parent !== me)) return this.err(p, 'You can set goals only for yourself or your own child.');
    const tasks = Math.max(1, Math.min(200, Math.round(m.tasks ?? WEEK_TASKS)));
    prof.goal = { tasks, reward: (m.reward ?? '').replace(/[<>]/g, '').slice(0, 80), by: p.profile.name, week: weekKey(), done: (prof.mollyWeek?.week === weekKey() ? prof.mollyWeek.count : 0) >= tasks };
    this.store.markDirty(who);
    const kid = this.findOnline(who);
    if (kid && kid !== p) this.send(kid, { t: 'sys', text: `🎯 ${p.profile.name} set your goal for this week: ${tasks} right Lab answers${prof.goal.reward ? ` → ${prof.goal.reward}` : ''}. Press P to see it.` });
    log.event(`[goal] ${ltag(p.profile.name)} → ${ltag(prof.name)}: ${tasks} tasks`);
  }
  // anyone can name any player as "my parent", so a reward typed by somebody else is never shown there (E9: no typed text to a player who did not ask)
  const kidView = (k: Profile) => { const v = this.viewOf(k); return v.goal && v.goal.by.toLowerCase() !== me ? { ...v, goal: { ...v.goal, reward: '' } } : v; };
  this.send(p, { t: 'progress', me: this.viewOf(p.profile), kids: kids().map(kidView) });
}

declare module '../room' {
  interface World { weekRight: typeof weekRight; viewOf: typeof viewOf; onProgress: typeof onProgress }
}
export const progressMethods = { weekRight, viewOf, onProgress };
