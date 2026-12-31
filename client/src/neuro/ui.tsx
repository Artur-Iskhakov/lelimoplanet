// 🪰 Neuro Lab: Preact panels. main.ts owns the brain, the world and the canvases; this file only renders the
// controls around them from one small mutable state object (LabState) and calls LabApi for every action.
import { BACK, embedded, labReady, leaveLab } from '../ui/embed';
import { CALM_LOCK_HINT, isCalmLocked } from '../calm';
import { render, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { GOALS, type ExperimentState, type GoalKind } from './experiments';
import { ODORS, type OdorId } from './odors';
import type { NeuronTable } from './neurons';
import { type Key, type Lang } from './i18n';
import { EASY_GAMES, trView } from './easy';
import { linkHint } from './achievements';
import { WhyChip, WorldWhyChip } from '../whySo';
import { KEY_CLAIMS } from './claims';
import { LittlePath } from './littleView';
import type { Choice } from './little';
import type { FlyStage } from '../../../shared/flypet';
import type { Hatch, Medal, Wire } from './flySchool';
import { FLY_NAMES } from './flySchoolText';

// ------------------------------------------------------------------ state + api
export interface Group { id: string; key: Key; color: string; idx: number[] }
export interface Region { id: string; key: Key; color: string; n: number }
export interface Caption { id: number; text: string; kind: 'info' | 'reward' | 'punish' | 'reflex' | 'memory' }
export interface OptoView { id: number; type: string; mode: 'on' | 'off'; n: number }
export interface SaveSlot { id: string; name: string; when: number; hasWeights: boolean }

export interface LabState {
  /** 🙂 the easy view: fly + brain, game buttons, short words (easy.ts) */
  easy: boolean;
  lang: Lang;
  mock: boolean;
  exp: ExperimentState | null;
  coach: boolean;
  calm: boolean;
  muted: boolean;
  running: boolean;
  speed: number;
  manual: { pam: number; ppl1: number };
  reinforce: { pam: number; ppl1: number };
  captions: Caption[];
  selected: number;
  selRate: number;
  simTime: number;
  spikeRate: number;
  brainSpeed: number;
  fps: number;
  quality: 'high' | 'low';
  apl: boolean;
  learnRate: number;
  forget: number;
  opto: OptoView[];
  saves: SaveSlot[];
  tool: string;
  cam: 'chase' | 'orbit';
  drawer: boolean;
  credits: boolean;
  goalMenu: boolean;
  tellMsg: string;
  tellBusy: boolean;
  /** the optional Claude goal helper is on (GET /api/fly-goal is not 404) */
  aiHelper: boolean;
  hl: string | null;
  kcActive: number;
  sparseness: number;
  valence: number;
  smell: { emoji: string; name: string; color: string } | null;
  flyState: string;
  /** dopamine window of the protocol (player's turn when the coach is off): which button to press now */
  now: 'pam' | 'ppl1' | null;
  /** ⭐ Molly Stars link to the game tab (null = not known yet) and the small toasts about it (achievements.ts) */
  starLink: boolean | null;
  starToasts: StarToast[];
  /** VS-13 little path (U9): true = pictures only, no text box, full-lab panels not rendered */
  little: boolean;
  /** a grown-up opened the "for grown-ups" fold and chose the full lab: the little path stays off */
  grown: boolean;
  scene: 'pick' | 'play' | 'result' | 'again';
  /** T-maze test choices so far (U13) and the trained smell they are drawn with */
  choices: Choice[];
  littleOdor: OdorId;
  /** Molly's count, also the accessible name of the 6 pictures */
  littleResult: string;
  /** NOW! pulses harder after 1 missed window (U11) */
  nudge: boolean;
  /** window.close() was blocked: show the game tab as a picture (U15) */
  blocked: boolean;
  /** 🎓 Fly School (docs/specs/fly-pet.md): the strip, the stage being played, the wire pad, the ribbon, the hatch */
  school: SchoolState;
}
export interface SchoolState {
  /** one per stage (jump, drive, blue); at most one is 'next' (the only thing that pulses) */
  medals: Medal[];
  hatch: Hatch;
  level: number;
  /** the stage on screen now (null = the strip, or the free `eat` card) */
  stage: FlyStage | null;
  /** wire buttons whose light is on (the pad itself) */
  wires: Record<Wire, boolean>;
  /** ribbon steps lit by model events, and the wire whose cells fire */
  lit: boolean[];
  firing: Wire | null;
  /** the fly-out picture is playing */
  flyOut: boolean;
}
export interface StarToast { id: number; text: string; kind: 'sent' | 'wait' | 'stars' | 'none'; /** stars paid (the little path shows them as pictures) */ n?: number }

export interface LabApi {
  neurons: NeuronTable;
  groups: Group[];
  regions: Region[];
  setGoal(kind: GoalKind, odor?: OdorId, control?: OdorId, src?: 'card' | 'parser' | 'helper'): void;
  /** opto policy for a cell type: ok, l2 (acts in the learning centre) or blocked (with the reason) */
  optoPolicy(type: string, n: number): { mode: 'ok' | 'l2' | 'blocked'; why?: string };
  hasTeal: boolean;
  tell(text: string): void;
  dopamine(kind: 'pam' | 'ppl1', down: boolean): void;
  setCoach(on: boolean): void;
  setCalm(on: boolean): void;
  setMuted(on: boolean): void;
  /** say this caption again (English recordings only) */
  sayAgain(text: string): void;
  setRunning(on: boolean): void;
  setSpeed(x: number): void;
  setLang(l: Lang): void;
  setEasy(on: boolean): void;
  resetMemory(): void;
  setTool(t: string): void;
  setCam(c: 'chase' | 'orbit'): void;
  highlight(id: string | null): void;
  select(i: number): void;
  setMB(s: { apl?: boolean; learnRate?: number; forget?: number }): void;
  addOpto(type: string, mode: 'on' | 'off'): void;
  removeOpto(id: number): void;
  save(name: string): void | Promise<void>;
  load(id: string): void;
  del(id: string): void;
  set(p: Partial<LabState>): void;
  /** little path: start one of the three picture cards / go back to the cards */
  littleStart(id: 'jump' | 'eat' | 'teach' | 'drive'): void;
  littleReset(): void;
  /** 🎓 Fly School: open it from the full lab; tap a wire (1 s of light); tap the hatch */
  openSchool(): void;
  wireTap(w: Wire): void;
  hatch(): void;
}

let S: LabState;
let A: LabApi;
const subs = new Set<() => void>();
export function notify() { for (const f of subs) f(); }
function useLab(): LabState {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(n => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return S;
}
const T = (k: Key, v?: Record<string, string | number>) => trView(S.easy, S.lang, k, v);

// ------------------------------------------------------------------ small pieces
/** "?" chip for an i18n string that has a claim id (claims.ts). Plain UI strings get no chip. */
function Why({ k }: { k: Key }) {
  const c = KEY_CLAIMS[k];
  return c === 'ui' ? null : <WhyChip claims={c} line={T(k)} lang={S.lang} />;
}
export function Chip({ kind, compact }: { kind: 'real' | 'model'; /** a narrow panel: the first part of the label only ("Real wiring", without "· FlyWire") and no "?" of its own; the tip stays on the chip */ compact?: boolean }) {
  const tip = kind === 'real' ? 'realTip' : 'modelTip', label = T(kind === 'real' ? 'real' : 'model');
  return <><span class={`chip ${kind}`} title={T(tip)}>{compact ? label.split(' · ')[0] : label}</span>{!compact && <Why k={tip} />}</>;
}
function Head({ title, sub, subWhy, tip, children }: { title: string; sub?: string; subWhy?: Key; tip?: string; children?: ComponentChildren }) {
  // subWhy: the "?" for the sub-line sits next to that line, not next to the Real/Model chip's own "?" (two "?" side by side read as a bug)
  return <div class="head-row"><h2 title={tip}>{title}{sub && <small>{sub}</small>}{subWhy && <Why k={subWhy} />}</h2><div class="chips">{children}</div></div>;
}
const goalCard = (k: GoalKind | null | undefined) => GOALS.find(g => g.kind === k);

// ------------------------------------------------------------------ top bar
function TopBar() {
  const s = useLab();
  const [text, setText] = useState('');
  const g = goalCard(s.exp?.goal);
  const holdBtn = (kind: 'pam' | 'ppl1') => ({
    onPointerDown: (e: PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); A.dopamine(kind, true); },
    onPointerUp: () => A.dopamine(kind, false),
    onPointerCancel: () => A.dopamine(kind, false),
    onKeyDown: (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); A.dopamine(kind, true); } },
    onKeyUp: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') A.dopamine(kind, false); },
  });
  const lvl = (k: 'pam' | 'ppl1') => Math.max(s.manual[k], s.reinforce[k]);
  if (s.little) return null; // U10: the text box (and every full-lab control) is not rendered in the little path
  return (
    <>
      <div class="brand">
        {embedded
          ? <button class="home" onClick={() => leaveLab(() => {})} aria-label={BACK[s.lang]} title={BACK[s.lang]} data-testid="nl-back"><svg viewBox="0 0 48 48" width="28" height="28" aria-hidden="true"><path d="M5 24 L24 7 L43 24 H37 V41 H28 V30 H20 V41 H11 V24 Z" fill="currentColor" /></svg></button>
          : <img src="/assets/molly/molly-star-48.png" alt="" />}
        <div><b>{T('title')}</b><small>{T('subtitle')}</small></div>
      </div>
      {s.easy ? (
        <fieldset class="easygames" aria-label={T('goalLabel')}>
          {GOALS.filter(x => x.kind in EASY_GAMES).map(x => (
            <button key={x.kind} class={s.exp?.goal === x.kind ? 'on' : ''} aria-pressed={s.exp?.goal === x.kind} onClick={() => A.setGoal(x.kind)}>
              <span class="ge" aria-hidden="true">{x.emoji}</span><b>{EASY_GAMES[x.kind as keyof typeof EASY_GAMES][s.lang]}</b>
            </button>
          ))}
        </fieldset>
      ) : <>
      <button class={`goalbtn ${s.goalMenu ? 'on' : ''}`} onClick={() => A.set({ goalMenu: !s.goalMenu })} aria-expanded={s.goalMenu}>
        <span class="ge">{g?.emoji ?? '🎯'}</span>
        <span class="gt"><small>{T('goalLabel')}</small><b>{g ? g.name[s.lang] : T('noGoal')}</b></span>
        <span class="caret">▾</span>
      </button>
      <form class="tell" onSubmit={e => { e.preventDefault(); if (text.trim()) A.tell(text.trim()); }}>
        <input value={text} onInput={e => setText((e.currentTarget as HTMLInputElement).value)} placeholder={T('tellPlaceholder')} maxLength={200} aria-label={T('tellPlaceholder')} />
        <button type="submit" disabled={s.tellBusy}>{T('tellGo')}</button>
        {s.aiHelper && <p class="ailine" data-testid="ai-line">{T('aiLine')}</p>}
        {s.tellMsg && <div class="tellmsg" role="status">{s.tellMsg}</div>}
      </form>
      </>}
      <div class="dopa">
        <button class="da reward" title={T('rewardHint')} {...holdBtn('pam')} style={{ '--lvl': lvl('pam') }}>
          <i class="fillbar" /><span class="em">🍬</span><span>{T('reward')}</span><kbd>R</kbd>
        </button>
        <button class="da punish" title={T('punishHint')} {...holdBtn('ppl1')} style={{ '--lvl': lvl('ppl1') }}>
          <i class="fillbar" /><span class="em">⚡</span><span>{T('punish')}</span><kbd>P</kbd>
        </button>
      </div>
      <label class="toggle" title={T('coachHint')}>
        <input type="checkbox" checked={s.coach} onChange={e => A.setCoach((e.currentTarget as HTMLInputElement).checked)} />
        <i /><span class="long">{T('coach')}</span><span class="short">{T('coachShort')}</span>
      </label>
      <div class="ctl">
        {!s.easy && <>
          <button class="plain" onClick={() => A.resetMemory()} title={T('resetMemoryHint')}>⟲ {T('resetMemory')}</button>
          <button class={`plain ${s.drawer ? 'on' : ''}`} onClick={() => A.set({ drawer: !s.drawer })}>⚗ {T('experiments')}</button>
        </>}
        {embedded && <button class="plain" data-testid="view-toggle" aria-pressed={!s.easy} onClick={() => A.setEasy(!s.easy)}>{s.easy ? (s.lang === 'ru' ? '🔬 Вся лаборатория' : '🔬 Full lab') : (s.lang === 'ru' ? '🙂 Проще' : '🙂 Easy')}</button>}
        <button class="icon" data-testid="school-open" onClick={() => A.openSchool()} aria-label={FLY_NAMES.school[s.lang]} title={FLY_NAMES.school[s.lang]}>🎓</button>
        <fieldset class="seg lang" aria-label="Language">
          {(['en', 'ru'] as const).map(l => <button key={l} class={s.lang === l ? 'on' : ''} onClick={() => A.setLang(l)}>{l.toUpperCase()}</button>)}
        </fieldset>
        <button class={`icon tap ${s.calm ? 'on' : ''}`} data-testid="calm-toggle" aria-label={isCalmLocked() ? (s.lang === 'ru' ? 'Спокойный свет. Вкл: устройство просит меньше движения' : `Calm lights. ${CALM_LOCK_HINT}`) : s.lang === 'ru' ? 'Спокойный свет' : 'Calm lights'} disabled={isCalmLocked()} aria-pressed={s.calm} onClick={() => A.setCalm(!s.calm)} title={isCalmLocked() ? (s.lang === 'ru' ? 'Вкл: устройство просит меньше движения' : CALM_LOCK_HINT) : s.lang === 'ru' ? 'Спокойный свет: без вспышек' : 'Calm lights: no bright flashes'}>
          {s.calm ? '🌙' : '✨'} <span class="lbl">{isCalmLocked() ? (s.lang === 'ru' ? 'Свет: спокойный' : 'Calm: on') : s.lang === 'ru' ? 'Спокойный свет' : 'Calm lights'}</span>
        </button>
        <button class={`icon tap ${s.muted ? 'on' : ''}`} data-testid="mute-toggle" aria-pressed={s.muted} onClick={() => A.setMuted(!s.muted)} aria-label={s.muted ? (s.lang === 'ru' ? 'Включить звук' : 'Sound on') : (s.lang === 'ru' ? 'Выключить звук' : 'Sound off')}>
          {s.muted ? '🔇' : '🔊'} <span class="lbl">{s.muted ? (s.lang === 'ru' ? 'Без звука' : 'Muted') : (s.lang === 'ru' ? 'Звук' : 'Sound')}</span>
        </button>
        <button class="icon" onClick={() => A.set({ credits: true })} title={T('credits')} aria-label={T('credits')}>ⓘ</button>
      </div>
    </>
  );
}

function GoalMenu() {
  const s = useLab();
  if (!s.goalMenu) return null;
  return (
    <div class="goalmenu" role="dialog" aria-label={T('goalLabel')}>
      {GOALS.map(g => (
        <button key={g.kind} class={`gcard ${s.exp?.goal === g.kind ? 'on' : ''}`} onClick={() => { A.set({ goalMenu: false }); A.setGoal(g.kind); }}>
          <span class="ge">{g.emoji}</span>
          <b>{g.name[s.lang]}</b>
          <small>{g.blurb[s.lang]}</small>
          <em class={g.learns ? 'learns' : 'reflex'}>{g.learns ? (s.lang === 'ru' ? 'учится' : 'learning') : (s.lang === 'ru' ? 'врождённое' : 'built in')}</em>
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ arena overlay
const TOOLS: { id: string; emoji: string; key?: Key; odor?: OdorId }[] = [
  { id: 'look', emoji: '👁', key: 'toolLook' },
  { id: 'sugar', emoji: '🍯', key: 'toolSugar' },
  { id: 'bitter', emoji: '🟣', key: 'toolBitter' },
  { id: 'water', emoji: '💧', key: 'toolWater' },
  ...ODORS.map(o => ({ id: o.id, emoji: o.emoji, odor: o.id })),
  { id: 'threat', emoji: '🦅', key: 'toolShadow' },
  { id: 'puff', emoji: '🌬', key: 'toolPuff' },
  { id: 'erase', emoji: '🧽', key: 'toolErase' },
];

/** the easy view keeps the tools that need no science word */
const EASY_TOOLS = new Set(['look', 'sugar', 'bitter', 'water', 'vinegar', 'blue', 'orange', 'banana', 'threat', 'puff', 'erase']);

/** short tool labels (the full name is in the tooltip) */
const SHORT: Record<Lang, Partial<Record<OdorId, string>>> = {
  en: { vinegar: 'Vinegar', geosmin: 'Mould', co2: 'CO₂', blue: 'Blue', orange: 'Orange', banana: 'Banana', teal: 'Teal' },
  ru: { vinegar: 'Уксус', geosmin: 'Плесень', co2: 'CO₂', blue: 'Синий', orange: 'Оранж.', banana: 'Банан', teal: 'Бирюз.' },
};

function ArenaUI() {
  const s = useLab();
  if (s.little) return null;
  const e = s.exp, g = goalCard(e?.goal);
  const status = e ? statusText(e) : '';
  return (
    <>
      <div class="ov-tl">
        <Head title={T('arena')}><Chip kind="model" /></Head>
        {g && (
          <div class="goalstatus">
            <span class="ge">{g.emoji}</span>
            <div>
              <b>{g.name[s.lang]}</b>
              <small>{status}</small>
              {e && e.goal !== 'free' && <div class="prog"><i style={{ width: `${Math.round((e.progress ?? 0) * 100)}%` }} /></div>}
              <p class="honest" title={T('modelTip')}>{T('honestNav')}<Why k="honestNav" /></p>
            </div>
          </div>
        )}
      </div>
      <div class="ov-tr">
        {!s.easy && <SimControls />}
        <fieldset class="seg">
          <button class={s.cam === 'chase' ? 'on' : ''} onClick={() => A.setCam('chase')}>{T('camChase')}</button>
          <button class={s.cam === 'orbit' ? 'on' : ''} onClick={() => A.setCam('orbit')}>{T('camOrbit')}</button>
        </fieldset>
      </div>
      <NowBanner />
      <Captions />
      <div class="tools" role="toolbar" aria-label={T('toolHint')}>
        {TOOLS.filter(t => !s.easy || EASY_TOOLS.has(t.id)).map(t => {
          const od = t.odor ? ODORS.find(o => o.id === t.odor) : null;
          const label = od ? SHORT[s.lang][od.id] ?? od.name[s.lang] : T(t.key!);
          const full = od ? od.name[s.lang] : label;
          return (
            <button key={t.id} class={`tool ${s.tool === t.id ? 'on' : ''}`} onClick={() => A.setTool(t.id)} title={od ? `${full}${od.madeUp ? (s.lang === 'ru' ? ' (выдуманный запах)' : ' (made-up smell)') : ''}` : label} style={od ? { '--tc': od.color } : undefined}>
              <span class="em">{t.emoji}</span><span class="tl">{label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function NowBanner() {
  const s = useLab();
  return s.now ? <NowButton key={s.now} kind={s.now} /> : null;
}
function NowButton({ kind }: { kind: 'pam' | 'ppl1' }) {
  const held = useRef(false), pam = kind === 'pam';
  const hold = (on: boolean) => { if (held.current !== on) { held.current = on; A.dopamine(kind, on); } };
  // the window can end under the finger: the button is gone and never hears the release, so let go here (or the signal stays on for ever)
  useEffect(() => () => hold(false), []);
  return (
    <button class={`nowbanner ${pam ? 'reward' : 'punish'}`} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); hold(true); }} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)}>
      <span class="em">{pam ? '🍬' : '⚡'}</span>{T(pam ? 'nowReward' : 'nowPunish')}<kbd>{pam ? 'R' : 'P'}</kbd>
    </button>
  );
}

function SimControls() {
  const s = useLab();
  return (
    <>
      <button class="icon" onClick={() => A.setRunning(!s.running)} title={s.running ? T('pause') : T('play')} aria-label={s.running ? T('pause') : T('play')}>{s.running ? '❚❚' : '▶'}</button>
      <fieldset class="seg" aria-label={T('speed')} title={T('speed')}>
        {[0.25, 0.5, 1, 2].map(x => <button key={x} class={s.speed === x ? 'on' : ''} onClick={() => A.setSpeed(x)}>{x === 0.25 ? '¼' : x === 0.5 ? '½' : x}×</button>)}
      </fieldset>
    </>
  );
}

function statusText(e: ExperimentState): string {
  const vars: Record<string, string | number> = { ...e.statusVars };
  return A ? statusFmt(e.status, vars) : '';
}
let statusFmt: (key: string, vars: Record<string, string | number>) => string = k => k;

function Captions() {
  const s = useLab();
  const last = s.captions.slice(-2);
  if (!last.length) return null;
  return (
    <div class="captions" aria-live="polite">
      <img src="/assets/molly/molly-avatar-256.png" alt="Professor Dr. Molly" />
      <div class="bubbles">
        {last.map((c, i) => <p key={c.id} class={`cap ${c.kind} ${i === last.length - 1 ? 'new' : 'old'}`}>{c.text}</p>)}
      </div>
    </div>
  );
}

/** ⭐ experiments that succeed pay Molly Stars in the game (another tab): the link state and the toasts */
function StarsUI() {
  const s = useLab();
  if (s.little) return null; // the little path shows paid stars as pictures (littleView.tsx StarsPic) and no link
  return (
    <div class="stars-ui" aria-live="polite">
      {s.starToasts.map(t => <p key={t.id} class={`startoast ${t.kind}`}>{t.text}</p>)}
    </div>
  );
}

// ------------------------------------------------------------------ brain overlay
function BrainUI() {
  const s = useLab();
  const [more, setMore] = useState(() => window.innerHeight >= 980);
  if (s.little) return null;
  if (s.easy) return (
    <>
      <div class="ov-tl"><Head title={T('brain')} sub={T('brainSub')} subWhy="brainSub"><Chip kind="real" /></Head></div>
      {s.starLink === false && <a class="starlink" href="/" target="_blank" rel="noopener">{linkHint(s.lang)}</a>}
    </>
  );
  return (
    <>
      <div class="ov-tl">
        <Head title={T('brain')} sub={T('brainSub')} subWhy="brainSub"><Chip kind="real" /></Head>
      </div>
      <div class="legend" onPointerLeave={() => A.highlight(null)}>
        {A.regions.map(r => (
          <button key={r.id} class={`lg region ${s.hl === r.id ? 'on' : ''}`} onPointerEnter={() => A.highlight(r.id)} onFocus={() => A.highlight(r.id)} onBlur={() => A.highlight(null)}
            onClick={() => A.highlight(s.hl === r.id ? null : r.id)}>
            <i style={{ background: r.color, boxShadow: `0 0 8px ${r.color}` }} /><span class="lg-t">{T(r.key)}</span><em>{fmtN(r.n, s.lang)}</em>
          </button>
        ))}
        <p class="lg-note" title={T('modelTip')}><Chip kind="model" /><span>{T('brainL2Note')}</span></p>
        <button class="lg-more" aria-expanded={more} title={T('legendHint')} onClick={() => setMore(!more)}>{T('cellGroups')} {more ? '▴' : '▾'}</button>
        {more && A.groups.map(g => (
          <button key={g.id} title={g.id === 'ppl1' ? T('pplNote') : undefined} class={`lg grp ${s.hl === g.id ? 'on' : ''}`} onPointerEnter={() => A.highlight(g.id)} onFocus={() => A.highlight(g.id)} onBlur={() => A.highlight(null)}
            onClick={() => g.idx.length && A.select(g.idx[0])}>
            <i class="ring" style={{ borderColor: g.color }} /><span class="lg-t">{T(g.key)}</span><em>{fmtN(g.idx.length, s.lang)}</em>
          </button>
        ))}
      </div>
      <Inspector />
      {s.starLink === false && <a class="starlink" href="/" target="_blank" rel="noopener">{linkHint(s.lang)}</a>}
      <div class="brainstats">
        <span><b>{(s.simTime / 1000).toFixed(1)} s</b> {T('simTime')}</span>
        <span><b>{fmtN(Math.round(s.spikeRate), s.lang)}</b> {s.lang === 'ru' ? 'импульсов/с' : 'spikes/s'}</span>
        <span><b>{s.brainSpeed.toFixed(2)}×</b></span>
        {s.mock && <span class="mock">{T('mockBadge')}</span>}
        {!s.running && <span class="paused">{T('paused')}</span>}
      </div>
    </>
  );
}

function Inspector() {
  const s = useLab();
  const i = s.selected;
  if (i < 0) return null;
  const n = A.neurons;
  const side = n.sideOf(i);
  const sideT = side === 'left' ? T('sideLeft') : side === 'right' ? T('sideRight') : side === 'center' ? T('sideCenter') : '—';
  const type = n.typeOf(i);
  return (
    <div class="inspector" role="dialog" aria-label={n.label(i)}>
      <button class="x" onClick={() => A.select(-1)} aria-label={T('inspClose')}>✕</button>
      <h3>{n.label(i)}</h3>
      <p class="sc">{n.superClassOf(i).replace(/_/g, ' ')}{n.classOf(i) ? ` · ${n.classOf(i).replace(/_/g, ' ')}` : ''}</p>
      <dl>
        <dt>{T('inspType')}</dt><dd>{type || '—'}</dd>
        <dt>{T('inspNT')}<Why k="inspNT" /></dt><dd>{n.ntOf(i) || '—'}</dd>
        <dt>{T('inspSide')}</dt><dd>{sideT}</dd>
        <dt>{T('inspIn')} / {T('inspOut')}</dt><dd class="num">{n.inDeg[i]} / {n.outDeg[i]}</dd>
        <dt>{T('inspRate')}</dt><dd class="num rate">{s.selRate.toFixed(1)} Hz</dd>
      </dl>
      <a href={`https://codex.flywire.ai/app/cell_details?root_id=${n.ids[i]}`} target="_blank" rel="noopener noreferrer" title={S.lang === 'ru' ? '↗ уводит из Leo Planet' : '↗ leaves Leo Planet'}>{T('inspCodex')} ↗</a>
      <p class="rid">FlyWire root id {n.ids[i]}</p>
      {type && (
        <div class="row">
          <button disabled={A.optoPolicy(type, n.byType.get(type)?.length ?? 1).mode === 'blocked'} title={A.optoPolicy(type, n.byType.get(type)?.length ?? 1).why} onClick={() => A.addOpto(type, 'on')}>{T('optoOn')}</button>
          <button class="stop" onClick={() => A.addOpto(type, 'off')}>{T('optoOff')}</button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ bottom heads
function MBHead() {
  if (useLab().little) return null;
  return <Head title={T('mbTitle')} sub={T('mbSub')} tip={T('mbLines')}><span class="headhint" title={T('mbLines')}>{T('mbLinesShort')}</span><Why k="mbTitle" /><Chip kind="real" /><Chip kind="model" /></Head>;
}
function CurveHead() {
  const s = useLab();
  if (s.little) return null;
  const e = s.exp;
  const pi = e?.pi;
  return (
    <Head title={T('curveTitle')}>
      {e?.curveKind === 'PI' && pi !== null && pi !== undefined && <span class="kpi">PI {pi >= 0 ? '+' : ''}{pi.toFixed(2)}</span>}
      <Chip kind="model" />
    </Head>
  );
}
function MotorHead() {
  if (useLab().little) return null;
  // The narrowest panel (294 px at 1280, 350 px at most): two full chips with a "?" each and the panel's own "?" are 450 px wide,
  // so they were cut off at every width, in English and in Russian. Here the chips are compact (short label, their tip on hover)
  // and ONE "?" explains both: these neurons are real, what drives them is a model. If the row is still too narrow (Russian,
  // 1280 px) the chips go under the title; the "?" is a 44 px tap target, so it overlaps the lines a little and the raster keeps its room.
  return (
    <div class="head-row" style={{ flexWrap: 'wrap', gap: '0 10px' }}>
      <h2>{T('motorTitle')}</h2>
      <div class="chips" style={{ margin: '-9px 0 -9px auto' }}><Chip kind="real" compact /><Chip kind="model" compact /><Why k="motorModelTip" /></div>
    </div>
  );
}

// ------------------------------------------------------------------ drawer
function Drawer() {
  const s = useLab();
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  if (!s.drawer) return null;
  const hits = q.trim().length >= 2 ? A.neurons.search(q, 12) : [];
  return (
    <aside class="drawer" aria-label={T('experiments')}>
      <div class="dh"><h2>⚗ {T('experiments')}</h2><button class="x" onClick={() => A.set({ drawer: false })} aria-label={T('close')}>✕</button></div>
      <section>
        <h3>{T('aplTitle')} <Chip kind="model" /><Why k="aplTitle" /></h3>
        <label class="toggle big">
          <input type="checkbox" checked={s.apl} onChange={e => A.setMB({ apl: (e.currentTarget as HTMLInputElement).checked })} />
          <i /><span>{s.apl ? T('aplOn') : T('aplOff')}</span>
        </label>
        <div class="molly-note"><img src="/assets/molly/molly-star-48.png" alt="" /><p>{s.apl ? T('aplExplainOn') : T('aplExplainOff')}</p></div>
        <button class="preset" disabled={!A.hasTeal} title={A.hasTeal ? T('aplPresetHint') : T('aplPresetSoon')}
          onClick={() => { A.setGoal('conditionOdor', 'blue', 'teal' as OdorId); A.set({ drawer: false }); }}>🧪 {T('aplPreset')}</button>
        <p class="hint">{A.hasTeal ? T('aplPresetHint') : T('aplPresetSoon')}</p>
      </section>
      <section>
        <h3>{T('learnRate')} <output>{s.learnRate.toFixed(1)}×</output></h3>
        <input type="range" min={0} max={3} step={0.1} value={s.learnRate} onInput={e => A.setMB({ learnRate: +(e.currentTarget as HTMLInputElement).value })} />
        <h3>{T('forget')} <output>{s.forget === 0 ? T('forgetNever') : `${Math.round(s.forget * 100)}%/${s.lang === 'ru' ? 'мин' : 'min'}`}</output></h3>
        <input type="range" min={0} max={0.5} step={0.01} value={s.forget} onInput={e => A.setMB({ forget: +(e.currentTarget as HTMLInputElement).value })} />
      </section>
      <section>
        <h3>{T('optoTitle')} <Chip kind="real" /><Why k="optoTitle" /></h3>
        <p class="hint">{T('optoHint')}</p>
        <input type="search" value={q} onInput={e => setQ((e.currentTarget as HTMLInputElement).value)} placeholder={T('optoSearch')} aria-label={T('optoSearch')} />
        <div class="hits">
          {hits.map(h => {
            // a FlyWire root id finds ONE neuron: opto works on cell types, so show it in the inspector instead
            if (h.kind === 'neuron') return (
              <div key={h.label} class="hit">
                <span>{h.label}</span>
                <button onClick={() => { A.select(h.indices[0]); A.set({ drawer: false }); }}>{T('optoShow')}</button>
              </div>
            );
            const pol = A.optoPolicy(h.label, h.indices.length);
            return (
              <div key={h.label} class={`hit ${pol.mode === 'blocked' ? 'blocked' : ''}`} title={pol.why}>
                <span>{h.label}<em>{h.indices.length}</em>{pol.mode === 'l2' && <small class="l2">{T('optoL2')}</small>}{pol.mode === 'blocked' && <small class="bl">{T('optoBlocked', { why: pol.why ?? '' })}</small>}</span>
                {/* only switching ON can be blocked; silencing is always allowed */}
                <button disabled={pol.mode === 'blocked'} onClick={() => A.addOpto(h.label, 'on')}>{T('optoOn')}</button>
                <button class="stop" onClick={() => A.addOpto(h.label, 'off')}>{T('optoOff')}</button>
              </div>
            );
          })}
        </div>
        <div class="manips">
          {s.opto.length ? s.opto.map(o => (
            <div key={o.id} class={`manip ${o.mode}`}>
              <span>{o.mode === 'on' ? '💡' : '⦸'} {o.type} <em>{o.n}</em></span>
              <button class="x" onClick={() => A.removeOpto(o.id)} aria-label={T('close')}>✕</button>
            </div>
          )) : <p class="hint">{T('optoNone')}</p>}
        </div>
      </section>
      <section>
        <h3>{T('saveTitle')} <WorldWhyChip card="why-saved-fly-paused" lang={s.lang} links /></h3>
        <form class="saverow" onSubmit={e => { e.preventDefault(); A.save(name.trim() || `Fly ${s.saves.length + 1}`); setName(''); }}>
          <input value={name} onInput={e => setName((e.currentTarget as HTMLInputElement).value)} placeholder={`Fly ${s.saves.length + 1}`} maxLength={24} aria-label={T('saveBtn')} />
          <button type="submit">{T('saveBtn')}</button>
        </form>
        {s.saves.length ? s.saves.map(v => (
          <div key={v.id} class="slot">
            <span>🪰 {v.name}{v.hasWeights ? ' 🧠' : ''}<em>{new Date(v.when).toLocaleString(s.lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</em></span>
            <button onClick={() => A.load(v.id)}>{T('loadBtn')}</button>
            <button class="stop" onClick={() => A.del(v.id)}>{T('delBtn')}</button>
          </div>
        )) : <p class="hint">{T('saveEmpty')}</p>}
      </section>
    </aside>
  );
}

// ------------------------------------------------------------------ credits
const CREDITS: { what: { en: string; ru: string }; who: string | { en: string; ru: string }; lic?: string; url?: string; real: boolean; note?: boolean }[] = [
  { what: { en: 'The wiring diagram (connectome)', ru: 'Схема мозга (коннектом)' }, who: 'FlyWire Consortium · Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature · FlyWire v783', lic: 'CC-BY 4.0', url: 'https://flywire.ai', real: true },
  { what: { en: 'Neurotransmitter predictions', ru: 'Предсказания химических сигналов' }, who: 'Eckstein et al. 2024, Cell', lic: 'CC-BY 4.0', real: true },
  { what: { en: 'Whole-brain spiking model', ru: 'Модель всего мозга с импульсами' }, who: { en: 'Shiu et al. 2024, Nature: a leaky integrate-and-fire model of the entire fly brain', ru: 'Shiu et al. 2024, Nature: модель всего мозга мушки, где нейроны копят заряд и дают импульсы (leaky integrate-and-fire)' }, real: false },
  { what: { en: 'Punishment dopamine (MODEL note)', ru: 'Дофамин наказания (заметка о МОДЕЛИ)' }, who: '', note: true, real: false },
  { what: { en: 'Browser engine, 3D fly, brain renderer', ru: 'Движок в браузере, 3D-муха, отрисовка мозга' }, who: 'FLY67 © 2026 Ruben Gexhaw', lic: 'MIT', real: false },
  { what: { en: 'Learning centre (mushroom body) science', ru: 'Наука о центре обучения (грибовидное тело)' }, who: { en: 'Aso et al. 2014 (MBON valence map) · Hige et al. 2015 (dopamine weakens KC→MBON synapses) · Lin et al. 2014 (APL keeps the Kenyon-cell code sparse; weaker APL makes similar smells harder to tell apart) · Li et al. 2020 (the full mushroom-body connectome)', ru: 'Aso et al. 2014 (карта MBON: «к запаху» или «от запаха») · Hige et al. 2015 (дофамин ослабляет синапсы KC→MBON) · Lin et al. 2014 (APL держит код клеток Кеньона редким; при слабом APL похожие запахи труднее различить) · Li et al. 2020 (полный коннектом грибовидного тела)' }, real: false },
  { what: { en: 'T-maze and the performance index', ru: 'Т-лабиринт и индекс выбора' }, who: 'Tully & Quinn 1985', real: false },
  { what: { en: 'Smells', ru: 'Запахи' }, who: { en: 'Semmelhack & Wang 2009 (vinegar) · Stensmyr et al. 2012 (geosmin) · Suh et al. 2004 (CO₂). Banana: an approximate model of a fruity smell. Blue, Orange and Teal are made-up training smells.', ru: 'Semmelhack & Wang 2009 (уксус) · Stensmyr et al. 2012 (геосмин) · Suh et al. 2004 (CO₂). Банан: примерная модель фруктового запаха. Синий, Оранжевый и Бирюзовый — выдуманные запахи для тренировки.' }, real: false },
  { what: { en: 'Future body', ru: 'Будущее тело' }, who: { en: 'NeuroMechFly v2 (Wang-Chen et al. 2024): a physics fly body. Not in this lab yet.', ru: 'NeuroMechFly v2 (Wang-Chen et al. 2024): физическое тело мушки. В этой лаборатории его пока нет.' }, real: false },
  { what: { en: 'Professor Dr. Molly, the game', ru: 'Профессор доктор Молли, игра' }, who: 'Leo Planet', real: false },
];
function Credits() {
  const s = useLab();
  if (!s.credits) return null;
  return (
    <div class="modal" role="dialog" aria-label={T('creditsTitle')}>
      <button class="backdrop" aria-label={T('close')} onClick={() => A.set({ credits: false })} />
      <div class="card">
        <button class="x" onClick={() => A.set({ credits: false })} aria-label={T('close')}>✕</button>
        <h2>{T('creditsTitle')}</h2>
        <p class="intro">{T('creditsIntro')}<Why k="creditsIntro" /></p>
        {s.aiHelper && <p class="intro" data-testid="ai-note">{T('aiNote')}</p>}
        <div class="legendchips"><Chip kind="real" /> <span>{T('realTip')}</span></div>
        <div class="legendchips"><Chip kind="model" /> <span>{T('modelTip')}</span></div>
        <ul>
          {CREDITS.map(c => (
            <li key={c.what.en}>
              <b>{c.what[s.lang]}</b>
              <span>{c.note ? T('pplNote') : typeof c.who === 'string' ? c.who : c.who[s.lang]}{c.lic && <em> · {c.lic}</em>}</span>
              {c.url && <a href={c.url} target="_blank" rel="noopener noreferrer" title={s.lang === 'ru' ? '↗ уводит из Leo Planet' : '↗ leaves Leo Planet'}>{c.url.replace('https://', '')} ↗</a>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ keyboard + layer
const ARROW_WIRE: Record<string, Wire> = { ArrowUp: 'fwd', ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'back' };
function Little() {
  const s = useLab();
  return s.little ? <LittlePath s={s} a={A} /> : null;
}

function Layer() {
  const s = useLab();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { labReady(() => !S.little); }, []); // the full lab holds unsaved training: only its house button leaves, never a stray Esc
  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => { const t = e.target as HTMLElement; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
    const down = (e: KeyboardEvent) => {
      // 🎓 stage `drive`: arrow keys are the four wires (single press, no hold)
      if (S.little && S.school.stage === 'drive' && S.scene === 'play' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && e.code in ARROW_WIRE) { e.preventDefault(); A.wireTap(ARROW_WIRE[e.code]); return; }
      if (S.little || isTyping(e) || e.repeat || e.metaKey || e.ctrlKey) return;
      if (e.code === 'KeyR') A.dopamine('pam', true);
      else if (e.code === 'KeyP') A.dopamine('ppl1', true);
      else if (e.code === 'Space' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); A.setRunning(!S.running); }
      else if (e.code === 'Escape') { A.set({ goalMenu: false, credits: false, drawer: false }); if (S.selected >= 0) A.select(-1); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') A.dopamine('pam', false);
      else if (e.code === 'KeyP') A.dopamine('ppl1', false);
    };
    // a held key or button must never stay "on" when the window loses focus
    const release = () => { A.dopamine('pam', false); A.dopamine('ppl1', false); };
    const vis = () => { if (document.hidden) release(); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', release); document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', release); document.removeEventListener('visibilitychange', vis); };
  }, []);
  if (s.little) return <div ref={ref} />;
  return <div ref={ref}>{s.goalMenu && <button class="scrim" aria-label={T('close')} onClick={() => A.set({ goalMenu: false })} />}<GoalMenu /><Drawer /><Credits /></div>;
}

const fmtN = (n: number, lang: Lang) => n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US');

export function mountUI(state: LabState, api: LabApi, fmtStatus: (key: string, vars: Record<string, string | number>) => string) {
  S = state; A = api; statusFmt = fmtStatus;
  const mount = (id: string, node: preact.VNode) => { const el = document.getElementById(id); if (el) render(node, el); };
  mount('top', <TopBar />);
  mount('arena-ui', <ArenaUI />);
  mount('brain-ui', <BrainUI />);
  mount('mb-head', <MBHead />);
  mount('curve-head', <CurveHead />);
  mount('motor-head', <MotorHead />);
  mount('layer', <Layer />);
  mount('little', <Little />);
  let stars = document.getElementById('stars-ui');
  if (!stars) { stars = document.createElement('div'); stars.id = 'stars-ui'; document.getElementById('app')?.appendChild(stars); }
  render(<StarsUI />, stars);
}
export function unmountUI() {
  for (const id of ['top', 'arena-ui', 'brain-ui', 'mb-head', 'curve-head', 'motor-head', 'layer', 'little', 'stars-ui']) { const el = document.getElementById(id); if (el) render(null, el); }
}
