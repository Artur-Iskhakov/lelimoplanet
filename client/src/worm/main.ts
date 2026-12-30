// 🪱 Worm Lab: page boot and the loop. Brain (brain.ts) → motor drive → body (body.ts) → 3D view (view.ts) + panels (ui.tsx).
// No server connection: finished experiments go to the game tab over the same BroadcastChannel as the Neuro Lab.
import { isCalm, isCalmLocked, isMuted, onCalmChange, setCalm, setMuted } from '../calm';
import { WORM_KEY } from '../../../shared/neuro';
import { achText, NeuroLink, starsText } from '../neuro/achievements';
import { speak } from '../ui/speak';
import { WormBody } from './body';
import { WormBrain, type WormData } from './brain';
import { GROUP_CELLS, GROUP_ASKS, TouchWatch, WormGame, guessOf, loadMedals, saveMedals, type End, type Mode } from './game';
import { bothLearn } from './duel';
import { sound } from './sound';
import { DUEL_ASK, DUEL_TELL, SMELL_WHY, T, WHY, type Lang, type Line, type LineId } from './text';
import { mount, paint, type WormApi, type WormState } from './ui';
import { WormView } from './view';

const qs = new URLSearchParams(location.search), TEST = qs.get('test') === '1';
const quality: 'high' | 'low' = qs.get('quality') === 'low' ? 'low' : 'high';
const $ = (id: string) => document.getElementById(id)!;
/** the same stored choice as the Neuro Lab */
function firstLang(): Lang {
  try { const q = qs.get('lang') ?? localStorage.getItem('neuro.lang'); if (q === 'ru' || q === 'en') return q; } catch { /* private mode */ }
  return 'en';
}
const lang = firstLang();
document.documentElement.lang = lang;
$('load-msg').textContent = T.loading[lang];

async function boot() {
  const r = await fetch('/worm/worm.json');
  if (!r.ok) throw new Error(`worm.json: ${r.status}`);
  start(await r.json() as WormData);
  $('loading').remove();
}
boot().catch(e => {
  console.error(e);
  $('load-msg').textContent = T.loadError[lang];
  const b = document.createElement('button'); b.className = 'wl-btn'; b.textContent = T.retry[lang]; b.onclick = () => location.reload();
  $('loading').append(b);
});

function start(data: WormData) {
  const brain = new WormBrain(data), game = new WormGame(brain, loadMedals()), watch = new TouchWatch(brain), body = new WormBody(Math.random, 0.15);
  const canvas = $('worm-canvas') as HTMLCanvasElement;
  const view = new WormView(canvas, data, brain, body, game.smell, quality);
  const cells = (c: readonly string[]) => brain.idx(c);
  const PARTS = { front: cells(['ALM', 'AVM']), rear: cells(['PLM']), backward: cells(['AVA', 'AVD']), forward: cells(['AVB', 'PVC']), mBack: cells(['DA', 'VA']), mFwd: cells(['DB', 'VB']) };
  const S: WormState = {
    lang, muted: isMuted(), calm: isCalm(), calmLocked: isCalmLocked(), game, line: T.touchStart, say: 'plain', busy: false,
    glow: { front: 0, rear: 0, backward: 0, forward: 0, mBack: 0, mFwd: 0, net: 0 }, zoom: 'near', cell: null, mapPart: 'mid', about: false, blocked: false, won: null, stars: '', lesson: null,
  };
  view.calm = S.calm;

  // ---- Molly's line: always written, spoken while read-aloud is on (after the first tap: browsers block it before)
  let tapped = false;
  addEventListener('pointerdown', () => { tapped = true; }, { once: true, capture: true });
  addEventListener('keydown', () => { tapped = true; }, { once: true, capture: true });
  function voice(l: Line) {
    if (isMuted() || typeof speechSynthesis === 'undefined') return;
    if (S.lang === 'en') { speak(l.en); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(l.ru); u.lang = 'ru-RU'; u.rate = 0.95;
    u.voice = speechSynthesis.getVoices().find(v => /^ru/i.test(v.lang)) ?? null;
    speechSynthesis.speak(u);
  }
  function say(l: Line | LineId, mood: WormState['say'] = 'plain') { S.line = typeof l === 'string' ? T[l] : l; S.say = mood; if (tapped) voice(S.line); paint(); }
  /** two short lines as one: both are written and spoken together */
  const both = (a: Line, b: Line): Line => ({ en: `${a.en} ${b.en}`, ru: `${a.ru} ${b.ru}`, claims: [...b.claims, ...a.claims] });

  // ---- timers that die with the activity they belong to
  let turn = 0;
  const later = (ms: number, f: () => void) => { const t = turn; setTimeout(() => { if (t === turn) f(); }, TEST ? Math.min(ms, 60) : ms); };

  // ---- stars
  const toast = (s: string) => { S.stars = s; paint(); setTimeout(() => { if (S.stars === s) { S.stars = ''; paint(); } }, 6000); };
  const link = new NeuroLink({ onChange: () => paint(), onStars: m => { if (m.kind.startsWith('worm')) toast(starsText(m, S.lang)); } });
  link.start();
  function won(m: Mode) {
    saveMedals(game.medals); sound.win();
    S.won = m; paint(); setTimeout(() => { if (S.won === m) { S.won = null; paint(); } }, 2600);
    award(m);
  }
  function award(m: Mode) {
    const kind = m === 'laser' ? 'wormlaser' : m === 'detective' ? 'wormcase' : m === 'smell' ? 'wormsmell' : null;
    if (kind) { toast(achText(kind, S.lang, link.linked)); link.achieve(kind); }
  }

  function touch(end: End, t?: number) {
    if (S.busy || !game.canTouch(end) || game.mode === 'map') return;
    if (!watch.start(end)) return;
    // answered at once: a sound, the hair on the skin, a new line (not spoken: the real answer is spoken 1.5 s later)
    S.busy = true; S.line = T.watch; S.say = 'plain'; sound.touch(); view.touch(end, t); paint();
  }
  function answered(r: { end: End; what: Parameters<WormGame['saw']>[1]; crawls: boolean }) {
    const medal = game.saw(r.end, r.what, r.crawls);
    if (game.mode === 'touch') {
      say(r.what === 'back' ? 'sawBack' : 'sawFaster', 'good');
      if (medal) { won('touch'); later(4500, () => say('touchDone', 'good')); }
    } else if (game.mode === 'laser') {
      const L = game.laser, hit = L.hits[L.hits.length - 1] === true;
      say(both(hit ? T.hit : T.miss, T[WHY[L.group!]]), hit ? 'good' : 'think');
      if (L.hits.length >= 3) { if (medal) won('laser'); else award('laser'); later(5500, () => say('laserDone', 'good')); }
    } else if (game.mode === 'detective' && game.canAccuse) say('casePick', 'think');
    paint();
  }

  const api: WormApi = {
    enter(m) {
      if (m === game.mode) return; // a second tap on the open activity must not wipe its progress
      turn++; watch.cancel(); S.busy = false; S.cell = null; S.won = null; S.stars = ''; view.picked = -1; view.partners = [];
      game.enter(m);
      view.stage = m === 'smell' ? 'crowd' : m === 'duel' ? 'empty' : 'worm';
      if (m === 'duel') loadLesson();
      view.wantStraight = m === 'map'; S.zoom = view.zoom = 'near';
      if (m === 'map') { game.met.clear(); api.part('head'); }
      say(m === 'touch' ? 'touchStart' : m === 'laser' ? 'laserSafe' : m === 'detective' ? 'caseStart' : m === 'smell' ? 'smellStart' : m === 'duel' ? DUEL_ASK.shadow : 'mapStart');
      if (m === 'laser') later(8000, () => { if (!game.laser.group) say('laserPick'); });
    },
    touch: e => touch(e),
    zap(g) {
      if (S.busy || !game.canZap(g)) return;
      S.busy = true; sound.zap(); view.zap(cells(GROUP_CELLS[g])); paint();
      later(900, () => { game.zap(g); S.busy = false; say(GROUP_ASKS[g] === 'head' ? 'askHead' : 'askTail', 'think'); });
    },
    guess(x) { if (game.guess(x)) say(game.laser.ask === 'head' ? 'nowHead' : 'nowTail'); },
    fresh() { turn++; watch.cancel(); S.busy = false; const n = game.laser.hits.length; game.fresh(); say(n === 1 ? 'laserStart' : 'laserPick'); },
    accuse(g) {
      const ok = game.accuse(g);
      if (ok === null) return;
      if (!ok) { say('caseNo', 'think'); return; }
      say(both(T.caseYes, T[WHY[g]]), 'good');
      if (game.mystery.solved >= 2) { if (game.caseClosed()) won('detective'); else award('detective'); later(5500, () => say('caseDone', 'good')); }
    },
    nextCase() { turn++; watch.cancel(); S.busy = false; game.newCase(); say('caseStart'); },
    part(p) { S.mapPart = p; view.mapNear = true; view.mapT = p === 'head' ? 0.12 : p === 'mid' ? 0.45 : 0.87; paint(); },
    zoom() { S.zoom = view.zoom = S.zoom === 'near' ? 'dish' : 'near'; paint(); },
    lang() { S.lang = S.lang === 'en' ? 'ru' : 'en'; document.documentElement.lang = S.lang; try { localStorage.setItem('neuro.lang', S.lang); } catch { /* private mode */ } say(S.line, S.say); },
    mute() { setMuted(!isMuted()); S.muted = isMuted(); if (!S.muted) voice(S.line); paint(); },
    calm() { setCalm(!isCalm()); },
    about(on) { S.about = on; paint(); if (!on) (document.querySelector('[data-testid="wl-about"]') as HTMLElement | null)?.focus(); },
    back() { try { window.close(); } catch { /* blocked */ } setTimeout(() => { if (!window.closed) { S.blocked = true; voice(T.blocked); paint(); setTimeout(() => { S.blocked = false; paint(); }, 5000); } }, 350); },
    // smell school
    choose() { if (game.smell.letChoose()) { sound.touch(); S.line = T.watch2; S.say = 'plain'; paint(); } },
    teach() { if (game.smell.teach()) { sound.touch(); say('smellEat'); } },
    most(m) { if (game.smell.say(m)) { sound.touch(); S.line = T.watch2; S.say = 'plain'; paint(); } },
    again() { turn++; game.smell.again(); say('smellOff', 'think'); },
    cut(p) { if (game.smell.cut(p)) { sound.zap(); say('smellCut'); } },
    // fly or worm?
    who(w) {
      const D = game.duel; if (!D.pick(w)) return;
      const hit = D.hits[D.i]; if (hit) sound.touch();
      say(D.round === 'lesson' && !S.lesson ? T.bothPlain : DUEL_TELL[D.round], hit ? 'good' : 'think');
      if (D.done) { if (game.dueled()) won('duel'); later(7000, () => say('duelDone', 'good')); }
    },
    duelNext() { if (game.duel.next()) { turn++; say(DUEL_ASK[game.duel.round]); } },
    duelAgain() { turn++; game.duel.start(); say(DUEL_ASK.shadow); },
    hear() { if (isMuted()) api.mute(); else voice(S.line); },
  };
  onCalmChange(() => { S.calm = view.calm = isCalm(); S.muted = isMuted(); paint(); });

  // "Delete my player" in the game tab removes the medals: forget them here too, or the next medal would write them back
  addEventListener('storage', e => { if ((e.key === WORM_KEY || e.key === null) && e.newValue === null) { game.medals.clear(); paint(); } });
  addEventListener('pagehide', () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); });

  /** the smell school reached a new step */
  function smelled(step: ReturnType<typeof game.smell.tick>) {
    const L = game.smell;
    if (step === 'teach' && L.off) { say('smellGive'); return; }
    if (step === 'teach') { say(both(T.smellSaw, T.smellTeach)); return; }
    if (step === 'guess') { say('smellAsk', 'think'); return; }
    if (step !== 'seen') return;
    say(both(L.hit ? T.hit : T.miss, L.off ? T[SMELL_WHY[L.off]] : T.smellLearned), L.hit ? 'good' : 'think');
    if (L.runs < 2) return;
    if (game.smelled()) { won('smell'); later(6500, () => say('smellDone', 'good')); } else if (L.runs % 2 === 0) award('smell');
  }
  /** "Fly or worm?": give both live models their lesson once. Without the fly data the round is still a drawing */
  let asked = false;
  function loadLesson() {
    if (asked) return; asked = true;
    fetch('/neuro/mb.json').then(r => { if (!r.ok) throw new Error(`mb.json: ${r.status}`); return r.json(); }).then(d => { S.lesson = bothLearn(d, data); paint(); }).catch(e => { asked = false; console.warn(e); });
  }

  /** a nerve cell was picked on the map */
  function pick(i: number) {
    if (i < 0) return;
    const n = data.neurons[i], w = new Map<number, number>();
    const add = (a: number, b: number, k: number) => { const o = a === i ? b : b === i ? a : -1; if (o >= 0 && o !== i) w.set(o, (w.get(o) ?? 0) + k); };
    for (let k = 0; k < data.chem.length; k += 3) add(data.chem[k], data.chem[k + 1], data.chem[k + 2]);
    for (let k = 0; k < data.gap.length; k += 3) add(data.gap[k], data.gap[k + 1], data.gap[k + 2]);
    const top = [...w].sort((a, b) => b[1] - a[1]);
    S.cell = { name: n.n, kind: /^CAN/.test(n.n) ? '' : n.k, partners: top.slice(0, 5).map(([o, k]) => ({ name: data.neurons[o].n, n: k })) };
    view.picked = i; view.partners = top.slice(0, 5).map(x => x[0]);
    const done = game.met.size < 5 && game.meet(n.n);
    if (done) won('map');
    if (game.met.size === 5 && S.line !== T.mapDone) say('mapDone', 'good');
    paint();
  }
  // a tap on the worm itself: the front half answers like the front button, the back half like the back button
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (view.stage !== 'worm' || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) return;
    if (game.mode === 'map') { pick(view.pickCell(e.clientX, e.clientY)); return; }
    const t = view.pickBody(e.clientX, e.clientY);
    if (t !== null) touch(t < 0.5 ? 'head' : 'tail', t);
  });

  mount(S, api, $('ui'));
  brain.step(1500);
  const measure = () => {
    const side = document.querySelector('.wl-side')?.getBoundingClientRect(), bot = document.querySelector('.wl-bottom')?.getBoundingClientRect(), top = document.querySelector('.wl-top')?.getBoundingClientRect();
    const wide = innerWidth > 760 || innerHeight <= 480;
    view.inset = { right: side && wide ? innerWidth - side.left : 0, bottom: bot ? innerHeight - bot.top : 0, top: (top?.bottom ?? 0) + (side && !wide ? side.height : 0) };
  };

  // ---- the loop
  let last = performance.now(), slow = 0;
  function advance(ms: number) {
    for (let left = ms; left > 0; left -= 25) {
      const d = Math.min(25, left); brain.step(d);
      const r = watch.tick(d);
      if (r) answered(r);
      if (S.busy && !watch.busy && r === null && watchWas) { S.busy = false; paint(); }
      watchWas = watch.busy;
      const n = brain.net;
      body.step(d / 1000, Math.abs(n) > 0.06 ? n : 0);
    }
  }
  let watchWas = false;
  function school(s: number) { for (let left = s; left > 0; left -= 0.05) { const r = game.smell.tick(Math.min(0.05, left)); if (r) smelled(r); } }
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (view.stage === 'worm' && game.mode !== 'map') advance(dt * 1000);
    if (game.mode === 'smell') school(dt);
    view.frame(dt);
    slow += dt;
    if (slow > 0.1) {
      slow = 0;
      const g = S.glow, mean = (l: number[]) => l.reduce((s, i) => s + Math.max(0, brain.v[i]), 0) / l.length;
      for (const k of Object.keys(PARTS) as (keyof typeof PARTS)[]) g[k] = Math.min(S.calm ? 0.6 : 1, g[k] + (mean(PARTS[k]) - g[k]) * (S.calm ? 0.35 : 0.7));
      g.net = brain.net; measure(); paint();
    }
    requestAnimationFrame(frame);
  }
  measure(); addEventListener('resize', measure);
  requestAnimationFrame(frame);
  if (TEST) (window as any).__worm = { S, api, brain, game, view, body, link, data, advance, school, pick, guessOf };
  document.body.dataset.ready = '1';
}
