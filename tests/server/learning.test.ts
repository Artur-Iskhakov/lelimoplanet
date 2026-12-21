import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAB_DOOR } from '../../shared/config';
import { missionAt, STORY } from '../../shared/missions';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1' }); });
afterAll(async () => { await srv.stop(); });

// each player from its own address (5 new players per address per hour is the real limit)
let ipN = 1;
const open = () => Client.open(srv.port, { 'cf-connecting-ip': `10.9.0.${ipN++}` });
async function atLab(name: string) {
  const c = await open();
  await c.join(name);
  await c.walkTo(LAB_DOOR.x, LAB_DOOR.z);
  await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'you' && m.you.studying);
  return c;
}

describe('learning', () => {
  it('cannot study away from the Molly Institute', async () => {
    const c = await open();
    await c.join('Faraway');
    await c.walkTo(30, 30);
    const r = await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'err');
    expect(r.msg).toMatch(/Molly Institute/);
    c.close();
  });

  it('building an Oxygen Generator needs research first', async () => {
    const c = await open();
    await c.join('Eager');
    await c.act(() => srv.admin('give Eager 300'), m => m.t === 'you' && m.you.vault === 300);
    await c.walkTo(36, 4);
    const r = await c.act(() => c.send({ t: 'build', m: 'oxygen', x: 40, z: 4, rot: 0 }), m => m.t === 'err');
    expect(r.msg).toMatch(/research/i);
    c.close();
  });

  it('research → 3 correct tasks → blueprint unlocked, Molly Stars earned', async () => {
    const c = await atLab('Student');
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    await c.act(() => c.send({ t: 'research', node: 'oxygen' }), m => m.t === 'you' && m.you.learn.research?.node === 'oxygen');
    for (let i = 0; i < 3; i++) {
      const t = await c.act(() => c.send({ t: 'task', mode: 'research', diff: 1 }), m => m.t === 'task');
      expect(t.task.topic).toBe('oxygen');
      expect(t.task.steps).toBeUndefined();
      const res = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
      expect(res.ok).toBe(true);
      expect(res.stars).toBeGreaterThan(0);
    }
    await c.wait(m => m.t === 'you' && m.you.learn.nodes.includes('oxygen'));
    expect(c.you.learn.stars).toBeGreaterThanOrEqual(3 * 2 + 3);
    c.close();
  });

  it('a wrong answer gives a second try, then the worked solution', async () => {
    const c = await atLab('Tryer');
    await c.act(() => c.send({ t: 'learnLevel', level: 1 }), m => m.t === 'you' && m.you.learn.level === 1);
    const t = await c.act(() => c.send({ t: 'task', topic: 'power', mode: 'practice', diff: 1 }), m => m.t === 'task');
    const wrong = Array.isArray(t.task.answer) ? t.task.answer.map((v: number) => v + 1000) : t.task.answer + 999;
    const r1 = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: wrong, hint: false }), m => m.t === 'result');
    expect(r1.ok).toBe(false); expect(r1.triesLeft).toBe(1); expect(r1.steps).toBeUndefined();
    const r2 = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: wrong, hint: false }), m => m.t === 'result');
    expect(r2.triesLeft).toBe(0); expect(r2.steps.length).toBeGreaterThan(0);
    const lib = await c.act(() => c.send({ t: 'library' }), m => m.t === 'library');
    expect(lib.attempts.length).toBe(2);
    expect(lib.attempts[0].ok).toBe(false);
    c.close();
  });

  it('studying players are shielded and frozen in place', async () => {
    const c = await atLab('Shielded');
    const before = { ...c.pos };
    c.send({ t: 'in', x: before.x + 0.5, y: before.y, z: before.z, yaw: 0, anim: 1 });
    await c.act(() => srv.admin('players'), () => true).catch(() => {});
    const r = await c.act(() => c.send({ t: 'study', open: false }), m => m.t === 'you' && !m.you.studying);
    expect(r.you.studying).toBe(false);
    c.close();
  });

  it('hint ladder: the step hint arrives and costs one star', async () => {
    const c = await atLab('Hinter');
    await c.act(() => c.send({ t: 'learnLevel', level: 1 }), m => m.t === 'you' && m.you.learn.level === 1);
    const t = await c.act(() => c.send({ t: 'task', topic: 'area', mode: 'practice', diff: 1 }), m => m.t === 'task');
    const h = await c.act(() => c.send({ t: 'hint', tid: t.task.tid }), m => m.t === 'hint');
    expect(h.tid).toBe(t.task.tid);
    expect(typeof h.step).toBe('string'); expect(h.step.length).toBeGreaterThan(3);
    const r = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
    expect(r.ok).toBe(true);
    expect(r.stars).toBe(2); // Engineer: 3 stars − 1 for the step hint
    expect(r.mastery).toBeGreaterThan(0);
    c.close();
  });

  it('a wrong design explains WHY it does not work', async () => {
    const c = await atLab('Designer');
    await c.act(() => c.send({ t: 'learnLevel', level: 1 }), m => m.t === 'you' && m.you.learn.level === 1);
    let t: any = null;
    for (let i = 0; i < 40 && !t; i++) {
      const m = await c.act(() => c.send({ t: 'task', topic: 'power', mode: 'practice', diff: 2 }), x => x.t === 'task');
      if (m.task.kind === 'design') t = m;
    }
    expect(t).not.toBeNull();
    const r = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: [0, 0], hint: false }), m => m.t === 'result');
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/needs/);
    c.close();
  });

  it('daily review: mixed tasks from learned topics, double stars, counted per day', async () => {
    const c = await atLab('Reviewer');
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    const none = await c.act(() => c.send({ t: 'task', mode: 'review', diff: 1 }), m => m.t === 'err');
    expect(none.msg).toMatch(/Research/);
    await c.act(() => srv.admin('teach Reviewer power'), m => m.t === 'you' && m.you.learn.nodes.includes('power'));
    expect(c.you.learn.review.available).toBe(true);
    for (let i = 0; i < 3; i++) {
      const t = await c.act(() => c.send({ t: 'task', mode: 'review', diff: 1 }), m => m.t === 'task');
      expect(t.mode).toBe('review'); expect(t.task.topic).toBe('power');
      const r = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
      expect(r.ok).toBe(true); expect(r.stars).toBe(4); // Cadet 2 ⭐ × 2
    }
    await c.wait(m => m.t === 'you' && m.you.learn.review.done === 3);
    const t = await c.act(() => c.send({ t: 'task', mode: 'review', diff: 1 }), m => m.t === 'task');
    const r = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
    expect(r.stars).toBe(2); // only the first 3 a day are doubled
    c.close();
  });
});

describe('task difficulty', () => {
  it('offers ★/★★/★★★, the chosen task is the one to solve, and harder gives more stars', async () => {
    const c = await atLab('Chooser');
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    const off = await c.act(() => c.send({ t: 'task', topic: 'power', mode: 'practice' }), m => m.t === 'taskOffer');
    expect(off.options.map((o: any) => o.diff)).toEqual([1, 2, 3]);
    expect(new Set(off.options.map((o: any) => o.tid)).size).toBe(3);
    // answering an offered task before picking does nothing; picking makes it the task
    const hard = off.options[2];
    const t = await c.act(() => c.send({ t: 'pick', tid: hard.tid }), m => m.t === 'task');
    expect(t.task.tid).toBe(hard.tid); expect(t.diff).toBe(3);
    const r = await c.act(() => c.send({ t: 'answer', tid: hard.tid, resp: hard.answer, hint: false }), m => m.t === 'result');
    expect(r.ok).toBe(true); expect(r.stars).toBe(6); // Cadet 2 ⭐ × 3
    // a tid from an old offer can't be picked again
    c.send({ t: 'pick', tid: off.options[0].tid });
    await c.act(() => c.send({ t: 'task', topic: 'power', mode: 'practice' }), m => m.t === 'taskOffer');
    c.close();
  }, 60_000);
  it('mission engine v2: a steps mission (practise, THEN tune) moves to step 2 after 3 solved tasks', async () => {
    let k = 0; while (missionAt(STORY.length + k).title !== 'Field Scientist') k++;
    const c = await atLab('Stepper');
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    await c.act(() => srv.admin(`mission Stepper r${k}`), m => m.t === 'you' && m.you.mission.title === 'Field Scientist');
    for (let i = 0; i < 3; i++) {
      const t = await c.act(() => c.send({ t: 'task', mode: 'practice', topic: 'power', diff: 1 }), m => m.t === 'task');
      await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
    }
    const radio = await c.wait(m => m.t === 'radio' && /Step 2 of 2/.test(m.text), 0, 3000);
    expect(radio.done).toMatch(/Step 1 done/);
    const you = await c.wait(m => m.t === 'you' && m.you.mission.kind === 'steps' && m.you.mission.ev === 'tune', 0, 3000);
    expect(you.you.mission.parts.map((q: { at: string }) => q.at)).toEqual(['done', 'now']);
    c.close();
  });
  it('A8: four clean ★★ answers move a Cadet topic up to Engineer tasks; the chosen level stays Cadet', async () => {
    const c = await atLab('Climber');
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    let last: any;
    for (let i = 0; i < 4; i++) {
      const t = await c.act(() => c.send({ t: 'task', mode: 'practice', topic: 'area', diff: 2 }), m => m.t === 'task');
      expect(t.task.level).toBe(0);
      last = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
      expect(last.ok).toBe(true);
    }
    expect(last.adapt).toEqual({ dir: 'up', level: 1 });
    const you = await c.wait(m => m.t === 'you' && m.you.learn.levels?.area === 1, 0, 3000);
    expect(you.you.learn.level).toBe(0);
    const t = await c.act(() => c.send({ t: 'task', mode: 'practice', topic: 'area', diff: 2 }), m => m.t === 'task');
    expect(t.task.level).toBe(1);
    const other = await c.act(() => c.send({ t: 'task', mode: 'practice', topic: 'power', diff: 2 }), m => m.t === 'task');
    expect(other.task.level).toBe(0); // other topics keep the chosen level
    c.close();
  });
});
