// 🚀 Space Map: page boot and the loop. Real positions (ephem.ts) → 3D view (view.ts) + panels (ui.tsx) + rules (game.ts).
// No server connection: "the rocket met Mars" goes to the game tab over the same BroadcastChannel as the Neuro Lab.
import { SPACE_KEY } from '../../../shared/neuro';
import { isCalm, isCalmLocked, isMuted, onCalmChange, setCalm, setMuted } from '../calm';
import { achText, NeuroLink, starsText } from '../neuro/achievements';
import { speak } from '../ui/speak';
import { sound } from '../worm/sound';
import { DAY } from './ephem';
import { STEPS, SpaceGame, loadMedals, saveMedals, type Mode } from './game';
import { plan } from './flight';
import { HELLO, T, type Lang, type Line, type LineId } from './text';
import { mount, paint, paintLive, type SpaceApi, type SpaceState } from './ui';
import { SpaceView } from './view';
import { DATA, WORLDS, airTime, type WorldId } from './worlds';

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
/** tests fix the date with ?date=2026-12-30 */
const fixed = TEST ? Date.parse(qs.get('date') ?? '') : NaN;
const clock0 = performance.now(), wall = () => (Number.isNaN(fixed) ? Date.now() : fixed + performance.now() - clock0);

async function boot() {
  const r = await fetch('/space/stars.bin');
  if (!r.ok) throw new Error(`stars.bin: ${r.status}`);
  start(await r.arrayBuffer());
  $('loading').remove();
}
boot().catch(e => {
  console.error(e);
  $('load-msg').textContent = T.loadError[lang];
  const b = document.createElement('button'); b.className = 'sm-btn'; b.textContent = T.retry[lang]; b.onclick = () => location.reload();
  $('loading').append(b);
});

/** how long the flight to Mars takes on the screen, seconds */
const FLY_S = 9;

function start(stars: ArrayBuffer) {
  const game = new SpaceGame(wall(), loadMedals()), canvas = $('space-canvas') as HTMLCanvasElement;
  const view = new SpaceView(canvas, wall(), quality);
  view.addStars(stars);
  const S: SpaceState = {
    lang, muted: isMuted(), calm: isCalm(), calmLocked: isCalmLocked(), game, line: T.visitStart, say: 'plain', world: null, view,
    fast: false, live: true, jumpT: -1, part: 0, about: false, blocked: false, won: null, stars: '',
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
  function say(l: Line | LineId, mood: SpaceState['say'] = 'plain') { S.line = typeof l === 'string' ? T[l] : l; S.say = mood; if (tapped) voice(S.line); paint(); }
  const both = (a: Line, b: Line): Line => ({ en: `${a.en} ${b.en}`, ru: `${a.ru} ${b.ru}`, claims: [...b.claims, ...a.claims] });

  // ---- timers that die with the activity they belong to
  let turn = 0;
  const later = (ms: number, f: () => void) => { const t = turn; setTimeout(() => { if (t === turn) f(); }, TEST ? Math.min(ms, 60) : ms); };

  // ---- stars and medals
  const toast = (s: string) => { S.stars = s; paint(); setTimeout(() => { if (S.stars === s) { S.stars = ''; paint(); } }, 6000); };
  const link = new NeuroLink({ onChange: () => paint(), onStars: m => { if (m.kind === 'spacemars') toast(starsText(m, S.lang)); } });
  link.start();
  function won(m: Mode) { saveMedals(game.medals); sound.win(); S.won = m; paint(); setTimeout(() => { if (S.won === m) { S.won = null; paint(); } }, 2600); }

  // ---- views
  const overview = (fast = false) => view.go('sun', { dist: 1.0e9, el: 0.75, az: -1.2 }, fast);
  const fly = (w: WorldId) => { S.world = w; view.go(w, view.visitPose(w)); };
  /** Mars mode looks straight down from the north, so the orbits are flat circles */
  const topDown = () => view.go('sun', { dist: 9.6e8, el: 1.55, az: -Math.PI / 2 });
  function nowTime() { S.fast = false; S.live = true; view.spin = true; view.setTime(wall()); }
  function showDay() { // the map on the chosen launch day; the hint shows the path and where Mars will be
    view.spin = true; view.setTime(game.launchMs); view.part = S.part = 0;
    view.flight = game.mars.hint ? plan(game.launchMs) : null; view.ghost = game.mars.hint; paint();
  }

  let flying = false;
  const api: SpaceApi = {
    enter(m) {
      if (m === game.mode) return; // a second tap on the open activity must not wipe its progress
      turn++; flying = false; S.won = null; S.world = null; S.jumpT = -1; view.flight = null; view.ghost = false; view.part = S.part = 0;
      game.enter(m); nowTime(); view.trueSize = false;
      if (m === 'visit') { overview(); say('visitStart'); }
      if (m === 'size') { overview(); say('sizeAsk', 'think'); }
      if (m === 'jump') { overview(); say('jumpStart'); }
      if (m === 'mars') { S.live = false; showDay(); topDown(); say('marsStart'); }
    },
    world(w) {
      if (game.mode === 'jump') { api.pick(w); return; }
      if (game.mode !== 'visit') return;
      sound.touch(); fly(w);
      const medal = game.visit(w); say(HELLO[w]);
      if (medal) { won('visit'); later(6500, () => { if (S.world === w) say('visitDone', 'good'); }); }
    },
    overview() { S.world = null; overview(); paint(); },
    zoom(k) { view.zoom(k); paint(); },
    fast() { S.fast = !S.fast; S.live = false; view.spin = !S.fast; paint(); },
    now() { nowTime(); paint(); },
    guessFar(f) {
      if (!game.guessFar(f)) return;
      sound.touch(); say(f === 'street' ? 'sizeYes' : 'sizeNo', f === 'street' ? 'good' : 'think');
      later(4200, () => { view.trueSize = true; const p = view.pos.get('earth')!; view.go('earth', { dist: STEPS[0], az: Math.atan2(-p[1], -p[0]) + 1.35, el: 0.6 }); say('sizeReal'); });
    },
    closer() {
      if (!view.trueSize || view.moving) return;
      if (game.size.step >= STEPS.length - 1) return;
      const done = game.closer(), p = view.pos.get('earth')!; sound.touch();
      view.go('earth', done ? { dist: STEPS[game.size.step], az: Math.atan2(-p[1], -p[0]) + 0.75, el: 0.2 } : { dist: STEPS[game.size.step] });
      if (done) { if (game.sizeDone()) won('size'); say('sizeDone', 'good'); } else say((['sizeCloser', 'sizeMoon', 'sizeBall'] as const)[game.size.step - 1]);
    },
    sizeAgain() { turn++; game.enter('size'); view.trueSize = false; overview(); say('sizeAsk', 'think'); },
    pick(w) {
      if (!(w in DATA) || !game.pick(w as never)) return;
      if (game.jump.done.length === 0) game.jump.hits = [];
      sound.touch(); S.jumpT = -1; fly(w); say('jumpAsk', 'think');
    },
    guessJump(h) { if (!game.guessJump(h)) return; S.jumpT = 0; sound.touch(); say('jumpGo'); },
    jumpAgain() { turn++; game.enter('jump'); S.jumpT = -1; S.world = null; overview(); say('jumpStart'); },
    day(d) { if (flying) return; const had = game.mars.flight; game.setDay(d); if (had) say(game.mars.hint ? 'marsHint' : 'marsStart'); showDay(); },
    launch() {
      if (flying) return;
      if (game.mars.landed) game.setDay(game.mars.day);
      const f = game.launch(); if (!f) return;
      flying = true; view.spin = false; sound.zap(); view.flight = f; view.part = S.part = 0; say('marsFly');
    },
    marsRetry() { game.setDay(game.mars.day); showDay(); say(game.mars.hint ? 'marsHint' : 'marsStart'); },
    lang() { S.lang = S.lang === 'en' ? 'ru' : 'en'; document.documentElement.lang = S.lang; try { localStorage.setItem('neuro.lang', S.lang); } catch { /* private mode */ } say(S.line, S.say); },
    mute() { setMuted(!isMuted()); S.muted = isMuted(); if (!S.muted) voice(S.line); paint(); },
    calm() { setCalm(!isCalm()); },
    about(on) { S.about = on; paint(); if (!on) (document.querySelector('[data-testid="sm-about"]') as HTMLElement | null)?.focus(); },
    back() { try { window.close(); } catch { /* blocked */ } setTimeout(() => { if (!window.closed) { S.blocked = true; voice(T.blocked); paint(); setTimeout(() => { S.blocked = false; paint(); }, 5000); } }, 350); },
    hear() { if (isMuted()) api.mute(); else voice(S.line); },
  };
  onCalmChange(() => { S.calm = view.calm = isCalm(); S.muted = isMuted(); paint(); });
  // "Delete my player" in the game tab removes the medals: forget them here too, or the next medal would write them back
  addEventListener('storage', e => { if ((e.key === SPACE_KEY || e.key === null) && e.newValue === null) { game.medals.clear(); paint(); } });
  addEventListener('pagehide', () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); });

  function landed() {
    const r = game.land(); if (!r) return;
    const w = game.jump.world!, why = w === 'venus' ? T.jumpVenus : w === 'mercury' ? T.jumpMercury : T.jumpWeak;
    say(both(r.hit ? T.jumpYes : T.jumpNo, why), r.hit ? 'good' : 'think');
    if (r.medal) won('jump');
    if (r.all) later(5500, () => say('jumpDone', 'good'));
  }
  function arrived() {
    flying = false;
    const f = game.mars.flight!, r = game.arrive(); if (!r) return;
    if (r.hit) {
      say('marsHit', 'good');
      if (r.medal) won('mars');
      toast(achText('spacemars', S.lang, link.linked)); link.achieve('spacemars');
    } else say(f.ahead > 0 ? 'marsMissAhead' : 'marsMissBehind', 'think');
  }

  // ---- fingers and mouse: one drags the view, two (or the wheel) zoom, a tap picks a world
  const fingers = new Map<number, { x: number; y: number }>(); let gap = 0, moved = 0;
  const free = () => game.mode === 'visit' || (game.mode === 'size' && game.size.step === STEPS.length - 1);
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 1) moved = 0; gap = 0; });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; moved += Math.hypot(dx, dy);
    if (!free() || moved < 8) return;
    if (fingers.size === 1) view.turn(dx, dy);
    else if (fingers.size === 2) { const [a, b] = [...fingers.values()], g = Math.hypot(a.x - b.x, a.y - b.y); if (gap > 0 && g > 0) view.zoom(gap / g); gap = g; }
  });
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return; gap = 0;
    if (e.type === 'pointerup' && fingers.size === 0 && moved < 8 && game.mode === 'visit') { const w = view.pick(e.clientX, e.clientY); if (w) api.world(w); }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (free()) view.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004)); }, { passive: false });

  mount(S, api, $('ui'));
  const measure = () => {
    const box = (q: string) => document.querySelector(q)?.getBoundingClientRect(), side = box('.sm-side'), bot = box('.sm-bottom'), top = box('.sm-top'), wide = innerWidth > 760 || innerHeight <= 480;
    view.inset = { left: 0, right: side?.width && wide ? innerWidth - side.left : 0, bottom: bot ? innerHeight - bot.top : 0, top: Math.max(top?.bottom ?? 0, side?.width && !wide ? side.bottom : 0, !wide ? box('.sm-plate')?.bottom ?? 0 : 0) };
  };

  // ---- the loop
  function advance(dt: number) {
    if (S.live) { const t = wall(); if (t - view.ms > 250 || t < view.ms) view.setTime(t); }
    else if (S.fast) view.setTime(view.ms + dt * DAY * (view.dist < 5e7 ? 1 : 10));
    if (S.jumpT >= 0 && !game.jump.landed) { S.jumpT += dt; const w = game.jump.world!; if (S.jumpT >= airTime(DATA[w].g)) { S.jumpT = airTime(DATA[w].g); landed(); } }
    if (flying) {
      const f = game.mars.flight!; view.part = S.part = Math.min(1, view.part + dt / FLY_S);
      view.setTime(f.launch + (f.arrive - f.launch) * view.part);
      if (view.part >= 1) arrived();
    }
  }
  let last = performance.now(), slow = 0;
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; slow += dt;
    advance(dt); view.frame(dt); paintLive();
    if (slow > 0.12) { slow = 0; measure(); paint(); }
    requestAnimationFrame(frame);
  }
  paint(); measure(); overview(true);
  requestAnimationFrame(frame);
  if (TEST) (window as any).__space = { S, api, game, view, link, advance, WORLDS };
  document.body.dataset.ready = '1';
}
