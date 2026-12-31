// 🪰 Neuro Lab: page boot, loading screen, render loop and the wiring World ⇄ brain worker ⇄ ExperimentRunner ⇄ UI.
// Each brain frame (~30 Hz): world.update(motor Hz, MB valence) → runner.tick (coach dopamine, merged with the
// player's 🍬/⚡) → world.sense → 'sense' to the worker. The canvases are drawn every animation frame.
import { BrainView, REGIONS } from './brainView';
import { FlyView } from './flyView';
import { MBView, MBWiring } from './mbView';
import { drawLearningCurve, MotorBars, MOTOR_ROWS, setModelTag, SpikeRaster, type MotorRow } from './charts';
import { mountUI, notify, unmountUI, type Caption, type Group, type LabApi, type LabState, type Region, type SaveSlot } from './ui';
import { FACTS, NARR, STATUS_RU, fill, initialLang, tr, type Key, type Lang } from './i18n';
import { World } from './world';
import { defaultCoach, ExperimentRunner, GOALS, mergeReinforce, NARRATION_EN, STATUS_EN, type GoalKind } from './experiments';
import { parseGoal, goalHint } from './goals';
import { ODORS, odorById, isOdorId, type OdorId } from './odors';
import { decodeNeurons, type NeuronMeta, type NeuronTable } from './neurons';
import { fetchBytes } from './loader';
import { resolveCircuits } from './circuits';
import { MockBrain, type BrainPort } from './mock';
import { optoPolicy as simOptoPolicy, optoPolicyReason } from './sim';
import { initAudio, sfx } from '../audio';
import { stopVoice, voice } from '../ui/voice';
import { isCalm, isMuted, onCalmChange, setCalm, setMuted } from '../calm';
import { EASY_LINES, VIEW_KEY, initialEasy, verdict } from './easy';
import { LINES, LITTLE_CARDS, LITTLE_PONG_MS, LITTLE_WINDOW_MS, STILL_LOADING_MS, choiceOf, filledCount, isLittlePath, lineForNarration, nudgeFor, resultLine, smellName, type LineId } from './little';
import {
  BrakeLesson, CARD_STAGE, FlySchool, KcDots, NO_FRAME, NO_MORE, PET_SAVE_KEY, isWaitingFly, Ribbon, SCHOOL_KEY, SugarLesson, WIRE_BACK_TYPE, WirePad, avoidedCount, beadNeedsHelp, beadSpot,
  RIB, bluePassed, canStart, dangerPassed, groomNudge, hatchState, isExtraStage, medallions, stageLine, sugarSpot,
  type ExtraStage, type RibbonFrame, type SchoolApi, type SchoolCard, type SchoolMore, type Wire,
} from './flySchool';
import { FLY_LINES, brakeRowLine, dangerResultLine, type FlyLineId } from './flySchoolText';
import type { FlyStage } from '../../../shared/flypet';
import { NEURO_CHANNEL, labOf, parseNeuroBus } from '../../../shared/neuro';
import { AchievementDetector, NeuroLink, achText, starsText } from './achievements';
import type { NeuroKind } from '../../../shared/neuro';
import { goalTm } from '../../../shared/telemetry';
import type { FromWorker, MBData, MBFrame, MotorKey, OptoRule, Reinforce } from './types';

const qs = new URLSearchParams(location.search);
const MOCK = qs.get('mock') === '1';
const QUALITY = qs.get('quality'); // 'high' | 'low' locks the quality (screenshots, slow machines)
const BASE = '/neuro/';
const $ = (id: string) => document.getElementById(id)!;

// ------------------------------------------------------------------ loading screen
let lang: Lang = initialLang();
document.documentElement.lang = lang;
let factI = Math.floor(Math.random() * FACTS.en.length);
const showFact = () => { $('fact').textContent = FACTS[lang][factI % FACTS[lang].length]; factI++; };
$('load-title').textContent = tr(lang, 'loadTitle');
$('fact-k').textContent = tr(lang, 'didYouKnow');
showFact();
const factTimer = window.setInterval(showFact, 5200);
// U20: the fly outline fills up (no percent); after 10 s without progress "Still loading…" is captioned once
const PATH_LITTLE = qs.get('path') === 'little';
let earlyLittle = false; // a little profile in the game tab answers the ping while the 33 MB download runs (U9)
let loadP = 0, loadAt = performance.now(), stillSaid = false;
const setLoad = (p: number, msg: string) => {
  if (p > loadP) { loadP = p; loadAt = performance.now(); }
  $('load-fill').setAttribute('y', String(Math.round(80 * (1 - Math.min(1, p)))));
  $('load-msg').textContent = msg;
};
const stillTimer = window.setInterval(() => {
  if (stillSaid || performance.now() - loadAt < STILL_LOADING_MS) return;
  stillSaid = true;
  $('load-still').textContent = LINES.still[lang];
}, 1000);
try {
  if (typeof BroadcastChannel !== 'undefined' && !PATH_LITTLE) {
    const bc = new BroadcastChannel(NEURO_CHANNEL);
    bc.onmessage = e => { const m = parseNeuroBus(e.data); if (m?.t === 'neuroPong' && m.little) earlyLittle = true; };
    bc.postMessage({ t: 'neuroPing' });
    setTimeout(() => bc.close(), LITTLE_PONG_MS);
  }
} catch { /* no BroadcastChannel: the query or the grown-up decides */ }

boot().catch(err => {
  window.clearInterval(factTimer); window.clearInterval(stillTimer);
  console.error(err);
  setLoad(1, tr(lang, 'loadError', { msg: String((err as Error)?.message ?? err) }));
  $('loading').classList.add('error');
});

async function boot() {
  // 1) start the brain right away (the worker downloads the 31 MB connectome in parallel)
  let port: BrainPort | null = null;
  let readyRes!: () => void, readyRej!: (e: Error) => void;
  const ready = new Promise<void>((res, rej) => { readyRes = res; readyRej = rej; });
  let onFrame: ((m: Extract<FromWorker, { t: 'frame' }>) => void) | null = null;
  let onProbe: ((m: Extract<FromWorker, { t: 'probe' }>) => void) | null = null;
  let onWeights: ((m: Extract<FromWorker, { t: 'weights' }>) => void) | null = null;
  let onOverload: (() => void) | null = null;
  let mainLoaded = 0;
  const MAIN_BYTES = 1_772_110;
  let workerP = 0;
  const progress = () => setLoad(Math.min(0.92, 0.08 * Math.min(1, mainLoaded / MAIN_BYTES) + 0.84 * workerP), workerP < 1
    ? tr(lang, 'loadDownload', { mb: (workerP * 34.4).toFixed(1) }) : tr(lang, 'loadDecode'));
  const handle = (e: MessageEvent<FromWorker>) => {
    const m = e.data;
    if (m.t === 'frame') onFrame?.(m);
    else if (m.t === 'probe') onProbe?.(m);
    else if (m.t === 'weights') onWeights?.(m);
    else if ((m as { t: string }).t === 'overload') onOverload?.();
    else if (m.t === 'progress') {
      if (m.phase === 'download') { workerP = m.total ? Math.min(1, (m.loaded ?? 0) / m.total) : 0; progress(); }
      else setLoad(0.95, tr(lang, 'loadDecode'));
    } else if (m.t === 'ready') readyRes();
    else if (m.t === 'error') readyRej(new Error(m.message));
  };
  if (!MOCK) {
    const w = new Worker(new URL('./brain.worker.ts', import.meta.url), { type: 'module' });
    w.onerror = e => readyRej(new Error(e.message || 'worker failed'));
    port = w as unknown as BrainPort;
    port.onmessage = handle;
    port.postMessage({ t: 'init', base: BASE });
  }
  setLoad(0.02, tr(lang, 'loadNeurons'));

  // 2) neuron table + mushroom body for the views (main thread, 1.8 MB + 1 MB)
  const [meta, nbytes, mb] = await Promise.all([
    fetch(`${BASE}neurons.json`).then(r => r.json() as Promise<NeuronMeta>),
    fetchBytes(`${BASE}neurons.bin.gz`, l => { mainLoaded = l; progress(); }),
    fetch(`${BASE}mb.json`).then(r => r.json() as Promise<MBData>),
  ]);
  const neurons = decodeNeurons(nbytes, meta);
  if (MOCK) {
    port = new MockBrain(neurons, mb);
    port.onmessage = handle;
    port.postMessage({ t: 'init', base: BASE });
  }
  await ready;
  setLoad(1, tr(lang, 'loadReady'));
  start(port!, neurons, mb, h => { onFrame = h.frame; onProbe = h.probe; onWeights = h.weights; onOverload = h.overload; });
}

// ------------------------------------------------------------------ the lab
type Hooks = {
  frame: (m: Extract<FromWorker, { t: 'frame' }>) => void;
  probe: (m: Extract<FromWorker, { t: 'probe' }>) => void;
  weights: (m: Extract<FromWorker, { t: 'weights' }>) => void;
  overload: () => void;
};
function start(port: BrainPort, neurons: NeuronTable, mb: MBData, hook: (h: Hooks) => void) {
  const circuits = resolveCircuits(neurons);
  const wiring = new MBWiring(mb);
  const world = new World({ seed: 1, layout: 'arena', glomeruli: mb.glomeruli });
  const runner = new ExperimentRunner();
  const brain = new BrainView($('brain-canvas') as HTMLCanvasElement, neurons, mb);
  const fly = new FlyView($('arena-canvas') as HTMLCanvasElement, world);
  const mbView = new MBView($('mb-canvas') as HTMLCanvasElement, wiring);
  const motorBars = new MotorBars($('motor-canvas') as HTMLCanvasElement);
  const raster = new SpikeRaster($('raster-canvas') as HTMLCanvasElement, neurons.N);
  mbView.setLang(lang);
  setModelTag(tr(lang, 'model').toLowerCase());
  fly.lang = lang; fly.setScaleLabel(tr(lang, 'scaleBar'));

  const quality: 'high' | 'low' = QUALITY === 'low' ? 'low' : 'high';
  brain.setQuality(quality); fly.setQuality(quality);
  brain.setCalm(isCalm());

  // ---- legend groups (all from the FlyWire annotations / mb.json)
  const pam = mb.dan.filter((_, d) => mb.danCluster[d] === 0), ppl1 = mb.dan.filter((_, d) => mb.danCluster[d] === 1);
  const m = circuits.motors, sn = circuits.sensors;
  const groups: Group[] = [
    { id: 'kc', key: 'grpKC', color: '#ffc23d', idx: mb.kc },
    { id: 'mbon', key: 'grpMBON', color: '#4dff8f', idx: mb.mbon },
    { id: 'pam', key: 'grpPAM', color: '#ffd76a', idx: pam },
    { id: 'ppl1', key: 'grpPPL1', color: '#c472ff', idx: ppl1 },
    { id: 'pn', key: 'grpPN', color: '#ff8fb3', idx: mb.pn },
    { id: 'sugar', key: 'grpSugar', color: '#ffb547', idx: sn.sugar.idx },
    { id: 'mn9', key: 'grpMN9', color: '#ffe08a', idx: m.mn9.idx },
    { id: 'loom', key: 'grpLoom', color: '#7aa2ff', idx: [...sn.loomL.idx, ...sn.loomR.idx] },
    { id: 'gf', key: 'grpGF', color: '#ff4f6a', idx: m.gf.idx },
    { id: 'dna02', key: 'grpDNa02', color: '#62b7ff', idx: [...m.turnL.idx, ...m.turnR.idx] },
    { id: 'p9', key: 'grpP9', color: '#38e0ff', idx: [...m.walkL.idx, ...m.walkR.idx] },
    { id: 'mdn', key: 'grpMDN', color: '#ff9f6b', idx: m.back.idx },
    { id: 'adn1', key: 'grpADN1', color: '#b48cff', idx: m.groom.idx },
  ];
  const regionKey: Record<string, Key> = { optic: 'regOptic', visproj: 'regVisproj', central: 'regCentral', sez: 'regSez', sensory: 'regSensory', mb: 'regMb', endo: 'regEndo', other: 'regOther' };
  const regionIdx: number[][] = REGIONS.map(() => []);
  for (let i = 0; i < neurons.N; i++) regionIdx[brain.region[i]].push(i);
  const regions: Region[] = REGIONS.map((r, j) => ({ id: r.id, key: regionKey[r.id], color: r.color, n: regionIdx[j].length })).filter(r => r.id !== 'other' && r.n > 0);
  const hlIndex = (id: string | null): number[] | null => {
    if (!id) return null;
    const g = groups.find(x => x.id === id); if (g) return g.idx;
    const j = REGIONS.findIndex(r => r.id === id); return j >= 0 ? regionIdx[j] : null;
  };

  // ---- raster groups
  const rasterGroups = () => [
    { label: lang === 'ru' ? 'Сахар' : 'Sugar taste', color: '#ffb547', idx: sn.sugar.idx },
    { label: 'MN9', color: '#ffe08a', idx: m.mn9.idx },
    { label: lang === 'ru' ? 'Тень (LC4, LPLC2)' : 'Shadow (LC4, LPLC2)', color: '#7aa2ff', idx: [...sn.loomL.idx, ...sn.loomR.idx] },
    { label: 'Giant Fiber', color: '#ff4f6a', idx: m.gf.idx },
    { label: 'DNa02', color: '#62b7ff', idx: [...m.turnL.idx, ...m.turnR.idx] },
    { label: 'PAM 🍬', color: '#ffc23d', idx: pam },
  ];
  raster.setGroups(rasterGroups(), 3);

  // ---- state shared with the UI
  const S: LabState = {
    easy: initialEasy(qs.get('view')), lang, mock: MOCK, exp: null, coach: true, calm: isCalm(), muted: isMuted(), running: true, speed: 1, manual: { pam: 0, ppl1: 0 }, reinforce: { pam: 0, ppl1: 0 },
    captions: [], selected: -1, selRate: 0, simTime: 0, spikeRate: 0, brainSpeed: 0, fps: 60, quality,
    apl: true, learnRate: 1, forget: 0.02, opto: [], saves: [], tool: 'look', cam: 'chase', drawer: false, credits: false,
    goalMenu: false, tellMsg: '', tellBusy: false, aiHelper: false, hl: null, kcActive: 0, sparseness: 0, valence: 0, smell: null, flyState: 'resting', now: null,
    starLink: null, starToasts: [],
    little: false, grown: false, scene: 'pick', choices: [], littleOdor: 'blue', littleResult: '', nudge: false, blocked: false,
    school: { medals: [], hatch: 'closed', level: 0, stage: null, wires: { fwd: false, left: false, right: false, back: false }, lit: [], firing: null, flyOut: false },
  };
  // stages 4-7 keep their view state next to SchoolState (flySchool.ts SchoolMore): one writer for both
  type SchoolAll = LabState['school'] & SchoolMore;
  const setSchool = (p: Partial<SchoolAll>) => { S.school = { ...S.school, ...p } as SchoolAll; };
  setSchool(NO_MORE);
  // U18: show the AI line only when the optional helper is on (the route is 404 without ANTHROPIC_API_KEY, 405 for GET when on)
  fetch('/api/fly-goal', { method: 'GET', cache: 'no-store' }).then(r => r.json()).then((j: { on?: unknown }) => { S.aiHelper = j?.on === true; notify(); }, () => { /* offline / mock: no helper */ });
  S.saves = listSaves();
  cleanOrphanSaves(S.saves);
  let capId = 0;
  const lastSaid = new Map<string, number>();
  let littleOnly = false; // the little path shows only its own lines (littleSay), never the lab's narration
  const caption = (text: string, kind: Caption['kind'] = 'info', key = text, minGapMs = 0) => {
    if (S.little && !littleOnly) return;
    const now = performance.now();
    if (minGapMs && now - (lastSaid.get(key) ?? -1e9) < minGapMs) return;
    lastSaid.set(key, now);
    S.captions.push({ id: ++capId, text, kind });
    if (S.captions.length > 12) S.captions.shift();
    notify();
  };
  const narr = (key: string, vars: Record<string, string | number> = {}) => {
    const v = { ...vars };
    for (const k of ['odor', 'control', 'chosen']) if (typeof v[k] === 'string' && isOdorId(v[k])) { const o = odorById(v[k] as string)!; v[k] = `${o.emoji} ${o.name[lang]}`; }
    if (typeof v.pi === 'number') v.pi = (v.pi >= 0 ? '+' : '') + v.pi.toFixed(2);
    if (key === 'result.pi') v.verdict = verdict(lang, !!v.good);
    const s = (S.easy ? EASY_LINES[lang][key] : undefined) ?? NARR[lang][key] ?? (lang === 'en' ? NARRATION_EN[key] : undefined) ?? NARR.en[key] ?? NARRATION_EN[key] ?? key;
    return fill(s, v);
  };
  const statusFmt = (key: string, vars: Record<string, string | number>) => {
    const v = { ...vars };
    for (const k of ['odor', 'control']) if (typeof v[k] === 'string' && isOdorId(v[k])) { const o = odorById(v[k] as string)!; v[k] = `${o.emoji} ${o.name[lang]}`; }
    return fill((S.easy ? EASY_LINES[lang][key] : undefined) ?? (lang === 'ru' ? STATUS_RU[key] : undefined) ?? STATUS_EN[key] ?? key, v);
  };
  const kindOf = (key: string): Caption['kind'] => key.includes('punish') ? 'punish' : key.startsWith('coach') || key.includes('reward') ? 'reward' : key.includes('escape') || key.includes('groom') ? 'reflex' : key.startsWith('mem') || key.includes('memory') ? 'memory' : 'info';

  // ---- ⭐ Molly Stars: experiments that succeed go to the game tab over a BroadcastChannel (achievements.ts)
  const ach = new AchievementDetector();
  let starId = 0;
  const starToast = (text: string, kind: LabState['starToasts'][number]['kind'], n?: number) => {
    const id = ++starId;
    S.starToasts = [...S.starToasts, { id, text, kind, n }].slice(-3); notify();
    setTimeout(() => { S.starToasts = S.starToasts.filter(t => t.id !== id); notify(); }, 7000);
  };
  let openSent = false; // 📊 neuro_open: once per tab, when a game tab is first linked (0 = little path via ?little=1, 1 = full)
  // ---- 🎓 Fly School (docs/specs/fly-pet.md): progress lives here + in the game tab's server state; no stars, no coins
  const pad = new WirePad(), ribbon = new Ribbon();
  const syncSchool = () => { const v = school.view; setSchool({ medals: medallions(v), hatch: hatchState(v), level: v.level }); notify(); };
  const school: FlySchool = new FlySchool({
    post: m => { if (m.t === 'neuroFly' || m.t === 'neuroFlyAct') link.fly(m); },
    clock: () => performance.now(),
    onChange: () => syncSchool(),
    // a different (or a deleted) player linked: the lab fly's memory goes too (S9); the saved slot is already cleared
    onForeign: () => { port.postMessage({ t: 'resetMemory' }); probeGen++; for (const k in byOdor) delete byOdor[k as OdorId]; },
  });
  syncSchool();
  // the game tab cleared the kept lessons (another child logged in, or "Delete my player") while this page is open
  addEventListener('storage', e => { if (e.key === SCHOOL_KEY && e.newValue === null) school.forgotten(); });
  const onPet = (pet: Parameters<FlySchool['onServer']>[0], why?: Parameters<FlySchool['onServer']>[1]) => { school.onServer(pet, why); setTimeout(() => school.pump(), FlySchool.SEND_GAP_MS + 50); };
  const link = new NeuroLink({ onPet, onLinked: () => { if (!openSent) { openSent = true; link.tm('neuro_open', S.little || qs.get('little') === '1' ? 0 : 1); } }, onChange: () => { S.starLink = link.linked; if (link.linked === false) school.onUnlinked(); syncLittle(); notify(); }, onStars: m => labOf(m.kind) === '🪰 Neuro Lab' && starToast(starsText(m, lang), m.stars > 0 ? 'stars' : 'none', m.stars) });
  const achieved = (kinds: NeuroKind[]) => { for (const k of kinds) { starToast(achText(k, lang, link.linked), link.linked ? 'sent' : 'wait'); link.achieve(k); } };

  // ---- VS-13 little path (U9–U15): pictures first, captions, untimed NOW!, a 6-picture result
  const littleCs: OdorId = 'blue';
  /** a caption in the little path, with Molly's recorded voice where there is a clip (U1) */
  function littleText(text: string, kind: Caption['kind'] = 'info', said: readonly string[] = [text]) {
    if (lang === 'en') voice(...said); else stopVoice(); // recorded in English only
    littleOnly = true;
    try { caption(text, kind, text, 0); } finally { littleOnly = false; }
  }
  const littleSay = (id: LineId) => littleText(LINES[id][lang], id === 'hit' || id === 'help' ? 'reward' : id === 'jump' ? 'reflex' : 'info');
  const showScene = (scene: LabState['scene']) => { S.scene = scene; if (scene !== 'play') S.nudge = false; notify(); };
  let schoolForced = false; // 🎓 opened from the full lab's bar
  function syncLittle() {
    const want = isLittlePath({ query: PATH_LITTLE || schoolForced ? 'little' : null, linkLittle: link.little || earlyLittle, grown: S.grown });
    if (want === S.little) return;
    S.little = want;
    document.body.classList.toggle('little', want);
    if (want) {
      // U17: Calm lights is on by default in the little path unless the player stored a choice (calm.ts covers `?path=little`; a little profile arrives here)
      let storedCalm: string | null = null;
      try { storedCalm = localStorage.getItem('leo.calm'); } catch { /* private mode */ }
      if (storedCalm === null && !S.calm) { S.calm = true; brain.setCalm(true); }
      brain.setQuality('low'); // no bloom, and the brain panel is not shown: nothing flashes (U17)
      api.setRunning(true); api.setSpeed(1); // a lab left paused or slow: the little path has no buttons for that, its lessons would stand still
      api.setGoal('free'); // nothing starts by itself: the child picks a picture
      S.captions = []; S.choices = [];
      loadPet(); // the Fly School fly comes back with what it learned (reserved slot, this browser only)
      showScene('pick'); littleSay('pick');
    } else { endDrive(); endExtra(); setStage(null); stopVoice(); }
    notify();
  }
  // ---- 🎓 Fly School stages. Nothing here pays stars; nothing starts by itself (S5).
  const flySay = (id: FlyLineId) => littleText(FLY_LINES[id][lang], id === 'driveDone' ? 'reward' : 'info');
  function setStage(stage: FlyStage | null) { ribbon.reset(); kcDots.reset(); setSchool({ stage, lit: [], firing: null, ask: null, askNudge: false, dots: 0 }); }
  /** a stage (or a blue lesson) ended: keep the fly's memory in the reserved slot, tell the game tab */
  function stageDone(stage: FlyStage) { if (school.finish(stage) !== 'play') savePet(); }
  function savePet() {
    void snapshot().then(w => {
      if (!w) return;
      try { localStorage.setItem(PET_SAVE_KEY, JSON.stringify({ v: 1, weights: f32ToB64(w) })); } catch { /* private mode / quota: the medallions are still kept */ }
    });
  }
  function loadPet() {
    try {
      const d = JSON.parse(localStorage.getItem(PET_SAVE_KEY) ?? 'null') as { weights?: string | null } | null;
      if (!d?.weights) return;
      port.postMessage({ t: 'loadWeights', w: b64ToF32(d.weights) });
      for (const k in byOdor) delete byOdor[k as OdorId];
    } catch { /* broken save: the fly starts naive */ }
  }
  // stage `drive`: the fly rests; each wire tap switches one command-cell type on for 1 s of model time
  const drive = { on: false, setup: false, t: 0, doneAt: -1, helped: false, runs: 0, lastLine: '' as string, backSent: 0 };
  function syncWires() {
    const b = pad.backHz();
    if (b !== drive.backSent) {
      // MDN has no drive channel in the model: it is switched on like optogenetics (light), for the same 1 s
      drive.backSent = b;
      const rules: OptoRule[] = S.opto.map(o => ({ id: String(o.id), types: [o.type], mode: o.mode }));
      if (b > 0) rules.push({ id: 'wire-back', types: [WIRE_BACK_TYPE], mode: 'on', hz: b });
      port.postMessage({ t: 'opto', rules });
    }
    const w = S.school.wires;
    if (w.fwd !== pad.on('fwd') || w.left !== pad.on('left') || w.right !== pad.on('right') || w.back !== pad.on('back')) {
      setSchool({ wires: { fwd: pad.on('fwd'), left: pad.on('left'), right: pad.on('right'), back: pad.on('back') } }); notify();
    }
  }
  function startDrive() {
    runner.start('free'); S.exp = runner.state(); api.setCoach(false);
    pad.reset(); world.setManual(pad.out);
    Object.assign(drive, { on: true, setup: true, t: 0, doneAt: -1, helped: false, lastLine: '' });
    syncWires();
  }
  function endDrive() {
    if (!drive.on) return;
    drive.on = false; world.setManual(null); pad.reset(); syncWires();
  }
  /** one brain frame of the drive stage (dt = model ms), before the world moves */
  function driveFrame(dt: number) {
    if (drive.setup) return;
    pad.step(dt); syncWires();
    drive.t += dt;
    if (drive.doneAt < 0 && !drive.helped && beadNeedsHelp(drive.t, pad.taps)) {
      // Molly helps (GAME_RULE): the bead hops next to the fly
      drive.helped = true; world.drops = []; world.placeFoodAhead('sugar'); flySay('beadHelp');
    }
    if (drive.doneAt >= 0 && drive.t - drive.doneAt > 4500) { endDrive(); setStage(null); showScene('again'); backLine('more'); }
  }
  function wireTap(w: Wire) {
    if (!drive.on || drive.doneAt >= 0 || S.scene !== 'play') return;
    pad.tap(w); syncWires();
    const id: FlyLineId = w === 'fwd' ? 'wireFwd' : w === 'back' ? 'wireBack' : 'wireTurn';
    if (id !== drive.lastLine) { drive.lastLine = id; flySay(id); } // each wire is named the first time it is used, not on every tap
  }
  function hatch() {
    if (!school.release()) return;
    setSchool({ flyOut: true });
    flySay('hatch'); savePet(); notify();
    setTimeout(() => { setSchool({ flyOut: false }); notify(); }, 3600);
  }
  /** back on the strip: the level 3 / 4 line is said here, once (S14); otherwise the usual line. Never a "next lesson" line. */
  function backLine(dflt: 'more' | 'pick') { const l = school.levelLine(); if (l) flySay(l); else littleSay(dflt); }

  // ---- 🎓 stages 4-7 (spec §15.3): sugar, danger, groom, brake. Each reuses a lab goal; nothing begins by itself (S14).
  const kcDots = new KcDots();
  const extra = { sugar: null as SugarLesson | null, brake: null as BrakeLesson | null, groomMisses: 0, t: 0, treatAt: -1e9, base: null as Promise<Float32Array | null> | null };
  const csNow = (): OdorId => (S.school.stage === 'danger' ? 'orange' : littleCs);
  const brakeRows = (b: BrakeLesson) => b.runs.map(r => ({ ...r, text: brakeRowLine(lang, r.on, r.n) }));
  function resetPlay(odor: OdorId) {
    S.choices = []; S.littleResult = ''; S.nudge = false; S.blocked = false; S.littleOdor = odor; S.captions = [];
    for (const k of ['pam', 'ppl1'] as const) { btn[k].held = false; btn[k].until = 0; }
  }
  function startExtra(stage: ExtraStage) {
    extra.t = 0; extra.treatAt = -1e9;
    if (stage === 'sugar') {
      resetPlay(littleCs);
      extra.sugar = new SugarLesson();
      runner.start('findFood', { trials: 1, byTap: true }); api.setCoach(true); S.exp = runner.state();
      api.setTool('sugar'); // a floor tap now lands in fly.onPlace
      setSchool({ ask: 'floor' }); showScene('play'); flySay('sugarStart');
    } else if (stage === 'danger') {
      resetPlay('orange');
      // U11 rules as in stage blue: an 8 s window, Molly helps after 2 misses; the child's button gives the "danger" signal
      runner.start('avoidOdor', { odor: 'orange', control: 'blue', trials: 6, baseline: false, windowMs: LITTLE_WINDOW_MS });
      api.setCoach(false); S.exp = runner.state();
      showScene('play'); flySay('dangerStart');
    } else if (stage === 'groom') {
      resetPlay(littleCs);
      extra.groomMisses = 0;
      runner.start('groom', { trials: 1, byTap: true }); api.setCoach(true); S.exp = runner.state();
      setSchool({ ask: 'puff' }); showScene('play'); flySay('groomStart');
    } else {
      resetPlay(littleCs);
      extra.brake = new BrakeLesson(); extra.base = null;
      runner.stop(); S.exp = runner.state();
      world.clearObjects(); world.setLayout('arena'); world.resetFly();
      if (!S.apl) api.setMB({ apl: true });
      setSchool({ ask: 'brake', brake: { on: true, rows: [], running: false } }); showScene('play'); flySay('brakeStart');
    }
  }
  /** leave a stage 4-7 cleanly: the floor tool, the brake and the waiting runner go back to normal */
  function endExtra() {
    if (extra.sugar) { extra.sugar = null; api.setTool('look'); }
    const b = extra.brake;
    if (b) {
      // left half-way: the fly goes back to the memory it had before the first run (a lesson with the brake off is not kept)
      if (!b.done && b.runs.length + (b.running === null ? 0 : 1) > 0) void extra.base?.then(w => { if (w) { port.postMessage({ t: 'loadWeights', w }); for (const k in byOdor) delete byOdor[k as OdorId]; } });
      extra.brake = null; extra.base = null;
      if (!S.apl) api.setMB({ apl: true });
    }
  }
  /** stage sugar: the floor was tapped at (x, y) mm. The bead lands there, or 15 mm from the fly if the tap was closer. */
  function floorTap(x: number, y: number) {
    const L = extra.sugar;
    if (!L || S.scene !== 'play' || !L.ask || !runner.waiting) return;
    if (!runner.tap(world, sugarSpot(world.fly, { x, y }, world.R))) return;
    L.place(); setSchool({ ask: null }); flySay('sugarSmell'); notify();
  }
  function puffTap() {
    if (S.school.stage !== 'groom' || S.scene !== 'play' || !runner.tap(world)) return;
    setSchool({ ask: null, askNudge: false }); notify();
  }
  /** stage brake: the switch flips and a run begins with that brake state. Molly gives the three treats (coach on). */
  function brakeFlip() {
    const b = extra.brake;
    if (!b || S.school.stage !== 'brake' || S.scene !== 'play') return;
    const on = b.flip();
    if (on === null) return;
    // both runs begin from the same memory: the fly as it was before the first run (kept in this page only).
    // Run 2 starts only after the restore is posted, so no trial of run 2 can reach the worker before loadWeights.
    if (!extra.base) { extra.base = snapshot(); brakeRun(b, on); return; }
    void extra.base.then(w => {
      if (extra.brake !== b || b.running !== on || S.school.stage !== 'brake' || S.scene !== 'play') return;
      if (w) { port.postMessage({ t: 'loadWeights', w }); for (const k in byOdor) delete byOdor[k as OdorId]; }
      brakeRun(b, on);
    });
  }
  function brakeRun(b: NonNullable<typeof extra.brake>, on: boolean) {
    api.setMB({ apl: on });
    S.choices = []; S.littleResult = ''; extra.treatAt = -1e9;
    runner.start('conditionOdor', { odor: 'blue', control: 'teal', trials: 6, baseline: false, coach: true });
    api.setCoach(true); S.exp = runner.state();
    setSchool({ ask: null, brake: { on, rows: brakeRows(b), running: true } });
    flySay(on ? 'brakeReal' : 'brakeOff'); notify();
  }
  /** one brain frame of a stage 4-7 (model ms), after the world's events of this frame were read */
  function extraFrame(dt: number, mn9: boolean) {
    extra.t += dt;
    const L = extra.sugar;
    if (!L) return;
    if (L.frame(dt, mn9)) flySay('sugarTaste'); // only after eating AND the MN9 event (B1)
    if (runner.waiting && L.help()) {
      // Molly helps (GAME_RULE): she drops the bead right in front of the fly
      const f = world.fly;
      if (runner.tap(world, { x: f.x + Math.cos(f.th) * 1.6, y: f.y + Math.sin(f.th) * 1.6 })) { L.place(); setSchool({ ask: null }); flySay('beadHelp'); notify(); }
    }
  }
  /** runner narration in a stage 4-7. The full lab's text never shows; only the lines of stageLine(). */
  function extraNarration(stage: ExtraStage, key: string, vars: Record<string, string | number>) {
    if (key === 'test.choice' || key === 'test.nochoice') {
      if (runner.state().phase !== 'test') return;
      S.choices = [...S.choices, key === 'test.nochoice' ? 'none' : choiceOf(vars.chosen, csNow())];
      notify(); return;
    }
    if (stage === 'sugar' && key === 'trial.timeout' && extra.sugar) {
      // no fail state: the floor asks again; after two tries Molly drops the next bead (extraFrame)
      if (extra.sugar.timeout() === 'again') flySay('again');
      setSchool({ ask: extra.sugar.ask ? 'floor' : null }); notify(); return;
    }
    if (stage === 'groom' && key === 'groom.miss') {
      const nudge = groomNudge(++extra.groomMisses);
      setSchool({ ask: 'puff', askNudge: nudge }); flySay(nudge ? 'groomStart' : 'again'); notify(); return;
    }
    if (stage === 'danger' && key === 'coach.helps') { initAudio(); sfx.yuck(); } // Molly gives this drop
    const l = stageLine(stage, key);
    if (!l) return;
    if (key === 'train.missed') S.nudge = true;
    if (key === 'train.hit') S.nudge = false;
    if (key === 'groom.done') stageDone('groom'); // the wipe happened in the model
    if (key === 'coach.reward') { if (extra.t - extra.treatAt < 3000) return; extra.treatAt = extra.t; } // once per treat
    if (l.f) flySay(l.f); else if (l.l) littleSay(l.l);
  }

  function littleStart(id: SchoolCard | 'eat') {
    const stage = CARD_STAGE[id] ?? null;
    if (stage && !canStart(school.view, stage)) return; // FS-01: stages 4-7 are grey until the hatch is open
    endDrive(); endExtra();
    setStage(stage);
    if (stage && isExtraStage(stage)) { startExtra(stage); return; }
    if (id === 'drive') {
      S.choices = []; S.littleResult = ''; S.nudge = false; S.blocked = false; S.captions = [];
      startDrive(); showScene('play'); flySay('wires');
      return;
    }
    const card = LITTLE_CARDS.find(c => c.id === id)!;
    S.choices = []; S.littleResult = ''; S.nudge = false; S.blocked = false; S.littleOdor = card.odor ?? littleCs; S.captions = [];
    // U11: an 8 s window; the naive T-maze test is skipped for a 5-year-old; trials come from the card (jump and eat: one)
    runner.start(card.goal, { odor: card.odor, control: card.control, trials: card.trials, baseline: false, windowMs: LITTLE_WINDOW_MS });
    api.setCoach(defaultCoach(card.goal));
    S.exp = runner.state();
    for (const k of ['pam', 'ppl1'] as const) { btn[k].held = false; btn[k].until = 0; }
    showScene('play');
    if (id === 'teach') littleSay('teach'); // "show, then name": jump and eat are named AFTER they happen (U12)
  }
  function littleNarration(key: string, vars: Record<string, string | number>) {
    const st = S.school.stage;
    if (st && isExtraStage(st)) { extraNarration(st, key, vars); return; }
    if (key === 'test.choice' || key === 'test.nochoice') {
      if (runner.state().phase !== 'test') return;
      S.choices = [...S.choices, key === 'test.nochoice' ? 'none' : choiceOf(vars.chosen, littleCs)];
      notify(); return;
    }
    const id = lineForNarration(key);
    if (!id) return;
    if (id === 'nudge') S.nudge = true;
    if (id === 'hit') S.nudge = false;
    if (id === 'jump' && S.school.stage === 'jump') stageDone('jump'); // the Giant Fiber jump happened in the model
    littleSay(id);
  }
  /** a goal finished: the cards come back; the T-maze result is six pictures and one count that matches them */
  function littleDone() {
    const st = S.school.stage;
    if (st === 'danger') {
      // GAME_RULE: 4 of 6 avoid fills the medallion; the count said is the honest one, and it matches the pictures
      const n = avoidedCount(S.choices);
      S.littleResult = dangerResultLine(lang, n);
      if (dangerPassed(n)) stageDone('danger'); else savePet();
      showScene('result'); littleText(S.littleResult, 'memory');
    } else if (st === 'brake' && extra.brake) {
      const b = extra.brake, on = b.running ?? true, n = filledCount(S.choices);
      const filled = b.finishRun(n);
      runner.stop(); S.exp = runner.state();
      const row = brakeRowLine(lang, on, n);
      S.littleResult = row;
      if (b.done) {
        // the medallion fills for two finished runs, whatever the counts (FS-05); the brake goes back on
        if (filled) stageDone('brake'); else savePet();
        if (!S.apl) api.setMB({ apl: true });
        setSchool({ ask: null, brake: { on: true, rows: brakeRows(b), running: false } });
        showScene('result');
        // about the same → the neutral line; otherwise only the honest counts (no line says the brake did it, C3)
        if (b.same) littleText(`${row} ${FLY_LINES.brakeSame[lang]}`, 'memory', [row, FLY_LINES.brakeSame[lang]]); else littleText(row, 'memory');
      } else {
        setSchool({ ask: 'brake', brake: { on, rows: brakeRows(b), running: false } });
        littleText(row, 'memory'); notify();
      }
    } else if (S.exp?.goal === 'conditionOdor') {
      const n = filledCount(S.choices);
      S.littleResult = resultLine(lang, smellName(littleCs, lang), n);
      // 🎓 GAME_RULE: 4 of 6 fills the Blue medallion; fewer is no failure (↻ adds more pairs). The lesson is kept either way.
      if (S.school.stage === 'blue') { if (bluePassed(n)) stageDone('blue'); else savePet(); }
      showScene('result'); littleText(S.littleResult, 'memory');
    } else { if (st && isExtraStage(st)) { endExtra(); setStage(null); } showScene('again'); backLine('more'); }
  }
  function littleReset() {
    endDrive(); endExtra(); setStage(null);
    runner.start('free'); S.exp = runner.state(); S.captions = []; S.choices = []; S.littleResult = ''; S.blocked = false;
    showScene('pick'); backLine('pick');
  }

  // ---- dopamine buttons: hold = continuous, tap = 1 s pulse
  const btn = { pam: { down: 0, held: false, until: 0 }, ppl1: { down: 0, held: false, until: 0 } };
  const manual: Reinforce = { pam: 0, ppl1: 0 };
  const updManual = (now: number) => {
    for (const k of ['pam', 'ppl1'] as const) manual[k] = btn[k].held || now < btn[k].until ? 1 : 0;
  };

  // ---- probes: learned valence of each odour in play (for the T-maze choice and navigation)
  const byOdor: Partial<Record<OdorId, number>> = {};
  let probeT = 0;
  const probeIds = ODORS.map(o => o.id);
  // probe ids carry a generation: after ⟲ Forget, answers to probes sent before it are ignored
  let probeGen = 1;
  const sendProbes = (now: number) => {
    if (now - probeT < 400) return;
    probeT = now;
    for (const id of world.odorIdsInPlay()) port.postMessage({ t: 'probe', id: probeGen * 100 + probeIds.indexOf(id), odor: world.probeVector(id) });
  };
  const odorBuf = new Float32Array(mb.glomeruli.length);
  let lastMb: MBFrame | null = null;
  let motorHz: Record<MotorKey, number> = { mn9: 0, gf: 0, groom: 0, walkL: 0, walkR: 0, turnL: 0, turnR: 0, back: 0 };
  let rf: Reinforce = { pam: 0, ppl1: 0 };
  let worldCursor = world.lastEventId;
  let lastWActive: Float32Array | null = null;
  // loom detector cells (LC4 + LPLC2), for the ribbon's "optic lobe" step
  const loomMask = new Uint8Array(neurons.N);
  for (const i of sn.loomL.idx) loomMask[i] = 1;
  for (const i of sn.loomR.idx) loomMask[i] = 1;
  const loomCells = Math.max(1, sn.loomL.idx.length + sn.loomR.idx.length);

  // trained-fly snapshots: request → 'weights' reply (by id)
  const weightWaits = new Map<number, (w: Float32Array) => void>();
  let snapId = 0;
  const snapshot = () => new Promise<Float32Array | null>(res => {
    const id = ++snapId;
    const to = setTimeout(() => { weightWaits.delete(id); res(null); }, 4000);
    weightWaits.set(id, w => { clearTimeout(to); res(w); });
    port.postMessage({ t: 'snapshot', id });
  });

  hook({
    // the brain could not keep up (too many neurons switched on): undo all optogenetics and explain
    overload: () => { if (S.opto.length) { S.opto = []; sendOpto(); } caption(narr('viz.overload'), 'reflex', 'viz.overload', 3000); notify(); },
    weights: m => { const f = weightWaits.get(m.id); if (f) { weightWaits.delete(m.id); f(m.w); } },
    probe: p => { const id = Math.floor(p.id / 100) === probeGen ? probeIds[p.id % 100] : undefined; if (id) byOdor[id] = p.valence; else if (p.id === 99) (window as unknown as { __probe?: (p: unknown) => void }).__probe?.(p); },
    frame: f => {
      const now = performance.now();
      brain.spikes(f.spikes);
      raster.push(f.spikes);
      if (S.selected >= 0 && f.dtSim > 0) {
        let c = 0; for (let s = 0; s < f.spikes.length; s++) if (f.spikes[s] === S.selected) c++;
        S.selRate += ((c * 1000) / f.dtSim - S.selRate) * (1 - Math.exp(-f.dtSim / 400));
      }
      if (f.dtSim > 0) S.spikeRate += ((f.spikes.length * 1000) / f.dtSim - S.spikeRate) * 0.15;
      S.simTime = f.simTime; S.brainSpeed += (f.speed - S.brainSpeed) * 0.2;
      motorHz = f.motor;
      const dt = Math.min(200, Math.max(0, f.dtSim));
      // learning-centre events: a memory is written when dopamine meets active KCs and their synapses weaken
      const wa = f.mb.wActive;
      let wDrop = 0;
      if (wa && lastWActive && wa.length === lastWActive.length) for (let k = 0; k < wa.length; k++) wDrop += Math.max(0, lastWActive[k] - wa[k]);
      if (wa && lastWActive && f.mb.kcActive.length && (rf.pam > 0.3 || rf.ppl1 > 0.3)) {
        let drop = 0; for (let k = 0; k < wa.length; k++) drop += Math.max(0, lastWActive[k] - wa[k]);
        if (drop > 0.02) caption(narr(rf.ppl1 > rf.pam ? 'viz.memoryPunish' : 'viz.memory'), 'memory', 'viz.memory', 9000);
      }
      lastWActive = wa ?? null;
      lastMb = f.mb;
      if (dt > 0) {
        if (drive.on) driveFrame(dt);
        world.update(dt, motorHz, { valence: f.mb.valence, byOdor });
        fly.worldStepped(now);
        updManual(now);
        const coach = runner.tick(dt, world, f.mb, manual);
        rf = mergeReinforce(coach, manual);
        if (drive.on && drive.setup) {
          // the runner has cleared the arena: one resting fly, one sugar bead ahead and to one side
          drive.setup = false;
          world.clearObjects(); world.setLayout('arena'); world.setHunger(1); world.resetFly({ x: 0, y: 3, th: -Math.PI / 2 });
          const b = beadSpot(world.fly, drive.runs++); world.addDrop(b.x, b.y, 'sugar');
        }
      } else { updManual(now); rf = mergeReinforce({ pam: 0, ppl1: 0 }, manual); }
      const sense = world.sense();
      odorBuf.set(sense.odorMean);
      port.postMessage({ t: 'sense', s: world.spikingFull(sense), odor: odorBuf, reinforce: rf });
      // the smell the fly is in (strongest)
      let best: OdorId | null = null, bc = 0;
      for (const k in sense.conc) { const c = sense.conc[k as OdorId] ?? 0; if (c > bc) { bc = c; best = k as OdorId; } }
      const od = best ? odorById(best) : null;
      S.smell = od ? { emoji: od.emoji, name: od.name[lang], color: od.color } : null;
      brain.setMB(f.mb, wiring.valence, rf);
      S.kcActive = f.mb.kcActive.length; S.sparseness = f.mb.sparseness; S.valence = f.mb.valence;
      S.reinforce = rf;
      if (S.manual.pam !== manual.pam || S.manual.ppl1 !== manual.ppl1) S.manual = { ...manual };
      // narration: experiment + world events
      for (const n of runner.drainNarration()) {
        if (S.little) littleNarration(n.key, n.vars);
        else caption(narr(n.key, n.vars), kindOf(n.key), n.key, n.key.startsWith('coach') ? 6000 : 0);
      }
      const ev = world.eventsSince(worldCursor); worldCursor = ev.last;
      const goal = S.exp?.goal;
      let choseCs = false, choseOther = false;
      const cs = csNow();
      for (const e of ev.events) {
        if (e.name === 'choice') { if (e.data?.odor === cs) choseCs = true; else if (e.data?.odor) choseOther = true; }
        // stage sugar: the medallion fills only when the model fly EATS (MN9 fired, the proboscis is out), not on a touch
        if (e.name === 'ateSugar' && S.school.stage === 'sugar' && extra.sugar?.ateSugar()) stageDone('sugar');
        if (drive.on && drive.doneAt < 0 && !drive.setup && e.name === 'tasted' && e.data?.kind === 'sugar') { drive.doneAt = drive.t; stageDone('drive'); flySay('driveDone'); }
        achieved(ach.worldEvent(e.name, now));
        if (e.name === 'escape' && goal !== 'escape') caption(narr('viz.escape'), 'reflex', 'viz.escape', 4000);
        else if (e.name === 'state' && e.data?.state === 'feeding') caption(narr('viz.feeding'), 'reward', 'viz.feeding', 20000);
        else if (e.name === 'groomed' && goal !== 'groom') caption(narr('viz.grooming'), 'reflex', 'viz.grooming', 15000);
      }
      S.flyState = world.state;
      // 🎓 chain ribbon: lit only by what the model did in this frame (FC-03)
      const stage = S.little ? S.school.stage : null;
      if (stage && dt > 0) {
        const rb: RibbonFrame = { ...NO_FRAME, motor: motorHz, flying: world.fly.fly > 0, speed: world.fly.speed, omega: world.fly.omega };
        if (stage === 'jump') {
          rb.loomHz = Math.max(sense.spiking.loomL, sense.spiking.loomR);
          let c = 0; for (let k = 0; k < f.spikes.length; k++) c += loomMask[f.spikes[k]];
          rb.loomCellHz = (c * 1000) / (loomCells * dt);
        } else if (stage === 'drive') rb.wireHz = drive.on ? Math.max(pad.out.walkL, pad.out.steerL, pad.out.steerR, pad.backHz()) : 0;
        else if (stage === 'blue') {
          rb.smell = sense.conc[littleCs] ?? 0; rb.kc = f.mb.kcActive.length; rb.choseCs = choseCs;
          let da = 0; for (let k = 0; k < f.mb.da.length; k++) da = Math.max(da, f.mb.da[k]);
          rb.da = da;
        } else if (stage === 'sugar') { rb.smell = sense.conc.vinegar ?? 0; rb.sugarHz = sense.spiking.sugar; }
        else if (stage === 'danger') { rb.smell = sense.conc.orange ?? 0; rb.kc = f.mb.kcActive.length; rb.ppl1 = rf.ppl1; rb.choseOther = choseOther; }
        else if (stage === 'groom') { rb.joHz = Math.max(sense.spiking.joL, sense.spiking.joR); rb.groomBody = world.fly.groom; }
        else if (stage === 'brake') { rb.smell = Math.max(sense.conc.blue ?? 0, sense.conc.teal ?? 0); rb.kc = f.mb.kcActive.length; }
        if (ribbon.step(dt, stage, rb)) { setSchool({ lit: [...ribbon.lit], firing: ribbon.wire }); notify(); }
        // Kenyon-cell dots: the model's active fraction, redrawn at most every 400 ms and a few dots at a time (S16)
        if (stage === 'brake' && kcDots.step(dt, f.mb.sparseness)) { setSchool({ dots: kcDots.lit }); notify(); }
        if (isExtraStage(stage)) extraFrame(dt, stage === 'sugar' && (motorHz.mn9 ?? 0) > RIB.mn9Hz);
      }
      achieved(ach.frame({ now, motor: motorHz, manual, reinforce: rf, wDrop, valence: f.mb.valence, probes: Object.values(byOdor) as number[], opto: S.opto.length }));
      sendProbes(now);
    },
  });

  // ---- API for the UI
  const sendOpto = () => {
    const rules: OptoRule[] = S.opto.map(o => ({ id: String(o.id), types: [o.type], mode: o.mode }));
    port.postMessage({ t: 'opto', rules });
    ach.optoChanged(S.opto.length, performance.now());
    const on: number[] = [], off: number[] = [];
    for (const o of S.opto) for (const i of neurons.byType.get(o.type) ?? []) (o.mode === 'on' ? on : off).push(i);
    brain.setOpto(on, off);
  };
  let optoId = 0;
  let started = false; // false while the first goal is set at load (not a pick by the player)
  const api: LabApi & SchoolApi = {
    neurons, groups, regions, hasTeal: !!odorById('teal'),
    optoPolicy: (type, n) => optoPolicy(type, n, lang),
    setGoal(kind: GoalKind, odor?: OdorId, control?: OdorId, src: 'card' | 'parser' | 'helper' = 'card') {
      const tmv = goalTm(kind, src);
      if (started && tmv >= 0) link.tm('neuro_goal', tmv); // 📊 which goal and how it was chosen, never the text
      const params: { odor?: OdorId; control?: OdorId } = {};
      if (odor) params.odor = odor;
      if (control && odorById(control)) params.control = control;
      runner.start(kind, params);
      // conditioning: the child gives the dopamine (coach off); other goals: Molly helps
      api.setCoach(defaultCoach(kind));
      S.exp = runner.state();
      for (const k of ['pam', 'ppl1'] as const) { btn[k].held = false; btn[k].until = 0; }
      notify();
    },
    async tell(text: string) {
      const p = parseGoal(text);
      if (p) { S.tellMsg = ''; api.setGoal(p.kind, p.odor, undefined, 'parser'); return; }
      S.tellBusy = true; S.tellMsg = ''; notify();
      try {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 10_000);
        const r = await fetch('/api/fly-goal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: ctl.signal });
        clearTimeout(to);
        const j = r.ok ? ((await r.json()) as { kind: GoalKind | null; odor?: string}) : null;
        // model-written text is never shown to the child: we show our own card text for the goal it picked
        if (j?.kind && GOALS.some(g => g.kind === j.kind)) { api.setGoal(j.kind, isOdorId(j.odor) ? j.odor : undefined, undefined, 'helper'); const g = GOALS.find(x => x.kind === j.kind)!; S.tellMsg = `${g.emoji} ${g.name[lang]}: ${g.blurb[lang]}`; }
        else S.tellMsg = goalHint(lang);
      } catch { S.tellMsg = goalHint(lang); }
      S.tellBusy = false; notify();
      setTimeout(() => { S.tellMsg = ''; notify(); }, 9000);
    },
    dopamine(kind, down) {
      const b = btn[kind], now = performance.now();
      if (down) {
        if (b.held) return;
        b.held = true; b.down = now;
        if (kind === 'ppl1' && S.little) { initAudio(); sfx.yuck(); } // Fly School yuck drop (a tap, so the browser allows sound)
        caption(narr(kind === 'pam' ? 'viz.reward' : 'viz.punish'), kind === 'pam' ? 'reward' : 'punish', `viz.${kind}`, 5000);
      } else {
        if (!b.held) return;
        b.held = false;
        if (now - b.down < 280) b.until = b.down + 1000; // tap = 1 s pulse
      }
      updManual(now); S.manual = { ...manual }; notify();
    },
    setCalm(on) { setCalm(on); },
    setMuted(on) { setMuted(on); },
    sayAgain(text) { if (lang === 'en') voice(text); },
    setCoach(on) { runner.setCoach(on); S.coach = on; notify(); },
    setRunning(on) { S.running = on; port.postMessage({ t: 'control', running: on }); notify(); },
    setSpeed(x) { S.speed = x; port.postMessage({ t: 'control', speed: x }); notify(); },
    setEasy(on) {
      try { localStorage.setItem(VIEW_KEY, on ? 'easy' : 'full'); } catch { /* private mode */ }
      Object.assign(S, { easy: on, goalMenu: false, drawer: false, selected: -1 });
      if (on) { api.setRunning(true); api.setSpeed(1); } // a paused or slow lab: the easy view has no buttons for that
      document.body.classList.toggle('easy', on); notify();
    },
    setLang(l) {
      lang = l; S.lang = l; document.documentElement.lang = l;
      try { localStorage.setItem('neuro.lang', l); } catch { /* private mode */ }
      mbView.setLang(l); setModelTag(tr(l, 'model').toLowerCase()); fly.lang = l; raster.setGroups(rasterGroups(), 3); fly.setScaleLabel(tr(l, 'scaleBar'));
      stopVoice(); notify(); curveDirty = true;
    },
    resetMemory() { port.postMessage({ t: 'resetMemory' }); probeGen++; for (const k in byOdor) delete byOdor[k as OdorId]; caption(narr('viz.reset'), 'info'); },
    setTool(t) { S.tool = t; fly.tool = t; notify(); },
    setCam(c) { S.cam = c; fly.setMode(c); notify(); },
    highlight(id) { if (S.hl === id) return; S.hl = id; brain.setHighlight(hlIndex(id)); notify(); },
    select(i) { S.selected = i; S.selRate = 0; brain.select(i); notify(); },
    setMB(s) {
      if (s.apl !== undefined && s.apl !== S.apl) caption(narr(s.apl ? 'viz.aplOn' : 'viz.aplOff'), 'info');
      Object.assign(S, s);
      port.postMessage({ t: 'mb', settings: s });
      notify();
    },
    addOpto(type, mode) {
      S.opto = S.opto.filter(o => o.type !== type);
      S.opto.push({ id: ++optoId, type, mode, n: neurons.byType.get(type)?.length ?? 0 });
      sendOpto();
      caption(narr('viz.opto', { type, mode: lang === 'ru' ? (mode === 'on' ? 'включён светом' : 'выключен') : mode === 'on' ? 'switched on with light' : 'silenced' }), 'info');
      notify();
    },
    removeOpto(id) { S.opto = S.opto.filter(o => o.id !== id); sendOpto(); notify(); },
    async save(name) {
      const slot: SaveSlot = { id: String(Date.now()), name: name.slice(0, 24), when: Date.now(), hasWeights: false };
      const w = await snapshot();
      const data = { v: 1, settings: { apl: S.apl, learnRate: S.learnRate, forget: S.forget }, opto: S.opto, goal: S.exp?.goal ?? null, weights: w ? f32ToB64(w) : null };
      slot.hasWeights = !!w;
      try {
        localStorage.setItem(`neuro.save.${slot.id}`, JSON.stringify(data));
        const all = [slot, ...S.saves];
        for (const old of all.slice(8)) localStorage.removeItem(`neuro.save.${old.id}`); // keep at most 8 flies (~330 KB each)
        S.saves = all.slice(0, 8);
        localStorage.setItem('neuro.saves', JSON.stringify(S.saves));
        caption(tr(lang, 'savedAs', { name: slot.name }), 'info');
      } catch {
        // usually the storage quota (each trained fly is ~330 KB): undo the half-written slot
        try { localStorage.removeItem(`neuro.save.${slot.id}`); } catch { /* ignore */ }
        caption(tr(lang, 'saveFull'), 'info');
      }
      notify();
    },
    load(id) {
      try {
        const d = JSON.parse(localStorage.getItem(`neuro.save.${id}`) ?? 'null') as { settings?: { apl: boolean; learnRate: number; forget: number }; opto?: LabState['opto']; weights?: string | null } | null;
        if (!d) { caption(tr(lang, 'saveFail'), 'info'); return; }
        if (d.settings) api.setMB(d.settings);
        // optogenetics is NOT switched on silently: tell the child what the saved fly had
        if (d.opto?.length) caption(tr(lang, 'optoNotRestored', { types: d.opto.map(o => `${o.mode === 'on' ? '💡' : '⦸'} ${o.type}`).join(', ') }), 'info');
        if (d.weights) port.postMessage({ t: 'loadWeights', w: b64ToF32(d.weights) });
        for (const k in byOdor) delete byOdor[k as OdorId];
        caption(narr('viz.loaded'), 'memory');
      } catch { caption(tr(lang, 'saveFail'), 'info'); }
      notify();
    },
    del(id) {
      try { localStorage.removeItem(`neuro.save.${id}`); S.saves = S.saves.filter(s => s.id !== id); localStorage.setItem('neuro.saves', JSON.stringify(S.saves)); } catch { /* ignore */ }
      notify();
    },
    set(p) {
      Object.assign(S, p);
      // a grown-up chose the full lab from the fold (U9): bring the panels back
      if (p.grown) { schoolForced = false; endDrive(); endExtra(); setStage(null); }
      if (p.grown && !S.little) { document.body.classList.remove('little'); brain.setQuality(quality); }
      notify();
    },
    littleStart, littleReset, wireTap, hatch, puffTap, brakeFlip,
    openSchool() { schoolForced = true; S.grown = false; syncLittle(); },
  };
  fly.onPlace = (tool, x, y) => {
    if (S.little) {
      // the little path has no free tools: a floor tap is stage sugar's bead (the raw drop the arena placed is replaced by ours)
      world.drops = world.drops.filter(d => !(d.x === x && d.y === y));
      if (tool === 'sugar') floorTap(x, y);
      return;
    }
    const od = odorById(tool);
    if (od) caption(narr('viz.place.odor', { odor: od.id }), 'info', 'viz.place.odor', 8000);
    else if (['sugar', 'bitter', 'water', 'threat', 'puff'].includes(tool)) caption(narr(`viz.place.${tool}`), tool === 'threat' ? 'reflex' : 'info', `viz.place.${tool}`, 12000);
  };
  brain.onPick = i => api.select(i);
  onCalmChange(() => { S.calm = isCalm(); S.muted = isMuted(); brain.setCalm(S.calm); notify(); });
  document.body.classList.toggle('easy', S.easy);
  mountUI(S, api, statusFmt);
  link.start();
  syncLittle(); // `?path=little`, or the game tab's profile (U9)
  const legendInset = () => { const el = document.querySelector('.legend') as HTMLElement | null; brain.setInset(el && getComputedStyle(el).position === 'absolute' ? el.offsetWidth + 10 : 0); /* on a phone the legend is under the brain, not over it */ };
  legendInset(); addEventListener('resize', legendInset);
  const legendEl = document.querySelector('.legend');
  if (legendEl && 'ResizeObserver' in window) new ResizeObserver(legendInset).observe(legendEl);

  // first goal: find the sugar, with Molly coaching. Things happen at once: smell → KCs light up → sugar → dopamine.
  caption(narr('viz.welcome'), 'info');
  const g0 = qs.get('goal');
  if (!S.little) api.setGoal((['findFood', 'conditionOdor', 'avoidOdor', 'escape', 'groom', 'free'] as GoalKind[]).includes(g0 as GoalKind) ? (g0 as GoalKind) : 'findFood');
  started = true;
  port.postMessage({ t: 'control', running: true, speed: 1 });

  // ---- render loop
  const rows: MotorRow[] = MOTOR_ROWS(k => tr(lang, k));
  let rowsLang = lang;
  let curveGoal: GoalKind | null = null;
  let last = performance.now(), uiT = 0, curveDirty = true, curveN = -1, slowFor = 0, fpsT = 0, frames = 0;
  const curveCanvas = $('curve-canvas') as HTMLCanvasElement;
  const perf = { frameMs: 16, brainMs: 0, flyMs: 0, mbMs: 0, chartsMs: 0 };
  let raf = 0;
  // ?perf=1 HUD (VS-01): loaded on demand, null (and free) otherwise
  let perfHud: import('../perf').PerfHud | null = null;
  if (qs.has('perf')) void import('../perf').then(m => { perfHud = m.mountPerf([{ renderer: fly.renderer, scene: fly.scene }, { renderer: brain.renderer, scene: brain.scene }], 'neuro'); });
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    const rawDt = Math.max(0, Math.min(1000, t - last)), dt = Math.min(100, rawDt); last = t;
    const t0 = performance.now();
    perfHud?.begin();
    fly.render(t);
    const t1 = performance.now();
    if (!S.little) brain.render(dt);
    const t2 = performance.now();
    if (!S.little) mbView.draw({ frame: lastMb, odor: odorBuf, smell: S.smell, reinforce: rf }, rawDt);
    const t3 = performance.now();
    if (rowsLang !== lang) { rows.splice(0, rows.length, ...MOTOR_ROWS(k => tr(lang, k))); rowsLang = lang; }
    if (!S.little) { motorBars.draw(rows, motorHz, dt); raster.draw(dt); }
    // experiment state: refreshed ~7×/s (it allocates), not every frame
    if (t - uiT > 150 || !S.exp) {
      uiT = t; S.exp = runner.state();
      achieved(ach.experiment(S.exp, S.apl, t));
      const win = S.exp.dopamineWindow;
      S.now = win?.active && !win.coachHelping ? (win.kind === 'punish' ? 'ppl1' : 'pam') : null;
      // U11: after 1 missed window NOW! pulses harder; after 2 the runner gives the dopamine itself (coachHelping)
      if (S.little) { S.nudge = nudgeFor(S.exp.missed) === 'pulse'; if (S.exp.done && S.scene === 'play') littleDone(); }
      notify();
    }
    const e = S.exp;
    if (curveDirty || e.curve.length !== curveN || e.goal !== curveGoal) {
      curveDirty = false; curveN = e.curve.length; curveGoal = e.goal;
      const food = e.goal === 'findFood';
      drawLearningCurve(curveCanvas, e.curve.map(p => ({ trial: p.n, value: p.value, ok: p.ok })), {
        metric: e.curveKind === 'PI' ? 'pi' : 'time', chance: e.chance ?? undefined,
        yLabel: e.curveKind === 'PI' ? tr(lang, 'curvePI') : food ? tr(lang, 'curveTime') : lang === 'ru' ? 'секунд' : 'seconds',
        xLabel: tr(lang, 'curveTrial'), chanceLabel: tr(lang, 'curveChance'), empty: tr(lang, e.curveKind === 'PI' ? 'curveEmptyPI' : 'curveEmpty'),
        color: e.curveKind === 'PI' ? (e.target < 0 ? '#ff9f43' : '#3b82f6') : '#ffc23d',
      });
    }
    const t4 = performance.now();
    perf.flyMs = perf.flyMs * 0.95 + (t1 - t0) * 0.05; perf.brainMs = perf.brainMs * 0.95 + (t2 - t1) * 0.05;
    perf.mbMs = perf.mbMs * 0.95 + (t3 - t2) * 0.05; perf.chartsMs = perf.chartsMs * 0.95 + (t4 - t3) * 0.05;
    perf.frameMs = perf.frameMs * 0.92 + dt * 0.08;
    // adaptive quality: > 20 ms per frame for 2 s → drop bloom, shadows and pixel ratio
    if (!QUALITY && S.quality === 'high') {
      slowFor = perf.frameMs > 20 ? slowFor + dt : 0;
      if (slowFor > 2000) { S.quality = 'low'; brain.setQuality('low'); fly.setQuality('low'); }
    }
    perfHud?.frame(t);
    frames++;
    if (t - fpsT > 1000) { S.fps = (frames * 1000) / (t - fpsT); frames = 0; fpsT = t; }
    updManual(performance.now());
    if (S.manual.pam !== manual.pam || S.manual.ppl1 !== manual.ppl1) S.manual = { ...manual };
  };
  raf = requestAnimationFrame(loop);

  // ---- done loading
  window.clearInterval(factTimer); window.clearInterval(stillTimer);
  $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 700);
  document.body.dataset.ready = '1';
  (window as unknown as { __neuro: unknown }).__neuro = { ready: true, S, api, world, runner, brain, fly, mbView, perf, port, ach, link, school, pad, get lastMb() { return lastMb; } };

  addEventListener('pagehide', () => {
    cancelAnimationFrame(raf);
    stopVoice();
    link.stop();
    port.terminate();
    unmountUI();
    brain.dispose(); fly.dispose();
  });
}

/** Float32Array ⇄ base64 (localStorage holds strings). Chunked so big arrays do not overflow the call stack. */
function f32ToB64(a: Float32Array): string {
  const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000) as unknown as number[]);
  return btoa(s);
}
function b64ToF32(b64: string): Float32Array {
  const s = atob(b64), u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return new Float32Array(u8.buffer, 0, u8.length >> 2);
}

/** What switching a cell type ON does (sim.ts optoPolicy): spiking brain, learning centre only, or blocked (too many cells). */
const WHY_RU: Record<string, string> = {
  'opto.why.kc': 'Клетки Кеньона живут в центре обучения: если их включить, они добавятся к коду запаха.',
  'opto.why.orn': 'В нашей модели клетки запаха работают только в центре обучения: включить их — это «понарошку» запах для этого клубочка.',
  'opto.why.pn': 'В нашей модели проекционные нейроны запаха работают только в центре обучения. В модели всего мозга они запускают «разгон».',
  'opto.why.ppl1': 'PPL1 работает в центре обучения (дофамин наказания); в модели всего мозга он запустил бы «разгон».',
  'opto.why.big': 'Слишком много клеток ({n} > 300): мозг стал бы работать слишком медленно.',
};
function optoPolicy(type: string, n: number, lang: Lang): { mode: 'ok' | 'l2' | 'blocked'; why?: string } {
  const p = simOptoPolicy(type, n), r = optoPolicyReason(type, n);
  const why = r ? (lang === 'ru' && WHY_RU[r.key] ? fill(WHY_RU[r.key], { n }) : r.en) : undefined;
  return { mode: p === 'l1' ? 'ok' : p, why };
}

/** Remove saved-fly data that no slot points to (older versions kept it when the list was trimmed). */
function cleanOrphanSaves(slots: SaveSlot[]) {
  try {
    const keep = new Set(slots.map(s => `neuro.save.${s.id}`));
    const drop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith('neuro.save.') && k !== PET_SAVE_KEY && !isWaitingFly(k) && !keep.has(k)) drop.push(k); }
    for (const k of drop) localStorage.removeItem(k);
  } catch { /* private mode */ }
}

function listSaves(): SaveSlot[] {
  try { const v = JSON.parse(localStorage.getItem('neuro.saves') ?? '[]'); return Array.isArray(v) ? (v as SaveSlot[]) : []; } catch { return []; }
}
