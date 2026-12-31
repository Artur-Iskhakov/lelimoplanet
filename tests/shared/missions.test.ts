// Mission engine v2 (D1): one part, steps in order, any one of several ways, measured states.
import { describe, expect, it } from 'vitest';
import { advance, bonusChoices, currentMission, missionAt, missionView, EARLY_BUILD, STORY, type MissionDef, type MissionProgress } from '../../shared/missions';

/** Find a bonus mission by title (its index after the story). */
function bonus(title: string) {
  for (let k = 0; k < 200; k++) { const m = missionAt(STORY.length + k); if (m.title === title) return { m, i: STORY.length + k }; }
  throw new Error(`no bonus mission ${title}`);
}

describe('mission engine v2', () => {
  it('classic missions still count up to the goal', () => {
    const m = STORY[0], prog: MissionProgress = { i: 0, p: 0 };
    for (let k = 0; k < 9; k++) expect(advance(m, prog, 'coin').done).toBe(false);
    expect(advance(m, prog, 'chest').changed).toBe(false);
    expect(advance(m, prog, 'coin').done).toBe(true);
  });

  it('kill_any takes every kind of zap', () => {
    const m = STORY.find(s => s.event === 'kill_any')!, prog: MissionProgress = { i: 1, p: 0 };
    expect(advance(m, prog, 'kill_zip').done).toBe(true);
  });

  it('the first building is mission 5 (EARLY_BUILD), and the story keeps its length and every mission once', () => {
    expect(STORY[4].id).toBe(EARLY_BUILD ? 'm17' : 'm5');
    expect(new Set(STORY.map(m => m.id)).size).toBe(STORY.length);
  });

  it('state missions keep the best measured value (not a sum)', () => {
    const m = STORY.find(s => s.id === 'm18a')!, prog: MissionProgress = { i: 0, p: 0 };
    advance(m, prog, 'panel_load', 3); advance(m, prog, 'panel_load', 2);
    expect(prog.p).toBe(3);
    expect(advance(m, prog, 'panel_load', 4).done).toBe(true);
  });

  it('steps are done in order: events for a later step do not count early', () => {
    const { m, i } = bonus('Field Scientist'), prog: MissionProgress = { i, p: 0 };
    expect(advance(m, prog, 'tune').changed).toBe(false); // step 2 is not open yet
    advance(m, prog, 'solve'); advance(m, prog, 'solve');
    const r = advance(m, prog, 'solve');
    expect(r).toMatchObject({ step: 0, done: false });
    expect(prog).toMatchObject({ s: 1, p: 0 });
    const v = missionView(prog, []);
    expect(v.kind).toBe('steps');
    expect(v.parts!.map(q => q.at)).toEqual(['done', 'now']);
    expect(v.ev).toBe('tune');
    expect(advance(m, prog, 'tune').done).toBe(true);
  });

  it('ways: any ONE of them finishes the mission, each keeps its own progress', () => {
    const { m, i } = bonus('Supply Drop'), prog: MissionProgress = { i, p: 0 };
    advance(m, prog, 'crystal'); advance(m, prog, 'crystal');
    expect(advance(m, prog, 'chest').done).toBe(false);
    expect(prog.w).toEqual([2, 1, 0]);
    expect(missionView(prog, []).ev).toBe('crystal'); // the 🎯 marker follows the way that is furthest along
    expect(advance(m, prog, 'meteor').done).toBe(true); // a whole different way finishes it
  });

  it('a measured step (night machines) inside a steps mission', () => {
    const { m, i } = bonus('Power Station'), prog: MissionProgress = { i, p: 0 };
    expect(advance(m, prog, 'night_machines', 2).changed).toBe(false); // build the panel first
    advance(m, prog, 'build_solar');
    advance(m, prog, 'night_machines', 1);
    expect(prog.p).toBe(1);
    expect(advance(m, prog, 'night_machines', 3).done).toBe(true);
  });

  it('watts at night: 1200 W is two 600 W batteries (shown with its unit)', () => {
    const { m, i } = bonus('Lights On All Night'), prog: MissionProgress = { i, p: 0 };
    advance(m, prog, 'night_watts', 900);
    expect(missionView(prog, [])).toMatchObject({ prog: 900, count: 1200, unit: 'W' });
    expect(advance(m, prog, 'night_watts', 1250).done).toBe(true);
  });

  it('bonus missions grow with {n} only; fixed goals and measured states stay', () => {
    const rounds = (title: string) => {
      const out: MissionDef[] = [];
      for (let k = 0; k < 120; k++) { const m = missionAt(STORY.length + k); if (m.title === title) out.push(m); }
      return out;
    };
    const fs = rounds('Field Scientist');
    expect(fs.length).toBeGreaterThan(1);
    expect(fs[1].steps![0].count).toBeGreaterThan(fs[0].steps![0].count);
    expect(fs[1].steps![0].goal).toContain(String(fs[1].steps![0].count));
    for (const m of rounds('Lights On All Night')) expect(m.count).toBe(1200);
    for (const m of rounds('Power Station')) expect(m.steps![0].goal).toBe('Build a Solar Panel');
  });

  it('every bonus mission is reached by the rotation and has no {n} left in its text', () => {
    const titles = new Set<string>();
    for (let k = 0; k < 60; k++) {
      const m = missionAt(STORY.length + k);
      titles.add(m.title);
      for (const part of [m, ...(m.steps ?? []), ...(m.ways ?? [])]) { expect(part.goal).not.toContain('{n}'); expect(part.count).toBeGreaterThan(0); }
    }
    expect(titles.size).toBe(24);
  });
});

describe('journal: choose a bonus mission (D4)', () => {
  it('no choices during the story; 3 different ones after it, HQ\'s own first', () => {
    expect(missionView({ i: 3, p: 0 }, []).choices).toEqual([]);
    for (let k = 0; k < 30; k++) {
      const i = STORY.length + k, v = missionView({ i, p: 0 }, []);
      expect(new Set(v.choices!.map(c => c.title)).size).toBe(3);
      expect(v.choices![0]).toMatchObject({ title: missionAt(i).title, now: true });
    }
  });
  it('a pick replaces the bonus mission at the same size, and is marked as "now"', () => {
    const i = STORY.length + 30, idx = bonusChoices(i)[2], prog: MissionProgress = { i, p: 0, pick: idx };
    const m = currentMission(prog);
    expect(m.title).toBe(missionAt(i, idx).title);
    expect(m.id).toBe('r30');
    expect(missionView(prog, []).choices!.map(c => c.now)).toEqual([false, false, true]);
  });
  it('a bad pick falls back to HQ\'s own mission', () => {
    expect(missionAt(STORY.length + 2, 999).title).toBe(missionAt(STORY.length + 2).title);
  });
});
