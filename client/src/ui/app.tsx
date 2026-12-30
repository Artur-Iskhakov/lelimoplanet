// 🏛️ Molly Institute (8 labs → tech nodes, lessons, tasks) and the Library — Preact panels on top of the game.
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CHALLENGE_TASKS, TECH_BY_ID, researchBlocker, type TechNode } from '../../../shared/learning/tech';
import { labTm } from '../../../shared/telemetry';
import { INSTITUTE_SUBTITLE, LABS, PENDING_TECH, isLabId, labOfTech, labPending, labTech, type LabDef } from '../../../shared/learning/labs';
import { calcTasks } from '../../../shared/learning/tasks';
import { TOPIC_BY_ID, TOPICS } from '../../../shared/learning/topics';
import { LEVELS, type Answer, type Level, type LessonPart, type TopicDef } from '../../../shared/learning/types';
import { MODULE_BY_ID } from '../../../shared/buildings';
import { GEAR_L3_MASTERY, GEAR_TOPIC, MK_BY_TOPIC, mkBlocker } from '../../../shared/upgrades';
import { ARTIFACT_BY_ID } from '../../../shared/artifacts';
import { lessonSlider } from './sims';
import { exploreGoal } from '../../../shared/learning/explore';
import { speak, stopSpeaking } from './speak';
import { SILENT_LEVEL, hoverDwell, labSpeech, pictureFirst } from '../../../shared/picture';
import { ui, useUI } from './store';
import { SimCanvas, Speak, TaskWidget, Tex } from './widgets';
import { DeleteMe, GrownUps } from './grownups';
import { HintCard, Intro, Journal, News, Rules, Tutorial } from './guide';
import { ClanPanel } from './clans';
import { ToyScreen } from './toy';
import { ProgressPanel } from './progress';
import { ArcadeCard, ArcadeScreen } from './arcade';
import { FlyPetDock } from './flypet';

/** 🪰 Neuro Lab: a real fruit-fly brain (FlyWire connectome) to experiment with — opens in a new tab, the game keeps running. */
function NeuroLabCard() {
  return (
    <div class="arcadecard neurocard">
      <div><b>🪰 Neuro Lab</b> <small>Be a brain scientist! A real fruit-fly brain — 138,639 neurons — lives here. Set the fly a goal, give it dopamine, and watch it learn.</small></div>
      <button class="pill go" title="Opens in a new tab — the game keeps running" onClick={() => { window.open('/neurolab.html', '_blank', 'noopener'); }}>OPEN NEURO LAB ↗</button>
    </div>
  );
}
/** 🪱 Worm Lab: the real wiring of C. elegans to touch and experiment with (docs/specs/worm-lab.md). */
function WormLabCard() {
  return (
    <div class="arcadecard wormcard">
      <div><b>🪱 Worm Lab</b> <small>NEW! Meet a tiny computer worm with 302 nerve cells, wired like a real one. Touch it, switch cells off and solve the mystery.</small></div>
      <button class="pill go" title="Opens in a new tab — the game keeps running" onClick={() => { window.open(isLittle() ? '/wormlab.html?path=little' : '/wormlab.html', '_blank', 'noopener'); }}>OPEN WORM LAB ↗</button>
    </div>
  );
}
/** 🚀 Space Map: the real Solar System today (docs/specs/space-map.md). */
function SpaceMapCard() {
  return (
    <div class="arcadecard wormcard spacecard">
      <div><b>🚀 Space Map</b> <small>NEW! Fly to the real planets, see how big they are, jump on the Moon and catch Mars with a rocket.</small></div>
      <button class="pill go" title="Opens in a new tab — the game keeps running" onClick={() => { window.open(isLittle() ? '/spacemap.html?path=little' : '/spacemap.html', '_blank', 'noopener'); }}>OPEN SPACE MAP ↗</button>
    </div>
  );
}

const STAR = '/assets/molly/molly-star-48.png';
/** Mastery bar 0–100% (fades slowly without practice). */
const Mastery = ({ v }: { v: number }) => (
  <span class="mastery" title="Mastery — practise to keep it high"><span class="mbar"><i style={{ width: `${v}%` }} /></span><em>{v}%</em></span>
);
const Stars = ({ n }: { n: number }) => <span class="stars-n"><img src={STAR} alt="" />{n}</span>;

function closeLab() { stopSpeaking(); ui.send({ t: 'study', open: false }); ui.set({ labOpen: false, task: null, result: null, lab: null, node: null, arcade: null, arcadeOn: false }); ui.onClose(); }
function closeLibrary() { stopSpeaking(); ui.set({ libraryOpen: false }); ui.onClose(); }

// ---------------- Molly Institute ----------------
function Lab() {
  const s = useUI();
  const [pickLevel, setPickLevel] = useState(false);
  const [more, setMore] = useState(false);
  // U6: only a truly new player (no level on the server, never opened the lab on this device) is on a first visit and gets Cadet silently.
  const open = s.labOpen && !!s.you;
  const first = useMemo(() => open && s.you!.learn.level < 0 && !labSeen(), [open]); // decided once per opening
  useEffect(() => { if (first) { markLabSeen(); ui.send({ t: 'learnLevel', level: SILENT_LEVEL }); } }, [first]);
  if (!open) return null;
  const L = s.you!.learn;
  const pics = pictureFirst(first, isLittle());
  const body = pickLevel || (L.level < 0 && !first) ? <LevelPick current={L.level} done={() => setPickLevel(false)} />
    : s.arcadeOn ? <ArcadeScreen /> : s.task ? <TaskScreen /> : s.taskOffer ? <OfferScreen /> : s.node && TECH_BY_ID[s.node] ? <NodeScreen id={s.node} /> : isLabId(s.lab) ? <LabPage lab={s.lab} /> : <Hub pics={pics} />;
  return (
    <div class="overlay dim" id="lab">
      <div class={`panel lab${pics ? ' hub-pics' : ''}`}>
        <div class="lab-head">
          <img class="molly" src="/assets/molly/molly-avatar-256.png" alt="Professor Dr. Molly" />
          <div class="lab-title"><h2>{s.task?.mode === 'tune' || s.task?.mode === 'gear' ? '🔧 FIELD ENGINEERING' : s.task?.mode === 'call' ? '📻 MOLLY IS CALLING' : 'MOLLY INSTITUTE'}</h2><small>{s.task?.mode === 'tune' || s.task?.mode === 'gear' ? 'Real numbers from YOUR base — use what you learned' : s.task?.mode === 'call' ? 'A real problem at your base — solve it and help arrives' : <><span class="inst-sub">{INSTITUTE_SUBTITLE}</span>🛡️ Safe zone — you are shielded while you study</>}</small></div>
          <div class="lab-right">
            <Stars n={L.stars} />
            <ReadAloudPill level={L.level} icon={pics} />
            {pics ? (
              <div class="molly-more"><button class="pill" aria-label="More" title="More" aria-expanded={more} onClick={() => setMore(!more)}>⋯</button>
                {more && <div><button class="pill" onClick={() => { setMore(false); setPickLevel(true); }}>Level</button><button class="pill" onClick={() => { setMore(false); ui.set({ libraryOpen: true }); ui.send({ t: 'library' }); }}>📚 Library</button></div>}
              </div>
            ) : <>
              {L.level >= 0 && <button class="pill" onClick={() => setPickLevel(true)}>Level: {LEVELS[L.level]}</button>}
              <button class="pill" onClick={() => { ui.set({ libraryOpen: true }); ui.send({ t: 'library' }); }}>📚 Library</button>
            </>}
            <button class="x" onClick={closeLab}>✕</button>
          </div>
        </div>
        {body}
      </div>
    </div>
  );
}

/** 🔊 Read every task aloud: on by default for Cadets, a switch for everyone. */
function readAloud(level: number) { try { const v = localStorage.getItem('leo.readAloud'); return v ? v === '1' : level === 0 || isLittle(); } catch { return level === 0; } }
const labSeen = () => { try { return localStorage.getItem('leo.labSeen') === '1'; } catch { return true; } }; // storage blocked: not "new", keep the normal picker
const markLabSeen = () => { try { localStorage.setItem('leo.labSeen', '1'); } catch { /* */ } };
/** Little profile: set at login (🧸 box), kept in localStorage. */
function isLittle() { try { return localStorage.getItem('leo.little') === '1'; } catch { return false; } }
function ReadAloudPill({ level, icon = false }: { level: number; icon?: boolean }) {
  const [, force] = useState(0);
  const on = readAloud(level);
  return <button class={`pill ${on ? 'go' : ''}`} title="Read every task aloud" aria-label="Read aloud" onClick={() => { try { localStorage.setItem('leo.readAloud', on ? '0' : '1'); } catch { /* */ } if (on) stopSpeaking(); force(x => x + 1); }}>{on ? '🔊' : '🔈'}{!icon && ' Read aloud'}</button>;
}

function LevelPick({ current, done }: { current: number; done: () => void }) {
  const opts = [
    { l: 0, title: 'Cadet', who: 'Grades 1–5 · about 6–10 years', what: 'Counting, times tables, simple science ideas, pictures and sliders.' },
    { l: 1, title: 'Engineer', who: 'Grades 6–9 · about 11–14 years', what: 'Formulas like P = V × I and Q = m·c·ΔT, balancing equations.' },
    { l: 2, title: 'Scientist', who: 'Grade 10+ · 15 and older', what: 'Efficiency, moles, latent heat, projectile motion.' },
  ];
  return (
    <div class="levelpick">
      <p class="say">Hello, scout! I'm Professor Dr. Molly. Choose your level — you can change it any time. <Speak text="Hello, scout! I'm Professor Doctor Molly. Choose your level. You can change it any time." /></p>
      <div class="levels">{opts.map(o => (
        <button class={`levelcard ${current === o.l ? 'on' : ''}`} onClick={() => { ui.send({ t: 'learnLevel', level: o.l }); done(); }}>
          <b>{o.title}</b><small>{o.who}</small><span>{o.what}</span>
        </button>
      ))}</div>
    </div>
  );
}

function nodeState(n: TechNode, nodes: string[], research: { node: string; done: number } | null, stars: number) {
  if (nodes.includes(n.id)) return 'done';
  if (research?.node === n.id) return 'running';
  const why = researchBlocker(n, nodes, stars);
  if (!why) return 'open';
  return n.requires.every(r => nodes.includes(r)) ? 'poor' : 'locked';
}

/** 🏛️ The hub: institute-wide things on top (level tip, 🔁 Daily review), then the 8 labs. */
function Hub({ pics }: { pics: boolean }) {
  const L = useUI().you!.learn;
  return (
    <div class="hub">
      {!pics && <p class="say">Welcome, scout! Pick a lab and research a topic: explore the lesson, solve {CHALLENGE_TASKS} tasks, unlock a building. Right answers earn ⭐</p>}
      {!pics && <LevelTip />}
      {!pics && L.review.available && (
        <div class="review">
          <div><b>🔁 Daily review</b> <small>{L.review.done >= L.review.need ? 'done — great memory! ✔' : `${L.review.done}/${L.review.need} · mixed tasks from your topics · ×2 ⭐`}</small></div>
          {L.review.done < L.review.need && <button class="pill go" onClick={() => ui.send({ t: 'task', mode: 'review' })}>START REVIEW</button>}
        </div>
      )}
      <div class="inst-grid">{LABS.map(l => <LabCard lab={l} />)}</div>
    </div>
  );
}

/** What a lab looks like for this player: researched / total, average mastery, and whether something new is waiting. */
function labStats(lab: LabDef, L: NonNullable<ReturnType<typeof useUI>['you']>['learn']) {
  const nodes = labTech(lab);
  const states = nodes.map(n => nodeState(n, L.nodes, L.research, L.stars));
  const topics = nodes.filter(n => n.topic).map(n => n.topic!);
  const mastery = topics.length ? Math.round(topics.reduce((a, t) => a + (L.mastery[t] ?? 0), 0) / topics.length) : null;
  return { nodes, states, total: nodes.length, done: states.filter(x => x === 'done').length, topics: topics.length, mastery, open: states.includes('open'), running: states.includes('running') };
}

const SPECIAL_NAME: Record<LabDef['special'][number], string> = { arcade: '⚡ Arcade', neurolab: '🪰 Fly brain', spacemap: '🚀 Space Map' };
function LabCard({ lab }: { lab: LabDef }) {
  const L = useUI().you!.learn;
  const st = labStats(lab, L);
  const extra = lab.special.map(x => SPECIAL_NAME[x]);
  const hot = st.open || st.running;
  const say = labSpeech(lab.id, lab.name);
  const dwell = useRef<null | (() => void)>(null);
  const stop = () => { dwell.current?.(); dwell.current = null; };
  // hover and keyboard focus both speak once after 600 ms, only when read-aloud is on (speak() also respects mute)
  const later = () => { stop(); dwell.current = hoverDwell(() => { dwell.current = null; if (readAloud(L.level)) speak(say); }); };
  useEffect(() => stop, []);
  return (
    <div class="labwrap">
    <button class={`labcard${hot ? ' hot' : ''}`} style={{ '--lc': lab.color }} data-lab={lab.id} onClick={() => { stop(); ui.send({ t: 'tm', k: 'lab_open', v: labTm(lab.id) }); ui.set({ lab: lab.id, node: null }); }}
      onFocus={e => { if ((e.currentTarget as HTMLElement).matches(':focus-visible')) later(); }} onBlur={stop}
      onPointerEnter={later} onPointerLeave={stop}>
      {st.running ? <span class="lbadge run">⏳ researching</span> : st.open ? <span class="lbadge new">NEW!</span> : st.total > 0 && st.done === st.total ? <span class="lbadge all">✔ all done</span> : null}
      <span class="li">{lab.icon}</span>
      <b class="ln">{lab.name}</b>
      <span class="lt">{lab.tagline}</span>
      <span class="lstats">
        <span>{[st.total ? `📘 ${st.total} topic${st.total > 1 ? 's' : ''}` : labPending(lab).length ? '📘 lesson soon' : '', ...extra].filter(Boolean).join(' · ')}</span>
        {st.total > 0 && <span class="lres">✔ {st.done}/{st.total}</span>}
      </span>
      <span class="lbar" title={st.mastery === null ? 'Research done' : 'Average mastery of this lab'}>
        <i style={{ width: `${st.mastery ?? (st.total ? (100 * st.done) / st.total : 0)}%` }} />
      </span>
      <small class="lmast">{st.mastery === null ? (st.total ? 'research progress' : 'experiments inside') : `mastery ${st.mastery}%`}</small>
    </button>
    <button class="lspeak" aria-label={`Say: ${say}`} title="Say the name" onClick={() => speak(say)}>🔊</button>
    </div>
  );
}

function NodeCard({ n }: { n: TechNode }) {
  const L = useUI().you!.learn;
  const st = nodeState(n, L.nodes, L.research, L.stars);
  return (
    <button class={`node ${st}`} onClick={() => ui.set({ node: n.id })}>
      <span class="ni">{n.icon}</span><b>{n.title}</b>
      <small>{st === 'done' ? '✔ learned' : st === 'running' ? `research ${L.research!.done}/${CHALLENGE_TASKS}` : st === 'locked' ? `needs ${n.requires.map(r => TECH_BY_ID[r].title).join(' + ')}` : n.cost ? `${n.cost} ⭐` : 'free'}</small>
      {n.topic && st === 'done' && <Mastery v={L.mastery[n.topic] ?? 0} />}
      <small class="unl">{n.unlocks.length ? `builds: ${n.unlocks.map(m => MODULE_BY_ID[m].icon + ' ' + MODULE_BY_ID[m].name).join(', ')}` : (n.perk ?? '')}</small>
    </button>
  );
}

/** One lab: its topics (tech nodes) and its special cards. */
function LabPage({ lab: id }: { lab: string }) {
  const L = useUI().you!.learn;
  const lab = LABS.find(l => l.id === id)!;
  const st = labStats(lab, L);
  const pending = labPending(lab);
  return (
    <div class="labpage" style={{ '--lc': lab.color }} data-lab={lab.id}>
      <button class="back" onClick={() => ui.set({ lab: null, node: null })}>← Molly Institute</button>
      <div class="labhero">
        <span class="li">{lab.icon}</span>
        <div class="lh-text"><h3>{lab.name}</h3><span class="lt">{lab.tagline}</span></div>
        {st.total > 0 && <div class="lh-stats"><span>✔ {st.done}/{st.total} researched</span>{st.mastery !== null && <Mastery v={st.mastery} />}</div>}
      </div>
      {(st.total > 0 || pending.length > 0) && (
        <div class="labnodes">
          {st.nodes.map(n => <NodeCard n={n} />)}
          {pending.map(p => (
            <div class="node soon"><span class="ni">{PENDING_TECH[p]?.icon ?? '🔬'}</span><b>{PENDING_TECH[p]?.title ?? p}</b><small>coming soon — Molly is still writing this lesson</small></div>
          ))}
        </div>
      )}
      {lab.special.includes('arcade') && <ArcadeCard />}
      {lab.special.includes('neurolab') && <><NeuroLabCard /><WormLabCard /></>}
      {lab.special.includes('spacemap') && <SpaceMapCard />}
      {lab.future && <p class="labfuture">🔭 Coming next: {lab.future}</p>}
    </div>
  );
}

/** Adaptive level: suggest a harder level when topics are mastered, an easier one when tasks keep going wrong. */
function LevelTip() {
  const L = useUI().you!.learn;
  const topics = Object.entries(L.know);
  const strong = topics.filter(([t]) => (L.mastery[t] ?? 0) >= 75).length;
  const weak = topics.filter(([, k]) => k.tries >= 6 && k.solved / k.tries < 0.4).length;
  if (L.level < 2 && strong >= 3) return (
    <div class="leveltip up"><span>🚀 You have mastered {strong} topics as {LEVELS[L.level]}. Ready for a bigger challenge?</span>
      <button class="pill go" onClick={() => ui.send({ t: 'learnLevel', level: L.level + 1 })}>Try {LEVELS[L.level + 1]}</button></div>
  );
  if (L.level > 0 && weak >= 2) return (
    <div class="leveltip down"><span>🙂 These tasks are tough. Practise a bit as {LEVELS[L.level - 1]} first — you can come back any time.</span>
      <button class="pill" onClick={() => ui.send({ t: 'learnLevel', level: L.level - 1 })}>Switch to {LEVELS[L.level - 1]}</button></div>
  );
  return null;
}

function NodeScreen({ id }: { id: string }) {
  const s = useUI(); const L = s.you!.learn;
  const n = TECH_BY_ID[id]; const topic = n.topic ? TOPIC_BY_ID[n.topic] : null;
  const st = nodeState(n, L.nodes, L.research, L.stars);
  const start = () => { if (st === 'open') ui.send({ t: 'research', node: id }); ui.send({ t: 'task', mode: 'research' }); };
  const action = st === 'done' ? (topic && <button class="big" onClick={() => ui.send({ t: 'task', topic: topic.id, mode: 'practice' })}>PRACTICE — EARN ⭐</button>)
    : st === 'running' ? <button class="big" onClick={start}>CONTINUE RESEARCH ({L.research!.done}/{CHALLENGE_TASKS})</button>
    : st === 'open' ? <button class="big" onClick={start}>START RESEARCH {n.cost ? `— ${n.cost} ⭐` : '(free)'}</button>
    : <p class="warn">{researchBlocker(n, L.nodes, L.stars)}</p>;
  return (
    <div>
      <button class="back" onClick={() => ui.set({ node: null, lab: labOfTech(id)?.id ?? ui.state.lab })}>← {labOfTech(id)?.name ?? 'Molly Institute'}</button>
      <h3 class="ntitle">{n.icon} {n.title} <small>{n.unlocks.length ? `unlocks ${n.unlocks.map(m => MODULE_BY_ID[m].name).join(', ')}` : (n.perk ?? '')}</small></h3>
      {topic ? <Lesson topic={topic} level={Math.max(0, L.level) as Level} /> : (
        <p class="say">This research mixes tasks from {n.requires.map(r => TECH_BY_ID[r].title).join(', ')}. Show that you can use them together!</p>
      )}
      <div class="actions">{action}</div>
      {topic && <MkBox topic={topic.id} />}
    </div>
  );
}

/** ⬆️ Mk II / Mk III: spend Molly Stars + mastery to make your buildings better for good. */
function MkBox({ topic }: { topic: TopicDef['id'] }) {
  const s = useUI(); const L = s.you!.learn; const d = MK_BY_TOPIC[topic];
  const gear = (Object.keys(GEAR_TOPIC) as (keyof typeof GEAR_TOPIC)[]).filter(g => GEAR_TOPIC[g] === topic).map(g => ARTIFACT_BY_ID[g]);
  if (!d && !gear.length) return null;
  const cur = L.mk?.[topic] ?? 1, m = L.mastery[topic] ?? 0;
  const why = d ? mkBlocker(topic, cur, L.stars, L.nodes, m) : null;
  return (
    <div class="mkbox">
      {d && <>
        <h4>⬆️ Upgrades for your buildings — what Molly Stars are for</h4>
        {[0, 1].map(i => (
          <div class={`mkrow ${cur > i + 1 ? 'have' : ''}`}><b>Mk {i ? 'III' : 'II'}</b> {d.perks[i]} <small>· {d.stars[i]} ⭐ · {d.mastery[i]}% mastery</small>{cur > i + 1 && ' ✔'}</div>
        ))}
        {cur < 3 && (why ? <p class="warn">{why}</p> : <button class="big" onClick={() => ui.send({ t: 'mk', topic })}>BUY MK {cur === 1 ? 'II' : 'III'} — {d.stars[cur - 1]} ⭐</button>)}
      </>}
      {!!gear.length && <p class="fine">🎒 This topic also unlocks better gear in the Levi Shop: {gear.map(a => `${a.icon} ${a.name}`).join(', ')} — level 2 needs this research, level 3 needs {GEAR_L3_MASTERY}% mastery (you: {m}%).</p>}
    </div>
  );
}

function Lesson({ topic, level }: { topic: TopicDef; level: Level }) {
  const [tab, setTab] = useState(0);
  const [solved, setSolved] = useState(false);
  const part: LessonPart = topic.lesson[level];
  const goal = exploreGoal(part.sim, part.simParams);
  useEffect(() => { setTab(0); setSolved(false); }, [topic.id, level]);
  const tabs = ['🔭 Explore', '💡 Idea', '🧮 Formula', '✏️ Example'];
  return (
    <div class="lesson">
      <div class="tabs">{tabs.map((t, i) => <button class={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{t}</button>)}</div>
      {tab === 0 && <LessonSim part={part} onSolved={() => setSolved(true)} />}
      {tab === 1 && <div class="ltext"><p>{part.concept} <Speak text={part.concept} /></p><p class="real">🌍 In real life: {part.realLife}</p></div>}
      {tab === 2 && (
        <div class="formula">
          <Tex tex={part.formula} block />
          <table class="parts">{part.parts.map(p => <tr><td class="sym">{p.sym}</td><td>{p.means}</td><td class="u">{p.unit ?? ''}</td></tr>)}</table>
        </div>
      )}
      {tab === 3 && <Example topic={topic.id} level={level} />}
      <div class="lnav">
        {tab > 0 && <button class="pill" onClick={() => setTab(tab - 1)}>← back</button>}
        {tab < 3 && (tab === 0 && goal && !solved
          ? <button class="pill" onClick={() => setTab(1)}>skip →</button>
          : <button class={`pill go${tab === 0 && solved ? ' glow' : ''}`} onClick={() => setTab(tab + 1)}>next →</button>)}
      </div>
    </div>
  );
}

function LessonSim({ part, onSolved }: { part: LessonPart; onSolved: () => void }) {
  const cfg = lessonSlider(part.sim, part.simParams);
  const goal = exploreGoal(part.sim, part.simParams);
  const [v, setV] = useState(cfg.start);
  const [won, setWon] = useState<number | null>(null);
  useEffect(() => { setV(cfg.start); setWon(null); }, [part]);
  // 🎯 solved when the slider rests on a right value for a moment (not just swept past it)
  useEffect(() => {
    if (!goal || won !== null || !goal.ok(v)) return;
    const t = setTimeout(() => { setWon(v); onSolved(); }, 700);
    return () => clearTimeout(t);
  }, [v, won]);
  const params = { ...part.simParams };
  if (part.sim === 'molecules') params.water = v;
  if (part.sim === 'growth') delete params.water;
  if (part.sim === 'area') params.width = part.simParams.width;
  if (part.sim === 'turret') params.target = part.simParams.target;
  return (
    <div>
      <p class="say">🔭 Play first: move the slider and watch. {part.simCaption}</p>
      {goal && <div class={`challenge${won !== null ? ' won' : ''}`}>{won === null
        ? <>🎯 <b>Molly's challenge:</b> {goal.ask} <Speak text={goal.ask} /></>
        : <>✅ <b>Solved!</b> {goal.done(won)} <Speak text={goal.done(won)} /></>}</div>}
      <SimCanvas state={{ sim: part.sim, params, value: part.sim === 'molecules' ? 0 : v, reveal: true, unit: cfg.unit }} height={180} />
      <div class="sliderrow"><span class="slabel">{cfg.label}</span>
        <input type="range" min={cfg.min} max={cfg.max} step={cfg.step} value={v} onInput={e => setV(parseFloat((e.target as HTMLInputElement).value))} />
        <span class="sval">{v}</span></div>
    </div>
  );
}

function Example({ topic, level }: { topic: TopicDef['id']; level: Level }) {
  const ex = calcTasks(topic, level, 7)[0];
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(0), [topic, level]);
  return (
    <div class="example">
      <p class="q">{ex.prompt} <Speak text={ex.prompt} /></p>
      <ol>{ex.steps.slice(0, shown).map(st => <li>{st}</li>)}</ol>
      {shown < ex.steps.length ? <button class="pill go" onClick={() => setShown(shown + 1)}>show next step</button>
        : <p class="ok">That's the answer! Now try one yourself. 💪</p>}
    </div>
  );
}

/** ★ / ★★ / ★★★: pick one of three tasks — harder ones give more Molly Stars. */
function OfferScreen() {
  const s = useUI();
  const o = s.taskOffer!;
  const L = s.you!.learn;
  const base = [2, 3, 4][Math.max(0, L.level)];
  const kind = (t: (typeof o.options)[number]) => ({ choice: t.kind === 'choice' && t.sim ? '🔭 Predict' : '☑️ Choose', mistake: '🤖 Find the mistake', order: '🔢 Put in order', design: '✏️ Design', slider: '🎚 Try it', tiles: '🧩 Build it', number: '🧮 Calculate' }[t.kind]);
  const pick = (tid: number) => ui.send({ t: 'pick', tid });
  return (
    <div class="offerscreen">
      <div class="trow">
        <button class="back" onClick={() => ui.set({ taskOffer: null })}>← back</button>
        <span class="tmode">{TOPIC_BY_ID[o.options[1].topic].icon} {TOPIC_BY_ID[o.options[1].topic].title} · choose your challenge</span>
      </div>
      <p class="say">Pick ONE task. Harder tasks give more ⭐ Molly Stars!</p>
      <div class="offers">{o.options.map(t => (
        <button class={`offercard d${t.diff}`} onClick={() => pick(t.tid)}>
          <span class="stars">{'★'.repeat(t.diff)}<small>{['', ' Easy', ' Medium', ' Hard'][t.diff]}</small></span>
          <span class="reward">up to {base * t.diff} ⭐</span>
          <span class="kind">{kind(t)} · {LEVELS[t.level]}</span>
          <span class="prev">{t.prompt.length > 150 ? `${t.prompt.slice(0, 147)}…` : t.prompt}</span>
        </button>
      ))}</div>
    </div>
  );
}

function TaskScreen() {
  const s = useUI();
  const tm = s.task!; const t = tm.task; const r = s.result && s.result.tid === t.tid ? s.result : null;
  const [hint, setHint] = useState(false);
  useEffect(() => setHint(false), [t.tid]);
  useEffect(() => { if (readAloud(t.level)) speak(t.prompt.replace(/^Robot Bolt-9[^\n]*\n/, 'Robot Bolt nine made a mistake. ')); }, [t.tid]); // 🔊 Cadets hear every task (like Synthesis)
  const step = s.stepHint?.tid === t.tid ? s.stepHint.step : null;
  // bring the feedback into view (the panel scrolls on small screens)
  useEffect(() => { if (r) document.querySelector('#lab .resultbox')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [r?.tid, r?.triesLeft, r?.ok]);
  const finished = !!r && (r.ok || r.triesLeft === 0);
  const again = () => ui.send(tm.mode === 'research' ? { t: 'task', mode: 'research' } : tm.mode === 'review' ? { t: 'task', mode: 'review' } : { t: 'task', topic: t.topic, mode: 'practice' });
  const L = s.you!.learn;
  const reviewDone = tm.mode === 'review' && L.review.done >= L.review.need;
  const field = tm.mode === 'tune' || tm.mode === 'call' || tm.mode === 'gear';
  const next = () => { if (field) { closeLab(); return; } ui.set({ result: null, task: null, stepHint: null }); if (r?.researched) ui.set({ node: null, lab: labOfTech(r.researched)?.id ?? ui.state.lab }); else if (reviewDone) ui.set({ node: null }); else again(); };
  const submit = (a: Answer) => { if (finished) return; ui.send({ t: 'answer', tid: t.tid, resp: a, hint: !!step }); };
  const diffText = tm.diff ? ` · ${'★'.repeat(tm.diff)} ×${tm.diff}` : '';
  const modeText = tm.mode === 'research' ? `Research ${L.research ? L.research.done + 1 : CHALLENGE_TASKS}/${CHALLENGE_TASKS}` : tm.mode === 'review' ? `Daily review ${Math.min(L.review.done + 1, L.review.need)}/${L.review.need} · ×2 ⭐` : tm.mode === 'tune' ? '🔧 Field engineering · right = +25% for 30 min' : tm.mode === 'call' ? '📻 Molly is calling · right = help arrives' : tm.mode === 'gear' ? '🔧 Gear tuning · right = better gear for 30 min' : 'Practice';
  const kindTag = { choice: t.kind === 'choice' && t.sim ? '🔭 Predict' : '☑️ Choose', mistake: '🤖 Find the mistake', order: '🔢 Put in order', design: '✏️ Design', slider: '🎚 Try it', tiles: '🧩 Build it', number: '🧮 Calculate' }[t.kind];
  return (
    <div class="taskscreen" data-tid={t.tid}>
      <div class="trow">
        <button class="back" onClick={() => (field ? closeLab() : ui.set({ task: null, result: null, stepHint: null }))}>← back</button>
        <span class="tmode">{TOPIC_BY_ID[t.topic].icon} {TOPIC_BY_ID[t.topic].title} · {modeText} · {LEVELS[t.level]}{diffText}</span>
        <span class="kind">{kindTag}</span>
      </div>
      <p class="q">{t.prompt.split('\n').map((line, i) => i ? <><br />{line}</> : line)} <Speak text={t.prompt} /></p>
      <TaskWidget key={t.tid} task={t} locked={finished} revealed={t.kind === 'choice' ? finished : !!r} onSubmit={submit} verdict={r ? (r.ok ? 'good' : finished ? 'bad' : 'try') : undefined} />
      {!finished && (
        <div class="hints">
          {!hint && <button class="pill" onClick={() => setHint(true)}>💡 Thinking hint (free)</button>}
          {hint && !step && <button class="pill" onClick={() => ui.send({ t: 'hint', tid: t.tid })}>🪜 Show the first step (−1 ⭐)</button>}
        </div>
      )}
      {hint && !finished && (
        <div class="hintbox"><p>💡 {t.hint}</p><p class="triz"><b>Thinking trick — {t.triz.principle}:</b> {t.triz.text}</p>
          {step && <p class="step">🪜 First step: {step}</p>}</div>
      )}
      {r && (
        <div class={`resultbox ${r.ok ? 'good' : finished ? 'bad' : 'meh'}`}>
          {r.ok ? <p class="big-msg">✔ Correct! +{r.stars} <img src={STAR} alt="" /></p>
            : finished ? <p class="big-msg">Not this time — here is how to solve it:</p>
            : <p class="big-msg">{r.close ? 'So close!' : 'Not yet.'} {r.triesLeft} more try — look again.</p>}
          {!r.ok && r.why && <p class="why">🔍 {r.why}</p>}
          {r.steps && <ol>{r.steps.map(st => <li>{st}</li>)}</ol>}
          {r.mastery !== undefined && finished && <p class="mrow">{TOPIC_BY_ID[t.topic].icon} {TOPIC_BY_ID[t.topic].title} mastery <Mastery v={r.mastery} /></p>}
          {r.researched && (TECH_BY_ID[r.researched].unlocks.length
            ? <p class="ok">🔬 Research complete! You can now build: {TECH_BY_ID[r.researched].unlocks.map(m => MODULE_BY_ID[m].icon + ' ' + MODULE_BY_ID[m].name).join(', ')}. Press C to build.</p>
            : <p class="ok">🔬 Research complete! You got: {TECH_BY_ID[r.researched].perk}.</p>)}
          {reviewDone && finished && <p class="ok">🔁 Daily review done — great memory!</p>}
          {finished && <button class="big" onClick={next}>{field ? (r.ok ? '⚙️ BACK TO MY BASE' : 'BACK TO MY BASE') : r.researched ? 'BACK TO THE LAB' : reviewDone ? 'BACK TO THE INSTITUTE' : 'NEXT TASK →'}</button>}
        </div>
      )}
    </div>
  );
}

// ---------------- Library ----------------
function Library() {
  const s = useUI();
  const [tab, setTab] = useState<'learned' | 'tasks'>('learned');
  const [mistakes, setMistakes] = useState(false);
  if (!s.libraryOpen || !s.you) return null;
  const L = s.you.learn; const level = Math.max(0, L.level) as Level;
  const learned = TOPICS.filter(t => L.nodes.includes(t.id) || (L.know[t.id]?.tries ?? 0) > 0);
  const list = (s.library ?? []).filter(a => !mistakes || !a.ok);
  return (
    <div class="overlay dim" id="library">
      <div class="panel lab">
        <div class="lab-head">
          <img class="molly" src="/assets/molly/molly-avatar-256.png" alt="" />
          <div class="lab-title"><h2>LIBRARY</h2><small>Everything you have learned on Leo Planet</small></div>
          <div class="lab-right"><Stars n={L.stars} /><button class="x" onClick={closeLibrary}>✕</button></div>
        </div>
        <div class="tabs"><button class={tab === 'learned' ? 'on' : ''} onClick={() => setTab('learned')}>📘 What I learned ({learned.length})</button>
          <button class={tab === 'tasks' ? 'on' : ''} onClick={() => setTab('tasks')}>✏️ My tasks ({s.library?.length ?? 0})</button></div>
        {tab === 'learned' && (learned.length ? learned.map(t => {
          const k = L.know[t.id]; const part = t.lesson[level];
          return (
            <div class="libtopic">
              <h3>{t.icon} {t.title} {L.nodes.includes(t.id) && <span class="badge">researched</span>} <small>{k ? `${k.solved}/${k.tries} solved` : ''}</small> <Mastery v={L.mastery[t.id] ?? 0} /></h3>
              <p>{part.concept} <Speak text={part.concept} /></p>
              <Tex tex={part.formula} block />
              <p class="real">🌍 {part.realLife}</p>
            </div>
          );
        }) : <p class="say">Nothing yet. Visit the Molly Institute on the plaza and research your first topic!</p>)}
        {tab === 'tasks' && (
          <div>
            <label class="inline"><input type="checkbox" checked={mistakes} onChange={e => setMistakes((e.target as HTMLInputElement).checked)} /> only my mistakes (try them again in the Institute)</label>
            {list.map(a => (
              <details class={`att ${a.ok ? 'good' : 'bad'}`}>
                <summary>{a.ok ? '✔' : '✘'} {TOPIC_BY_ID[a.topic as keyof typeof TOPIC_BY_ID]?.icon} {a.prompt.replace(/^Robot Bolt-9[^\n]*\n(Problem: )?/, '🤖 Find the mistake: ')}</summary>
                <p>Your answer: <b>{a.resp}</b> · Correct: <b>{a.answer}</b> {a.stars ? `· +${a.stars} ⭐` : ''}</p>
                <ol>{a.steps.map(st => <li>{st}</li>)}</ol>
              </details>
            ))}
            {!list.length && <p class="say">No tasks here yet.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

/** 📻 Molly's call card: Y = help (a one-minute task), N = later. */
function CallCard() {
  const s = useUI(); const c = s.call;
  if (!c || s.labOpen) return null;
  return (
    <div class="callcard glass">
      <img class="molly" src="/assets/molly/molly-avatar-256.png" alt="" />
      <div><div class="k">📻 DR. MOLLY IS CALLING</div><b>{c.title}</b><p>{c.text}</p>
        <div class="btns"><button class="pill go" onClick={() => answerCall(true)}>Y — help Molly</button><button class="pill" onClick={() => answerCall(false)}>N — later</button></div></div>
    </div>
  );
}
export function answerCall(accept: boolean) { const c = ui.state.call; if (!c) return; ui.send({ t: 'callReply', id: c.id, accept }); ui.set({ call: null }); }

function App() { return <><Lab /><Library /><Rules /><Journal /><ClanPanel /><ToyScreen /><ProgressPanel /><News /><CallCard /><Intro /><Tutorial /><HintCard /><GrownUps /><DeleteMe /><FlyPetDock /></>; }

export function mountUI(root: HTMLElement) { render(<App />, root); }
export const uiPanelOpen = () => ui.state.labOpen || ui.state.libraryOpen || ui.state.rulesOpen || ui.state.journalOpen || ui.state.clanOpen || !!ui.state.toyGame || ui.state.toyAlbum || ui.state.toyMenu || ui.state.progressOpen || ui.state.newsOpen || ui.state.grownupsOpen || ui.state.deleteOpen;
export { closeLab, closeLibrary };
