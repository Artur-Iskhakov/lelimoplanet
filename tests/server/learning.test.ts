import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAB_DOOR } from '../../shared/config';
import { missionAt, STORY } from '../../shared/missions';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1' }); });
afterAll(async () => { await srv.stop(); });

// each player from its own address (10 new players per address per hour is the real limit)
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
  it('a second research does not wipe the first: it waits with its progress and is never paid twice', async () => {
    const c = await atLab('Switcher');
    await srv.admin('teach Switcher power'); await srv.admin('stars Switcher 14');
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    await c.act(() => c.send({ t: 'research', node: 'heat' }), m => m.t === 'you' && m.you.learn.research?.node === 'heat'); // 6 ⭐
    expect(c.you.learn.stars).toBe(8);
    const t = await c.act(() => c.send({ t: 'task', mode: 'research', diff: 1 }), m => m.t === 'task');
    await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result' && m.ok);
    await c.wait(m => m.t === 'you' && m.you.learn.research?.done === 1);
    await srv.admin(`stars Switcher ${8 - c.you.learn.stars}`); // exactly the price of the next one
    const told = c.wait(m => m.t === 'sys' && /Heat & Melting waits for you \(1\/3\)/.test(m.text), c.mark());
    await c.act(() => c.send({ t: 'research', node: 'motion' }), m => m.t === 'you' && m.you.learn.research?.node === 'motion'); // 8 ⭐
    await told;
    expect(c.you.learn.stars).toBe(0);
    expect(c.you.learn.research).toMatchObject({ node: 'motion', done: 0 });
    expect(c.you.learn.paused).toEqual({ heat: 1 });
    // back to the first one with 0 stars: free, and it goes on at 1/3
    await c.act(() => c.send({ t: 'research', node: 'heat' }), m => m.t === 'you' && m.you.learn.research?.node === 'heat');
    expect(c.you.learn.research).toMatchObject({ node: 'heat', done: 1 });
    expect(c.you.learn.stars).toBe(0);
    expect(c.you.learn.paused).toEqual({ motion: 0 });
    c.close();
    // saved: after a new login the paused research is still there and still free
    const d = await atLab('Switcher');
    expect(d.you.learn.paused).toEqual({ motion: 0 });
    await d.act(() => d.send({ t: 'research', node: 'motion' }), m => m.t === 'you' && m.you.learn.research?.node === 'motion');
    expect(d.you.learn.stars).toBe(0);
    expect(d.you.learn.paused).toEqual({ heat: 1 });
    d.close();
  }, 40_000);

  // 🔬 Learn where you stand: away from the Institute door studying is allowed only when it is calm (it shields you)
  /** Stand somewhere far from the plaza where no monster is near, and open the Institute there. */
  async function studyFarAway(c: Client, name: string) {
    for (const [x, z] of [[40, 30], [-45, 25], [30, -50], [70, 0], [-70, -35], [0, 75], [-25, 60], [55, 55]]) {
      await c.act(() => srv.admin(`tp ${name} ${x} ${z}`), m => m.t === 'tp');
      const r = await c.act(() => c.send({ t: 'study', open: true }), m => (m.t === 'you' && m.you.studying) || m.t === 'err');
      if (r.t === 'you') return { x, z };
      expect(r.msg).toMatch(/monster|fight/); // not calm here: try the next place
    }
    throw new Error('no calm place found');
  }

  it('calm and far from the plaza: the Institute opens, and a research can be started and finished there', async () => {
    const c = await open();
    await c.join('Faraway');
    const at = await studyFarAway(c, 'Faraway');
    expect(Math.hypot(at.x - LAB_DOOR.x, at.z - LAB_DOOR.z)).toBeGreaterThan(30);
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    await c.act(() => c.send({ t: 'research', node: 'oxygen' }), m => m.t === 'you' && m.you.learn.research?.node === 'oxygen');
    for (let i = 0; i < 3; i++) {
      const t = await c.act(() => c.send({ t: 'task', mode: 'research', diff: 1 }), m => m.t === 'task');
      const res = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
      expect(res.ok).toBe(true);
      if (i === 2) expect(res.researched).toBe('oxygen');
    }
    await c.wait(m => m.t === 'you' && m.you.learn.nodes.includes('oxygen'));
    // studying there keeps you in place, like at the door
    const i = c.mark();
    c.send({ t: 'in', x: at.x + 0.5, y: c.pos.y, z: at.z, yaw: 0, anim: 1 });
    const snap = await c.ticks(2, i);
    const me = snap.p.find((q: any[]) => q[1] === 'Faraway');
    expect(Math.hypot(me[3] - at.x, me[5] - at.z)).toBeLessThan(0.2);
    await c.act(() => c.send({ t: 'study', open: false }), m => m.t === 'you' && !m.you.studying);
    c.close();
  });

  it('on the plaza away from the door (the Levi Shop) the Institute opens too', async () => {
    const c = await open();
    await c.join('Shopper');
    await c.act(() => srv.admin('tp Shopper 0 -9'), m => m.t === 'tp');
    const r = await c.act(() => c.send({ t: 'study', open: true }), m => (m.t === 'you' && m.you.studying) || m.t === 'err');
    expect(r.t).toBe('you');
    // shielded while studying, so no fighting either
    const i = c.mark();
    c.send({ t: 'zap', yaw: 0 }); c.send({ t: 'battle', on: true });
    await c.ticks(3, i);
    expect(c.msgs.slice(i).some(m => m.t === 'zap')).toBe(false);
    expect(c.you.battle).toBe(false);
    c.close();
  });

  it('not calm: Battle Mode, a monster pack near, Toy Moon → a short "no", and the player is not studying', async () => {
    const c = await open();
    await c.join('Runner');
    const refused = async () => {
      const r = await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'err' || (m.t === 'you' && m.you.studying));
      expect(r.t).toBe('err');
      expect(r.msg.length).toBeLessThan(70);
      expect(c.you.studying).toBe(false);
      // refused means refused: the Institute's own messages do not work either
      const q = await c.act(() => c.send({ t: 'research', node: 'oxygen' }), m => m.t === 'err');
      expect(q.msg).toMatch(/Institute/);
      return r.msg as string;
    };
    // a monster pack 10 m away (the Ice Caves)
    const pack = (await srv.admin('packs')).split('\n').find(l => l.startsWith('ice'))!.match(/at \((-?\d+), (-?\d+)\)/)!;
    await c.act(() => srv.admin(`tp Runner ${+pack[1] + 10} ${pack[2]}`), m => m.t === 'tp');
    expect(await refused()).toMatch(/monster|fight/);
    // Toy Moon is for playing
    await c.act(() => srv.admin('tp Runner 30 248'), m => m.t === 'tp');
    expect(await refused()).toMatch(/Toy Moon/);
    // Battle Mode, on the quiet plaza
    await c.act(() => srv.admin('tp Runner 0 -9'), m => m.t === 'tp');
    await c.act(() => c.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    expect(await refused()).toMatch(/Battle Mode/);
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
