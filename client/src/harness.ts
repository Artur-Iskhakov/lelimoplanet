// Dev-only UI harness: mounts the Preact panels with a fake in-browser "server" (no WebGL, no network).
import { checkAnswer, makeTask, solution, stepHint, toView } from '../../shared/learning/tasks';
import { CHALLENGE_BONUS, CHALLENGE_TASKS, TECH_BY_ID, challengeTopic, starsFor } from '../../shared/learning/tech';
import type { Level, Task, TopicId } from '../../shared/learning/types';
import type { AttemptView, ClientMsg, LearnView, ServerMsg, YouState } from '../../shared/protocol';
import { mountUI } from './ui/app';
import { arcadeSet } from '../../shared/arcade';
import { ui } from './ui/store';
import { missionView } from '../../shared/missions';

const learn: LearnView = { level: -1, stars: 4, nodes: [], know: {}, mastery: {}, review: { done: 0, need: 3, available: false }, research: null, mk: {} };
const you = { name: 'Lev', learn, studying: true, friends: [60, 0, -30], mission: { n: 21, story: 29, title: 'Smart Grid', goal: 'Run 4 machines from ONE Solar Panel', prog: 2, count: 4, reward: 40 } } as unknown as YouState;
let tid = 1, cur: { t: Task; tid: number; mode: string; tries: number; hint: boolean } | null = null;
const lib: AttemptView[] = [];
const push = () => { learn.review.available = learn.nodes.length > 0; ui.set({ you: { ...you, learn: { ...learn } } }); };
const reply = (m: ServerMsg) => setTimeout(() => {
  if (m.t === 'task') ui.set({ task: { task: m.task, mode: m.mode, node: m.node }, result: null, stepHint: null });
  if (m.t === 'result') ui.set({ result: m });
  if (m.t === 'hint') ui.set({ stepHint: { tid: m.tid, step: m.step } });
  if (m.t === 'library') ui.set({ library: m.attempts });
}, 30);

ui.send = (m: ClientMsg) => {
  switch (m.t) {
    case 'learnLevel': learn.level = m.level; push(); break;
    case 'research': { const n = TECH_BY_ID[m.node]; if (learn.stars >= n.cost) { learn.stars -= n.cost; learn.research = { node: m.node, done: 0, need: CHALLENGE_TASKS }; push(); } break; }
    case 'task': {
      let topic = m.topic as TopicId;
      if (m.mode === 'research' && learn.research) topic = challengeTopic(TECH_BY_ID[learn.research.node], learn.research.done);
      if (m.mode === 'review') topic = (learn.nodes[0] as TopicId) ?? 'power';
      const t = makeTask(topic, Math.max(0, learn.level) as Level, Math.floor(Math.random() * 1e9));
      cur = { t, tid: tid++, mode: m.mode, tries: 0, hint: false };
      reply({ t: 'task', task: { ...toView(t, cur.tid), answer: t.answer } as any, mode: m.mode });
      break;
    }
    case 'hint': if (cur) { cur.hint = true; reply({ t: 'hint', tid: cur.tid, step: stepHint(cur.t) }); } break;
    case 'answer': {
      if (!cur || cur.tid !== m.tid) break;
      const r = checkAnswer(cur.t, m.resp);
      let stars = 0, researched: string | undefined;
      const k = (learn.know[cur.t.topic] ??= { solved: 0, tries: 0 }); k.tries++;
      if (r.ok) {
        stars = starsFor(cur.t.level, cur.hint, cur.tries); k.solved++;
        learn.mastery[cur.t.topic] = Math.min(100, (learn.mastery[cur.t.topic] ?? 0) + 25);
        if (cur.mode === 'review') { stars *= 2; learn.review.done++; }
        if (cur.mode === 'research' && learn.research && ++learn.research.done >= CHALLENGE_TASKS) { researched = learn.research.node; learn.nodes.push(researched); learn.research = null; stars += CHALLENGE_BONUS; }
        learn.stars += stars;
      } else cur.tries++;
      const finished = r.ok || cur.tries >= 2;
      lib.unshift({ ts: new Date().toISOString(), topic: cur.t.topic, level: cur.t.level, mode: cur.mode, ok: r.ok, prompt: cur.t.prompt, steps: cur.t.steps, answer: JSON.stringify(cur.t.answer), resp: JSON.stringify(m.resp), stars });
      reply({ t: 'result', tid: cur.tid, ok: r.ok, close: r.close, why: r.why, stars, steps: finished ? solution(cur.t) : undefined, triesLeft: finished ? 0 : 2 - cur.tries, researched, mastery: learn.mastery[cur.t.topic] ?? 0 });
      push();
      break;
    }
    case 'library': reply({ t: 'library', attempts: lib }); break;
    case 'arcade': { // ⚡ a fake race: Molly 8, answers checked here
      const A = ((window as any).__arc ??= { qs: [], i: 0, right: 0 });
      if (m.act === 'start') { Object.assign(A, { qs: arcadeSet(0, 7), i: 0, right: 0 }); ui.set({ arcade: { t: 'arcade', state: 'q', q: A.qs[0].q, i: 0, right: 0, secsLeft: 60, molly: 8 } }); }
      if (m.act === 'answer') { const ok = m.a === A.qs[A.i].a; if (ok) A.right++; A.i++; ui.set({ arcade: { t: 'arcade', state: 'q', q: A.qs[A.i].q, i: A.i, right: A.right, secsLeft: 40, molly: 8, last: { ok, answer: A.qs[A.i - 1].a } } }); }
      if (m.act === 'end') ui.set({ arcade: { t: 'arcade', state: 'done', right: A.right, secsLeft: 0, molly: 8, win: A.right > 8, stars: A.right > 8 ? 2 : 0, best: A.right, newBest: true, top: [{ name: 'Lev', best: A.right }, { name: 'Molly', best: 7 }], starsLeft: 2 } });
      break;
    }
    case 'clan': {
      const s = ui.state;
      if (m.act === 'create') ui.set({ clans: [...s.clans, { id: 9, name: m.name!, tag: m.tag!, color: [0x38e0ff, 0xff4f6a, 0xffc94a, 0x5cff9d][m.color ?? 0] ?? 0x38e0ff, leader: 'lev', members: ['lev'] }] });
      if (m.act === 'rel' && m.rel === 'war') ui.set({ rels: [...s.rels, [9, m.clan!, 'war']] });
      if (m.act === 'leave') ui.set({ clans: s.clans.filter(c => c.id !== 9) });
      break;
    }
  }
};
// clans fixture: two other clans, an alliance between them, players online
ui.set({
  myName: 'lev',
  clans: [{ id: 1, name: 'Star Wolves', tag: 'WOLF', color: 0xffc94a, leader: 'max', members: ['max', 'anna'] }, { id: 2, name: 'Red Comets', tag: 'RED', color: 0xff4f6a, leader: 'tom', members: ['tom'] }],
  rels: [[1, 2, 'ally']],
  board: [['Lev', 120, 0x38e0ff, false, 0, -1], ['Max', 300, 0xffc94a, true, 1, 0], ['Anna', 80, 0x5cff9d, false, 1, 2], ['Tom', 45, 0xff4f6a, false, 2, 3], ['Kira', 10, 0xb48cff, false, 0, 1]],
  offers: [{ kind: 'invite', clan: 1, from: 'Max', exp: Date.now() + 600_000 }],
});
(window as any).__ui = ui;
(window as any).__learn = learn;
(window as any).__push = push;
(window as any).__missionView = missionView; // 📡 journal shots: any mission's view
mountUI(document.getElementById('ui-root')!);
ui.set({ you, labOpen: true });
