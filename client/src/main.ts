import * as THREE from 'three';
import { Engine, PRESETS, type Preset } from './engine';
import { Env } from './env';
import { shopView } from './plaza';
import { WorldView } from './worldView';
import { LivingLand } from './livingLand';
import { addDeposits } from './deposits';
import { models } from './modelLib';
import { DEPOSITS, depositAt } from '../../shared/resources';
import { FLY_FUEL, NOVA, onNova } from '../../shared/planets';
import { Avatar, BotView, CoinField, makeBag, makeChest, makeCoinMesh, makeCrystal, makeDiamondCoin } from './models';
import { LocalPlayer } from './player';
import { Hits } from './hits';
import { HOLD_SECS, Squash } from '../../shared/juice';
import { Net } from './net';
import { Fx } from './fx';
import { CALM_LOCK_HINT, isCalmLocked, isCalm, isMuted, onCalmChange, setCalm, setMuted } from './calm';
import { initAudio, music, sfx } from './audio';
import { baseCentre, bigMapOpen, drawBigMap, toggleBigMap, type MapSpot } from './bigMap';
import { GAME_VERSION, INPUT_HZ, PLAYER, RANGE, SHOP_POS, INTRO_CAM, CAM_DEFAULT, introCamYaw, labDist, WORLD_HALF, SAFE_RADIUS, SUIT_COLORS, VISOR_COLORS, VOLCANO, ICE, LAVA_Y } from '../../shared/config';
import { SPECIES } from '../../shared/species';
import { PORTRAIT_HEROES, REAL_NAME_HINT, newEPrompt, stepEPrompt } from '../../shared/picture';
import type { GameEvent } from '../../shared/emotes';
import { heightAt, biomeAt, BIOME_NAMES } from '../../shared/terrain';
import { ARTIFACTS, ARTIFACT_BY_ID, GEAR_TUNE_BOOST, MAX_LEVEL, levelCost, sellBackValue, TRADE_TAX, type ArtifactId } from '../../shared/artifacts';
import { Anim, BotKind, F, ItemKind, LifeState, Weather, type BotSnap, type ItemSnap, type NpcSnap, type PlayerSnap, type YouState } from '../../shared/protocol';
import { CREWS, FRIEND_HELP, isHostile, traderPrice } from '../../shared/crews';
import { camps, setPassable } from '../../shared/world';
import { BaseView } from './building';
import { disposeTree } from './dispose';
import { answerCall, closeLab, closeLibrary, mountUI, uiPanelOpen } from './ui/app';
import { mountWhyWorld, whyWorldSpecies } from './ui/whyWorld';
import { closeToy, openToyGame } from './ui/toy';
import { closeLabPage } from './ui/labFrame';
import { closeProgress, openProgress } from './ui/progress';
import { GEAR_TUNABLE, TUNABLE } from '../../shared/learning/tune';
import { gearBlocker, GEAR_TOPIC, MK, TOPIC_NODE } from '../../shared/upgrades';
import { TOPIC_BY_ID } from '../../shared/learning/topics';
import { LEVELS } from '../../shared/learning/types';
import { TOY_GAMES, TOY_HOME_PORTAL, TOY_PORTAL, TOY_STATIONS, onToy, ringStep } from '../../shared/toymoon';
import { clanOfName, relOf, ui } from './ui/store';
import { offersThatFit } from './ui/clans';
import { closeDelete, closeGrownUps } from './ui/grownups';
import { INTRO, NEWS_VERSION, TUTORIAL, closeNews, nextTutorial } from './ui/guide';
import { MODULE_BY_ID, MODULES, REINFORCE_ORE, repairCost, type Placed } from '../../shared/buildings';
import { canBuild, nodeForModule, TECH_BY_ID } from '../../shared/learning/tech';
import { labOfTech } from '../../shared/learning/labs';
import { nextToLearn } from '../../shared/learning/anywhere';
import { levelRules, rocketLevel } from '../../shared/levels';
import { TECH } from '../../shared/learning/tech';
import { isNight } from '../../shared/config';
import { ARRIVED, BAG_FRESH, COLONY_EVENTS, buildSpot, missionTip, pickObjective, type Pt } from '../../shared/objective';
import { TAP_TEXT, TerrariumView } from './terrarium';
import { buildingCard } from '../../shared/buildingInfo';
import { ObjectiveView } from './objective';
import { edgeDist, labHere } from './labHere';
import { forgetLabFly, startNeuroBridge } from './neuroBridge';
import { cameraDistance } from './camera';
import { claimLabs } from './neuro/flySchool';
import { POD_POS } from '../../shared/plaza';
import { IntroSpace, SPACE_PANELS } from './introSpace';
import { FlyPets, PET_BAND_KEY, PET_KEY, PET_TRICK_KEY, petText } from './flyPet';
import { petBandNext, petToggle, petTrick, setPetNear } from './ui/flypet';
import { FLY_DANCE_NEAR_M, packPet } from '../../shared/flypet';
import { quietRandom } from './quietRandom';
import { SAY, SAY_BY_ID, SAY_KEYS, sayForKey, type SayId } from '../../shared/chat';
import { FLIP_STONES, GLOWSIDE, GLOW_NAME, GlowView, glowMapColor, stoneAt } from './glowside';
import { OnceSender } from './lifeBrain';
import { KIND_KEY, LIGHT_KEY, PEEK_KEY, answerGlowCall, savedLighter, turnLight, setLighter } from './ui/glowside';
import { FINDS_KEY, PLACE_TEXT, closeFinds, openFinds, toggleFinds } from './ui/glowFinds';
import { GLOW_PLACES, PLACES, PLACE_NEAR, foundAt, nearAnyPlace, outOfPlaces, placeAt } from '../../shared/glowFinds';
import { PearlSender } from './placeBrain';
// first hour (docs/specs/first-hour.md, lane B): hit arrow, bag marker, Peaceful mode, calmer HUD
import { isNewScout } from '../../shared/missions';
import { phaseAfter } from '../../shared/config';
import { HitArrows } from './hitArrow';
import { paintHearts } from './hearts';
import { askKey, askWaitsFor } from './ask';
import { battleKey, initPeace, peaceYou } from './peace';
import { initStageParty, stageParty } from './stageParty';
import { BIG_GOAL, SHIP_PROMPT, shipCardTick, shipNear, toggleShipCard } from './shipCard';
import { bossBarShown, fadeChat, inInstitute as atInstitute, startHudLayout } from './hudLayout';
import { NEW_LANDS, landsMismatch, mismatchStep, shoreInvite, shoreMapColor } from './shore';
import { SHORE_KEY, closeShore, openShore, toggleShore } from './ui/shore';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Test hooks (window.__leo, __pause) only exist when the page is opened with ?test=1 */
const TEST_MODE = new URLSearchParams(location.search).has('test');
/** the "Click to look around" hint waits this long: closing a panel locks the mouse again a moment later */
const LOOK_HINT_MS = 1500;
/** ?perf=1 HUD (VS-01): loaded on demand, null (and free) otherwise */
let perfHud: import('./perf').PerfHud | null = null;
let interior: import('./instituteInterior').InstituteInterior | null = null;
let interiorLoading = false;
const perfTargets: import('./perf').PerfTarget[] = [];
if (new URLSearchParams(location.search).has('perf')) void import('./perf').then(m => { perfTargets.push({ renderer: engine.renderer, scene: engine.scene }); perfHud = m.mountPerf(perfTargets, 'game'); });
const store = {
  get(k: string) { try { return localStorage.getItem('leo.' + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem('leo.' + k, v); } catch { /* private mode */ } },
};
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

// ---------------- engine & world (also the title-screen backdrop) ----------------
const engine = new Engine($('game'));
engine.preset = (store.get('preset') as Preset) || 'medium'; // known before the world and the models are made (applied fully below)
// 🎨 Medium/High graphics: professional CC0 models (load in the background; Low keeps the light hand-made ones)
models.load(engine.preset !== 'low' && !new URLSearchParams(location.search).has('nomodels'));
const env = new Env(engine);
const world = new WorldView(engine, env);
/** 🌗 the other side of the planet (null while the switch is off) */
const glowView = GLOWSIDE ? new GlowView(engine) : null;
env.glow = glowView;
/** 🌗 the server moved me to a side: the look, the rules of the page and the buttons follow */
let flippedAt = -1e9;
function setGlow(on: boolean, instant = false) {
  if (!glowView || (ui.state.glow === on && !instant)) return;
  flippedAt = performance.now();
  if (on && base.active) setBuild(false);
  ui.set({ glow: on, atStone: false, glowPlace: null, glowKind: 'plain', glowKindCard: false, glowLight: on ? savedLighter() : ui.state.glowLight });
  ringArmed = false; // the Toy Moon ring must not take somebody who has just come home inside it
  me.dry = on; document.body.classList.toggle('glow', on);
  if (world.shore) world.shore.quiet = on;
  coins.mesh.visible = !on;
  for (const it of items.values()) if (it.obj) it.obj.visible = !on;
  glowView.flip(on, me.x, me.z, instant); if (on) glowView.life.brain.reset();
  if (!instant) sfx.flip(on);
}
/** E and the big button: to the other side. Not in the first second after a flip (a double press would turn the picture back halfway); the server never refuses "home". */
function flipOver() { if (performance.now() - flippedAt > 1000) net?.send({ t: 'flip', to: ui.state.glow ? 0 : 1 }); }
ui.flip = flipOver;
ui.peek = down => { const now = performance.now() / 1000; if (down) glowView?.lens.press(now); else glowView?.lens.release(now); };
/** 👁 the peek lens works everywhere on the home planet, on both sides, while my hero walks or swims */
const peekHere = () => inGame && me.life === LifeState.Alive && ui.state.tutorial < 0 && ui.state.intro < 0 && !base.active && !me.driving && !riding && !onNova(me.x) && !onToy(me.x, me.z) && !panelOpen();
/** 🌗 flowers opened, creatures met, the group led to a flower: said until the server has it */
const lifeSender = new OnceSender();
function lifeStep(dt: number) {
  const g = you?.glow; if (!glowView || !g) return;
  const b = glowView.life.brain, still = Math.hypot(me.vx, me.vz) < 0.5 && me.onGround, now = performance.now();
  b.step(dt, { x: me.x, z: me.z, still, run: !still && (keys.has('ShiftLeft') || keys.has('ShiftRight')) }, ui.state.glowKind, g.flowers);
  glowView.life.face(me.x, me.z);
  for (const e of b.events) {
    if (e.k === 'led') { if (g.call?.s === 'on' && !g.call.led.includes(e.i) && lifeSender.offer(`led${e.i}`, now)) net?.send({ t: 'glowCall', act: 'led', i: e.i }); }
    else if (!(e.k === 'flower' ? g.flowers : g.seen).includes(e.i) && lifeSender.offer(e.k + e.i, now)) { net?.send({ t: 'glowFind', k: e.k, i: e.i }); if (e.k === 'flower') sfx.glowBloom(); else sfx.glowPeep(); }
  }
}
const pearlSender = new PearlSender(), glowHero = { x: 0, z: 0, ground: true, speed: 0 };
const GO_HOME = 'Go home first (E): that is on the other side.';
addDeposits(engine.scene);
const fx = new Fx(engine.scene);
const coins = new CoinField(engine.scene);
const base = new BaseView(engine.scene, fx, env);
const worms = new TerrariumView(engine.scene); // 🪱 the worms inside the Worm Terrariums
// 🌱 the ground sleeps until buildings wake it (docs/specs/living-land.md)
const land = new LivingLand(engine.scene, world, env, () => base.allMods(), o => base.teamOf(o), o => base.teamOf(o) === base.teamOf(myName));
land.onFirst = k => toast(k === 'air' ? '🫧 Your Oxygen Generator filters the dust. The sky is clearing!' : k === 'water' ? '💧 Your pump works. A pond is filling!' : '🌱 Wild plants wake up around your Greenhouse!', 'good');
// 🪰 every pet fly of the scene (mine and the other players'): 2 draw calls in all (flyPet.ts). quietRandom: its objects must not shift the page's random stream
const flyPets = quietRandom(() => new FlyPets(engine.scene));
const petOwner = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
let botNear = false;
/** 🪰 Careful: one monster's place into the pets' world list (a module function: nothing is allocated per frame) */
function petMonster(b: { snap: BotSnap; view: BotView }) {
  const W = flyPets.world;
  if (!b.snap[8] || b.snap[1] === BotKind.Zip || W.mn >= W.mx.length) return;
  const p = b.view.root.position; W.mx[W.mn] = p.x; W.mz[W.mn] = p.z; W.mn++;
}
if (!PRESETS[engine.preset].shadows) base.enableBlobs();
// 🚪 gates let my team and our allies through
setPassable(id => { const e = base.mods.get(id); if (e?.p.type !== 'gate') return false; const mine = clanOfName(myName), theirs = clanOfName(e.p.owner); return base.teamOf(e.p.owner) === base.teamOf(myName) || (!!mine && !!theirs && relOf(mine.id, theirs.id) === 'ally'); });
models.onReady(() => { const t0 = performance.now(); base.batch.rebuildAll(); const t1 = performance.now(); world.useModels(); console.log(`models applied: buildings ${Math.round(t1 - t0)} ms, trees ${Math.round(performance.now() - t1)} ms`); });
base.clanTag = id => { const c = ui.state.clans.find(x => x.id === id); return c ? { tag: c.tag, color: c.color } : undefined; };
let myName = '';
/** title screen: where the hero stands (the Institute is behind it) and how long it still waves after a pick */
const TITLE_HERO = { x: 4, z: 9.2 };
let titleWave = 1.6;
/** ☠️ where a monster siege is going on (for the minimap) */
let siegeAt: { x: number; z: number } | null = null;
/** 🔭 where the next siege wave comes from; ⏩ bonus for calling it now (0 = can't) */
let siegeNext: { x: number; z: number } | null = null, siegeEarly = 0;
/** 📍 team pings (Warcraft-style) */
let pings: { x: number; z: number; until: number; color: number; danger: boolean }[] = [];
/** Where the crosshair points on the ground (walks the camera ray over the terrain). */
function aimPoint(): { x: number; z: number } {
  const cam = engine.camera, d = new THREE.Vector3(); cam.getWorldDirection(d);
  const p = cam.position.clone();
  for (let s = 0; s < 220; s += 1) { p.addScaledVector(d, 1); if (p.y < heightAt(p.x, p.z)) return { x: p.x, z: p.z }; }
  return { x: me.x + Math.sin(me.camYaw) * 30, z: me.z + Math.cos(me.camYaw) * 30 };
}
/** N / NE / E … for a direction on the map (−z is north) */
const compass = (dx: number, dz: number) => ['NORTH', 'NORTH-EAST', 'EAST', 'SOUTH-EAST', 'SOUTH', 'SOUTH-WEST', 'WEST', 'NORTH-WEST'][Math.round(((Math.atan2(dx, -dz) / (Math.PI * 2)) * 8 + 8)) % 8];
/** ★ the end-of-siege card */
function siegeResult(stars: number, won: boolean, tag: string) {
  const el = document.createElement('div'); el.className = `siegeres glass ${won ? 'won' : 'lost'}`;
  el.innerHTML = `<div class="st">${[0, 1, 2].map(i => `<i class="${i < stars ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.35}s">★</i>`).join('')}</div>`
    + `<div class="t">${won ? `[${tag}] SURVIVED!` : `[${tag}] base wrecked`}</div>`
    + `<div class="s">${won ? (stars >= 3 ? 'Perfect defence! Nothing broken, every monster zapped.' : stars === 2 ? 'Next time zap EVERY monster for ★★★' : 'Next time: keep every building whole and zap every monster') : 'Build Laser Turrets and walls, repair with E — they will be back!'}</div>`;
  $('hud').append(el);
  [0, 1, 2].forEach(i => { if (i < stars) setTimeout(() => sfx.coin(), 250 + i * 350); });
  setTimeout(() => el.classList.add('out'), 6500); setTimeout(() => el.remove(), 7200);
}
/** 🎯 GTA-style objective marker (O hides it) */
const objective = new ObjectiveView(engine.scene, $('hud'), engine.camera);
objective.off = store.get('objOff') === '1';
const projV = new THREE.Vector3();
/** 🔴 where the hit came from, and a warning for a monster behind me (hitArrow.ts) */
const hitArrows = new HitArrows($('hud'), (x, y, z) => projV.set(x, y, z).project(engine.camera));
/** My rocket team: my clan, or 'free' (players without a clan build together). */
const teamOfName = (n: string) => { const c = clanOfName(n); return c ? `c${c.id}` : 'free'; };
const myTeam = () => teamOfName(ui.state.myName);
mountUI($('ui-root'));
mountWhyWorld();
ui.send = m => net?.send(m);
// 🪰 the Neuro Lab tab (no server connection of its own) earns Molly Stars through this tab
const neuroBridge = startNeuroBridge(m => ui.send(m), () => inGame && !!net, () => ui.state.toyMenu, () => you?.pet);
ui.onClose = () => lock();
initPeace(m => net?.send(m), t => toast(t));
askWaitsFor(() => !!ui.state.call || siegeEarly > 0 || (!!currentOffer && !$('offer').classList.contains('hidden')));
initStageParty($('hud'), () => panelOpen() || ui.state.intro >= 0);
startHudLayout();
{ const paint = () => document.body.classList.toggle('calm', isCalm()); onCalmChange(paint); paint(); } // CSS of the new HUD parts: no movement in Calm lights
let riding = 0;
let lastBiome = -1;
const initialPreset = (store.get('preset') as Preset) || 'medium';
engine.setPreset(initialPreset);
($('f-preset') as HTMLSelectElement).value = initialPreset;

// ---------------- state ----------------
let net: Net | null = null;
let myId = 0;
let inGame = false;
let you: YouState | null = null;
let lifeEndsAt = 0;
let pendingGain = 0;
let sens = parseFloat(store.get('sens') || '1') || 1;
let myFlags = 0;
let cdEnds = { freeze: 0, cloak: 0, teleport: 0 };
let cloakEnds = 0;
let meteorAnim = false;
let meteorTarget: { x: number; z: number; until: number } | null = null;
let offerEndsAt = 0;
const me = new LocalPlayer();
const myAvatar = new Avatar(0x38e0ff);
myAvatar.root.visible = false;
engine.scene.add(myAvatar.root);

interface Sample { t: number; x: number; y: number; z: number; yaw: number; }
class Interp {
  buf: Sample[] = [];
  push(s: Sample) { this.buf.push(s); if (this.buf.length > 20) this.buf.shift(); }
  last() { return this.buf[this.buf.length - 1]; }
  sample(rt: number): Sample | null {
    const b = this.buf; if (!b.length) return null;
    if (rt <= b[0].t) return b[0];
    for (let i = b.length - 1; i >= 0; i--) {
      if (b[i].t <= rt) {
        const a = b[i], c = b[i + 1]; if (!c) return a;
        const k = (rt - a.t) / (c.t - a.t);
        let dy = c.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        return { t: rt, x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, yaw: a.yaw + dy * k };
      }
    }
    return b[0];
  }
}
/** 😀 VS-11: the hero reacts to a game event (face + shape icon above the head). Only your own hero reacts to your events. */
function gameEvent(ev: GameEvent) { myAvatar.emoteEvent(ev); }
const remotes = new Map<number, { av: Avatar; ip: Interp; snap: PlayerSnap; zapT: number; emoteT: number; lastPos: THREE.Vector3 }>();
const bots = new Map<number, { view: BotView; ip: Interp; snap: BotSnap; last: THREE.Vector3; prevState?: number; hitAt?: number }>();
const items = new Map<number, { obj: THREE.Object3D | null; kind: ItemKind; x: number; y: number; z: number; ph: number; value: number }>();
let boardRows: import('../../shared/protocol').BoardRow[] = [];
const npcs = new Map<number, { av: Avatar; ip: Interp; snap: NpcSnap; zapT: number; lastPos: THREE.Vector3; juice: Squash; hitAt?: number }>();
/** 💥 game feel: squash and recoil on a hit, stretch on a jump, a short hold of my own hero's pose after a good zap */
const hits = new Hits(bots, npcs, me), mySquash = new Squash();
let myHold = 0;
let crewOpen = 0; // npc id whose panel is open

// ---------------- login ----------------
const fName = $<HTMLInputElement>('f-name'), fPin = $<HTMLInputElement>('f-pin'), fPass = $<HTMLInputElement>('f-pass');
fName.value = store.get('name') || '';
fPass.value = store.get('pass') || '';
const hashPass = new URLSearchParams(location.hash.slice(1)).get('pass');
if (hashPass) { fPass.value = hashPass; history.replaceState(null, '', location.pathname); }
// the public server needs no room password: hide the field
fetch('/api/info', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then((i: { open?: boolean } | null) => {
  if (i?.open) { const l = fPass.closest('label'); if (l) l.style.display = 'none'; }
}).catch(() => { /* old server or offline: keep the field */ });
$('f-preset').onchange = (e) => { const p = (e.target as HTMLSelectElement).value as Preset; engine.setPreset(p); store.set('preset', p); };
try { const lost = sessionStorage.getItem('leo.lost'); if (lost) { $('f-err').textContent = lost; sessionStorage.removeItem('leo.lost'); } } catch { /* ignore */ }
let suit = Math.min(SUIT_COLORS.length - 1, Math.max(0, parseInt(store.get('suit') ?? String(Math.floor(Math.random() * SUIT_COLORS.length)), 10) || 0));
let visor = Math.min(VISOR_COLORS.length - 1, Math.max(0, parseInt(store.get('visor') ?? '0', 10) || 0));
function swatches(el: string, colors: number[], get: () => number, set: (i: number) => void) {
  const box = $(el);
  box.innerHTML = colors.map((c, i) => `<button style="background:${hex(c)}" class="${i === get() ? 'on' : ''}" data-i="${i}" title="color ${i + 1}"></button>`).join('');
  box.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => { set(+b.dataset.i!); box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); myAvatar.setLook(SUIT_COLORS[suit], VISOR_COLORS[visor]); });
}
swatches('f-suit', SUIT_COLORS, () => suit, i => { suit = i; store.set('suit', String(i)); });
swatches('f-visor', VISOR_COLORS, () => visor, i => { visor = i; store.set('visor', String(i)); });
// 🐸 animal astronauts (Lev's idea); Low graphics shows the classic astronaut
let species = Math.min(SPECIES.length - 1, Math.max(0, parseInt(store.get('species') ?? '0', 10) || 0));
{
  const box = $('f-species'), label = $('f-species-name'), pbox = $('f-portraits');
  const say = () => { label.textContent = SPECIES[species].name + (species && engine.preset === 'low' ? ' (shown on Medium/High graphics)' : ''); };
  const mark = () => { for (const el of [...box.querySelectorAll<HTMLElement>('button'), ...pbox.querySelectorAll<HTMLElement>('button')]) el.classList.toggle('on', +el.dataset.i! === species); pbox.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+(b as HTMLElement).dataset.i! === species))); };
  const pick = (i: number) => { species = i; titleWave = 1.6; store.set('species', String(species)); mark(); myAvatar.setSpecies(species); say(); whyWorldSpecies(species); };
  const hint = $('f-name-hint'); hint.textContent = REAL_NAME_HINT;
  // big portrait buttons for the two heroes: picture + name caption (U3)
  pbox.innerHTML = PORTRAIT_HEROES.map(h => `<button type="button" class="portrait" data-i="${h.species}" data-hero="${h.key}" aria-label="${h.say}"><img src="${h.img}" alt="" width="96" height="96" /><span>${h.say}</span></button>`).join('');
  pbox.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => pick(+b.dataset.i!));
  box.innerHTML = SPECIES.map((s, i) => `<button class="${i === species ? 'on' : ''}" data-i="${i}" title="${s.name}" aria-label="${s.name}">${s.icon}</button>`).join('');
  box.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => pick(+b.dataset.i!));
  mark();
  say(); myAvatar.setSpecies(species); whyWorldSpecies(species);
}
// 🧸 little astronaut mode: start on Toy Moon, games from a tap menu
const fLittle = $<HTMLInputElement>('f-little');
fLittle.checked = store.get('little') === '1';
fLittle.onchange = () => store.set('little', fLittle.checked ? '1' : '0');
$('f-join').onclick = join;
[fName, fPin, fPass].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') join(); }));

// session: a token from the server lets us re-join after a lost connection without typing the PIN again
const session = {
  get(): { name: string; token: string; pass: string } | null { try { return JSON.parse(sessionStorage.getItem('leo.session') || 'null'); } catch { return null; } },
  set(v: { name: string; token: string; pass: string } | null) { try { if (v) sessionStorage.setItem('leo.session', JSON.stringify(v)); else sessionStorage.removeItem('leo.session'); } catch { /* ignore */ } },
};
let reconnecting = false;

// 🅴 the Institute door prompt: a pulsing key picture + the Institute star, the words are only a caption (U4)
const ePrompt = newEPrompt();
function showLabPrompt(prompt: HTMLElement) {
  if (!prompt.querySelector('.keyE')) prompt.innerHTML = '<span class="keyE" aria-hidden="true">E</span><img class="instIcon" src="/assets/molly/molly-star-48.png" alt="" width="40" height="40" /><span class="ptext"></span>';
  const name = labDoor() === 'dome' ? 'MY HABITAT DOME' : 'MOLLY INSTITUTE', tx = prompt.querySelector('.ptext')!, text = `${name} · learn & research (you are safe here)`;
  if (tx.textContent !== text) tx.textContent = text;
  prompt.classList.remove('hidden');
}

async function join() {
  initAudio();
  const btn = $<HTMLButtonElement>('f-join');
  $('f-err').textContent = '';
  const name = fName.value.trim(), pin = fPin.value.trim(), pass = fPass.value.trim();
  if (!/^[A-Za-z0-9_ -]{2,16}$/.test(name)) { $('f-err').textContent = 'Callsign: 2–16 English letters or numbers.'; fName.focus(); return; }
  if (!/^\d{4,6}$/.test(pin)) { $('f-err').textContent = 'PIN must be 4–6 digits. Remember it — it protects your coins!'; fPin.focus(); return; }
  btn.disabled = true; btn.textContent = 'CONNECTING…';
  try {
    await connect({ t: 'join', name, pin, pass, ver: GAME_VERSION, suit, visor, species, little: fLittle.checked });
    store.set('name', name); store.set('pass', pass); myName = name.toLowerCase();
  } catch (e: any) {
    $('f-err').textContent = e?.message || 'Cannot connect.';
    btn.disabled = false; btn.textContent = 'LAND ON LEO PLANET';
  }
}
async function connect(msg: Extract<import('../../shared/protocol').ClientMsg, { t: 'join' }>) {
  const n = new Net();
  await n.ready();
  net = n;
  wireNet(n);
  n.send(msg);
}
function lost(msg: string) { session.set(null); try { sessionStorage.setItem('leo.lost', msg); } catch { /* ignore */ } location.reload(); }

/** Connection dropped while playing: try to come back for about a minute, then go to the login screen. */
async function reconnect() {
  const s = session.get();
  if (!s || reconnecting) return lost('Connection lost. Join again!');
  reconnecting = true;
  $('reconnect').classList.remove('hidden');
  for (let i = 0, wait = 1000; i < 9; i++, wait = Math.min(8000, wait * 2)) {
    await new Promise(r => setTimeout(r, wait));
    try {
      await connect({ t: 'join', name: s.name, token: s.token, pass: s.pass, ver: GAME_VERSION, suit, visor, species, little: ui.state.toyMenu });
      return; // the 'welcome' handler finishes the job
    } catch { /* server not reachable yet — try again */ }
  }
  lost('Connection lost. Join again!');
}

/** 🔧 A tuning, call or gear task on the screen that the server has dropped (its buttons are dead): close it. True = there was an unfinished one. */
function closeFieldTask() {
  const tm = ui.state.task?.mode;
  if (!ui.state.labOpen || (tm !== 'tune' && tm !== 'call' && tm !== 'gear')) return false;
  const r = ui.state.result, over = !!r && (r.ok || r.triesLeft === 0); // the answer was already in: nothing is lost
  closeLab(); ui.set({ taskOffer: null, stepHint: null });
  return !over;
}

/** After a reconnect the server has a fresh player: not studying, no task, no Toy Moon round, standing at the landing spot.
 *  Screens left open from before would be dead (answers go nowhere), so bring them back to a state where the buttons work. */
function resumeAfterReconnect(n: Net) {
  const s = ui.state;
  let text = 'Reconnected!';
  if (s.labOpen) {
    if (closeFieldTask()) text = 'Reconnected! Your task was closed. Try it again.';
    else { // you land on the calm plaza, where studying is allowed: still in the Institute (or in the lab page over it), shielded again
      if (!s.labPage) text = 'Reconnected! Pick your task again.';
      ui.set({ task: null, taskOffer: null, result: null, stepHint: null, arcade: null, arcadeOn: false }); n.send({ t: 'study', open: true });
    }
  }
  if (s.toyGame) {
    if (s.toyMenu || onToy(me.x, me.z)) openToyGame(s.toyGame); // a fresh round (the old one is gone)
    else { closeToy(); text = 'Reconnected! You are on the plaza. The Toy Moon portal takes you back.'; }
  }
  toast(text, 'good');
}

/** Clear everything the server will send again in 'welcome' (used after a reconnect). */
function resetWorldState() {
  for (const r of remotes.values()) disposeTree(r.av.root);
  for (const v of bots.values()) disposeTree(v.view.root);
  for (const v of npcs.values()) disposeTree(v.av.root);
  for (const [id, it] of items) { if (it.obj) disposeTree(it.obj); else coins.remove(id); }
  for (const id of remotes.keys()) glowView?.hide(id);
  remotes.clear(); bots.clear(); npcs.clear(); items.clear(); flyPets.clear();
  base.reset();
}

// ---------------- networking ----------------
const LANDS_KEY = 'leo.lands', LANDS_MSG = 'Game was updated — please refresh the page.';
/** 🌗 The page and the server have different lands (shared/shore.ts NEW_LANDS). The page reloads itself ONCE: a fresh page may be the
 *  right build. If it is still wrong after that, it only shows the message on the join screen: it never reloads in a loop. */
function wrongLands(n: Net) {
  n.onClose = null; n.ws.close();
  let again = false;
  try { again = sessionStorage.getItem(LANDS_KEY) === '1'; sessionStorage.setItem(LANDS_KEY, '1'); } catch { again = true; /* no storage: never reload */ }
  if (mismatchStep(again) === 'reload' || inGame) return lost(LANDS_MSG); // in the game (a reconnect) the world is on the screen: the join screen needs a reload
  session.set(null); reconnecting = false;
  $('f-err').textContent = LANDS_MSG; sfx.err();
  const btn = $<HTMLButtonElement>('f-join'); btn.disabled = false; btn.textContent = 'LAND ON LEO PLANET';
}
function wireNet(n: Net) {
  n.onClose = () => { if (net !== n) return; if (inGame) reconnect(); };
  n.on('err', m => {
    if (reconnecting) { n.onClose = null; reconnecting = false; return lost(m.msg); }
    if (!inGame) {
      $('f-err').textContent = m.msg; sfx.err();
      const btn = $<HTMLButtonElement>('f-join'); btn.disabled = false; btn.textContent = 'LAND ON LEO PLANET';
      n.onClose = null;
    } else { toast(m.msg, 'bad'); sfx.err(); }
  });
  n.on('deleteResult', m => { if (!m.ok) ui.set({ deleteMsg: m.msg, deleteBusy: false }); }); // VS-19: only a refusal arrives here; success arrives as `kicked.deleted`
  n.on('kicked', m => { if (m.deleted) { store.set('name', ''); forgetLabFly(); } /* VS-19: forget the saved nickname so the login screen starts clean */ n.onClose = null; lost(m.msg); });
  n.on('welcome', m => {
    if (landsMismatch(m.newLands, NEW_LANDS) || !!m.glowside !== GLOWSIDE) return wrongLands(n); // 🌗 this page and the server have different lands
    try { sessionStorage.removeItem(LANDS_KEY); } catch { /* ignore */ }
    if (reconnecting || inGame) resetWorldState();
    const wasReconnect = reconnecting;
    reconnecting = false; $('reconnect').classList.add('hidden');
    session.set({ name: myName || fName.value.trim().toLowerCase(), token: m.session, pass: fPass.value.trim() || session.get()?.pass || '' });
    myId = m.id; inGame = true;
    ui.set({ myName: myName || fName.value.trim().toLowerCase() });
    claimLabs(ui.state.myName); // 🎓 two children, one browser: Fly School lessons and lab medals kept here never go to the other child
    base.me = ui.state.myName; base.teamOf = teamOfName;
    if (wasReconnect) $('h-shield').classList.add('hidden'); // a stale Meteor Shield bar: the server sends it again right after `welcome` if it is still open (the toast: resumeAfterReconnect below)
    else if (fLittle.checked) ui.set({ toyMenu: true }); // 🧸 no comic, no tutorial: the picture-game menu
    else if (!store.get('seen.' + myName)) { store.set('seen.' + myName, '1'); store.set('news', String(NEWS_VERSION)); tutorialPending = true; ui.set({ intro: 0 }); introT = 0; }
    else if (Number(store.get('news') ?? 0) < NEWS_VERSION) { ui.set({ newsOpen: true }); freeMouse(); } // 🆕 what's new since the last visit
    [me.x, me.y, me.z] = m.spawn;
    setGlow(false, true); // 🌗 every visit starts on the normal side
    if (!wasReconnect) { // 5A: a new player's camera faces the Molly Institute and its star (a reconnect keeps the view; later respawns never come here)
      me.camYaw = introCamYaw(me.x, me.z); me.camDist = INTRO_CAM.dist; me.camPitch = INTRO_CAM.pitch; introEase = 1; introWait = 0;
    }
    myAvatar.root.visible = true;
    me.emoteT = 1.4; // your hero waves hello
    env.set(m.phase, m.weather);
    m.items.forEach(addItem);
    base.apply(m.mods); land.snap(); base.ready = m.ready; base.renderReady($('h-ready'));
    applyYou(m.you, true);
    $('login').classList.add('hidden'); $('hud').classList.remove('hidden');
    music?.setVolume(parseFloat(store.get('music') || '0.5')); music?.start();
    if (ui.state.intro < 0) lock(); // during the story the mouse stays free: its bubble and buttons are clicked
    if (wasReconnect) resumeAfterReconnect(n);
  });
  n.on('snap', m => {
    const now = performance.now();
    const seen = new Set<number>();
    for (const p of m.p) {
      const [id, name, color, x, y, z, yaw] = p;
      if (id === myId) { myFlags = p[10]; myAvatar.setGold(p[11]); myAvatar.setLook(color, p[12]); myAvatar.setHat(p[15] ?? 0); continue; }
      seen.add(id);
      let r = remotes.get(id);
      const isNew = !r;
      if (!r) { const av = new Avatar(color, name, p[12]); engine.scene.add(av.root); r = { av, ip: new Interp(), snap: p, zapT: 0, emoteT: 0, lastPos: new THREE.Vector3(x, y, z) }; remotes.set(id, r); }
      // 🪰 the player's pet fly: PlayerSnap[16]; a change I see happen starts at the Institute door, a player I meet already has it at their side
      petOwner.x = x; petOwner.y = y; petOwner.z = z; petOwner.yaw = yaw; petOwner.speed = 0;
      flyPets.sync(id, p[16], petOwner, !isNew);
      if (!isNew && (p[8] < r.snap[8] || ((p[10] & F.Frozen) && !(r.snap[10] & F.Frozen)))) flyPets.startle(id); // its owner was hit or frozen
      r.snap = p; r.ip.push({ t: now, x, y, z, yaw });
      r.av.setLook(color, p[12]); r.av.setSpecies(p[14] ?? 0); r.av.setHat(p[15] ?? 0);
    }
    for (const [id, r] of remotes) if (!seen.has(id)) { disposeTree(r.av.root); remotes.delete(id); flyPets.drop(id); glowView?.hide(id); }
    const seenB = new Set<number>();
    for (const b of m.b) {
      const [id, kind, x, y, z, yaw] = b;
      seenB.add(id);
      let v = bots.get(id);
      if (!v) { const view = new BotView(kind as BotKind); view.setVariant(b[11] ?? 0); engine.scene.add(view.root); v = { view, ip: new Interp(), snap: b, last: new THREE.Vector3(x, y, z) }; bots.set(id, v); }
      v.snap = b; v.ip.push({ t: now, x, y, z, yaw });
    }
    for (const id of m.k ?? []) seenB.add(id); // H10: far monsters skip every other snapshot; they are still there
    for (const [id, v] of bots) if (!seenB.has(id)) {
      if (v.view.juice.isDying) { v.snap[8] = 0; continue; } // beaten: the server is done with it, its last "pop" plays to the end
      disposeTree(v.view.root); bots.delete(id);
    }
    for (const n of m.n ?? []) {
      const [id, crew, name, x, y, z, yaw] = n;
      let v = npcs.get(id);
      if (!v) { const av = new Avatar(CREWS[crew].color, `${CREWS[crew].short} · ${name}`); engine.scene.add(av.root); v = { av, ip: new Interp(), snap: n, zapT: 0, lastPos: new THREE.Vector3(x, y, z), juice: new Squash() }; npcs.set(id, v); }
      v.snap = n; v.ip.push({ t: now, x, y, z, yaw });
    }
  });
  n.on('items', m => {
    m.add?.forEach(addItem);
    m.rem?.forEach(([id, by]) => {
      const it = items.get(id); if (!it) return;
      if (it.obj) disposeTree(it.obj); else coins.remove(id);
      items.delete(id);
      if (n.side.glow) return; // 🌗 picked up on the other side
      if (by === myId && (it.kind === ItemKind.Coin || it.kind === ItemKind.Diamond)) {
        fx.fly(makeCoinMesh(it.kind === ItemKind.Diamond ? 0.75 : 0.5), new THREE.Vector3(it.x, it.y, it.z), () => new THREE.Vector3(me.x, me.y + 1.2, me.z), 0.32);
        return;
      }
      if (by) {
        const c = it.kind === ItemKind.Crystal ? 0xff5fd8 : it.kind === ItemKind.Diamond ? 0x7ff0ff : it.kind === ItemKind.Bag ? 0xb48cff : 0xffc94a;
        fx.burst(it.x, it.y + 0.3, it.z, c, by === myId ? (it.kind === ItemKind.Coin ? 12 : 40) : 6, it.kind === ItemKind.Coin ? 4 : 7, 0.3);
        if (it.kind === ItemKind.Diamond && by === myId) { sfx.diamond(); engine.shake(0.3); }
      }
    });
  });
  n.on('you', m => applyYou(m.you));
  n.on('task', m => {
    gameEvent('labTask');
    ui.set({ task: { task: m.task, mode: m.mode, node: m.node, diff: m.diff }, taskOffer: null, result: null, stepHint: null });
    if ((m.mode === 'tune' || m.mode === 'call' || m.mode === 'gear') && !ui.state.labOpen) { ui.set({ labOpen: true, node: null }); freeMouse(); keys.clear(); } // 🔧 field engineering
  });
  n.on('taskOffer', m => ui.set({ taskOffer: m, task: null, result: null, stepHint: null }));
  n.on('hint', m => ui.set({ stepHint: { tid: m.tid, step: m.step } }));
  n.on('result', m => {
    ui.set({ result: m });
    if (m.ok) { sfx.mission(); if (m.researched) { engine.shake(0.2); toast('🔬 Research complete!', 'good'); } } else sfx.err();
    // A8: a topic moved up a level — celebrate (moving down is quiet: the next tasks are simply a bit easier)
    if (m.adapt?.dir === 'up' && ui.state.task) toast(`⬆️ ${TOPIC_BY_ID[ui.state.task.task.topic].title}: you are ready for ${LEVELS[m.adapt.level]} tasks!`, 'good');
  });
  n.on('library', m => ui.set({ library: m.attempts }));
  // 🪰 the answer to my own flypet message (the Lab's release, the pet button, the trick, the band)
  n.on('flypet', m => {
    neuroBridge.flypet(m); // the Lab tab shows the new state
    if (you) { you = { ...you, pet: m.pet }; ui.set({ you }); syncMyPet(true); }
    if (!m.ok) return; // refused (too fast, not yet): nothing to show, the button simply did nothing
    if (m.up === 'release') toast(`🪰 ${petText('first1')} ${petText('first2')}`);
    if (m.act === 'trick') flyPets.trick(myId);
    if (m.act === 'dance') flyPets.dance(myId);
  });
  n.on('flytrick', m => { flyPets.trick(m.id); }); // another player's pet does the Moonwalk (only the id travels)
  n.on('flydance', m => { flyPets.dance(m.id); }); // ...or the Blue dance, around its own owner
  n.on('neuro', m => { toast(m.text, m.stars > 0 ? 'good' : ''); if (m.stars > 0) sfx.mission(); neuroBridge.reply(m); });
  n.on('env', m => env.set(m.phase, m.weather));
  n.on('gain', m => {
    pendingGain += m.amount;
    fx.floatText(`+${m.amount}`, m.x, m.y, m.z, m.what.includes('DIAMOND') ? '#9ff6ff' : '#ffc94a', m.amount >= 20 ? 1.4 : 1);
    sfx.big(); toast(`+${m.amount} LEVI — ${m.what}`, 'good');
  });
  n.on('zap', m => {
    const npc = m.kind === 'npc' ? npcs.get(m.id) : undefined;
    if (npc) npc.zapT = 0.3;
    if (m.kind === 'turret') { const t = base.mods.get(m.id); const h = t?.obj.userData.head as THREE.Object3D | undefined; if (h && t) h.rotation.y = Math.atan2(m.to[0] - t.p.x, m.to[2] - t.p.z) - t.obj.rotation.y; }
    const color = m.kind === 'turret' ? 0xff3a3a : m.kind === 'freeze' ? 0x9fdcff : m.kind === 'pet' ? 0xffc94a : npc ? CREWS[npc.snap[1]].color : m.id === myId ? 0x38e0ff : 0xff6aa8;
    fx.beam(m.from, m.to, color, m.kind === 'pet' ? 0.03 : m.kind === 'freeze' ? 0.1 : 0.06);
    if (m.hit) {
      fx.burst(m.to[0], m.to[1], m.to[2], color, 18, 6, 0.3);
      if (m.kind === 'freeze') sfx.freeze();
      else if (hits.zap(m.from, m.to, m.id === myId && !m.kind, m.kind === 'pet') && m.id === myId && !m.kind) { engine.shake(0.12); if (!isCalm()) myHold = HOLD_SECS; }
      if (m.id === myId) { $('crosshair').classList.add('hit'); setTimeout(() => $('crosshair').classList.remove('hit'), 120); }
    }
    if (m.id !== myId && m.kind !== 'pet' && !npc) { const r = remotes.get(m.id); if (r) r.zapT = 0.3; }
  });
  n.on('kb', m => { if (m.from) hitArrows.hit(m.from); flyPets.startle(myId); myAvatar.flinch(); lastHurtAt = performance.now(); me.knock(m.vx, m.vy, m.vz); sfx.hurt(); engine.shake(0.45); engine.hitFlash(performance.now()); });
  n.on('stage', m => stageParty(m.n, m.title));
  n.on('tp', m => { me.assist.cancel(); me.x = m.x; me.y = m.y; me.z = m.z; me.vx = me.vy = me.vz = 0; me.kx = me.kz = 0; setGlow(n.side.glow); });
  n.on('poof', m => { hits.poof(m.x, m.y, m.z); fx.burst(m.x, m.y, m.z, m.color, 60, 8, 0.45); fx.ring(m.x, m.y - 0.6, m.z, m.color, 4, 0.4); sfx.poof(); });
  n.on('meteor', m => {
    gameEvent('meteor');
    meteorAnim = true; meteorTarget = { x: m.x, z: m.z, until: performance.now() + 90_000 };
    sfx.whoosh();
    fx.meteor(m.x, m.y, m.z, m.eta, () => {
      meteorAnim = false;
      world.addCrater(m.x, m.y, m.z);
      const d = Math.hypot(me.x - m.x, me.z - m.z);
      engine.shake(Math.max(0.15, 1.2 - d / 120)); sfx.boom(Math.max(0.3, 1 - d / 200));
    });
  });
  n.on('impact', m => { if (!meteorAnim) { fx.impact(m.x, m.y, m.z); world.addCrater(m.x, m.y, m.z); } });
  n.on('radio', m => radio(m.title, m.text, m.goal, m.done));
  n.on('offer', m => {
    if (chatOpen) closeSay(); // the offer card stands in the same place and waits for Y / N
    const a = ARTIFACT_BY_ID[m.id];
    currentOffer = { oid: m.oid, price: m.price };
    $('offer-text').innerHTML = `<b>${esc(m.from)}</b> offers you <b>${a.icon} ${a.name}</b> (level ${m.level}) for <b style="color:var(--gold)">${m.price} LEVI</b>`;
    $('offer').classList.remove('hidden'); offerEndsAt = performance.now() + 30_000; sfx.radio();
  });
  n.on('mods', m => { if (m.add) base.apply(m.add, true); if (m.rem) base.remove(m.rem); land.changed(); });
  n.on('ready', m => { base.ready = m.r; base.deadlineAt = m.r.deadline !== undefined ? performance.now() + m.r.deadline * 1000 : 0; base.renderReady($('h-ready')); });
  n.on('super', m => {
    const p = m.id === myId ? null : remotes.get(m.id);
    fx.ring(m.x, m.y, m.z, 0xffd25a, 18, 0.55); fx.ring(m.x, m.y, m.z, 0x38e0ff, 11, 0.4);
    fx.burst(m.x, m.y + 1, m.z, 0xffd25a, 90, 14, 0.5, 6);
    for (let i = 0; i < 20; i++) fx.dust(m.x + (Math.random() - 0.5) * 8, m.y, m.z + (Math.random() - 0.5) * 8, 2);
    const d = Math.hypot(m.x - me.x, m.z - me.z); engine.shake(Math.max(0.15, 0.9 - d / 30)); sfx.boom(Math.max(0.3, 1 - d / 40));
    hits.wave(m.x, m.z, 9, m.id === myId);
    if (p) p.zapT = 0.5; else me.zapT = 0.5;
  });
  n.on('erupt', m => {
    const crater = new THREE.Vector3(VOLCANO.x, LAVA_Y + 2, VOLCANO.z);
    const fromBoss = [...bots.values()].find(b => b.snap[1] === BotKind.Overlord && b.snap[8]);
    for (const [x, y, z, delay] of m.bombs) {
      const from = fromBoss && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > VOLCANO.r ? new THREE.Vector3(x + (Math.random() - 0.5) * 30, y + 60, z + (Math.random() - 0.5) * 30) : crater;
      fx.bomb(from, x, y, z, delay, () => { const d = Math.hypot(x - me.x, z - me.z); if (d < 40) { engine.shake(Math.max(0.05, 0.35 - d / 120)); sfx.boom(Math.max(0.15, 0.6 - d / 70)); } });
    }
    if (Math.hypot(me.x - VOLCANO.x, me.z - VOLCANO.z) < 140 && !fromBoss) { engine.shake(0.4); sfx.boom(0.8); }
  });
  n.on('boss', m => {
    if (n.side.glow) { meteorTarget = m.state === 'incoming' ? { x: m.x, z: m.z, until: performance.now() + 600_000 } : null; return; } // 🌗 not seen or heard from the other side; the mark is on the map after going home
    if (m.state === 'incoming') {
      gameEvent('meteor');
      sfx.whoosh(); meteorTarget = { x: m.x, z: m.z, until: performance.now() + 600_000 };
      radio('METEOR OVERLORD', 'A GIANT meteor is falling — something big is inside! Gather your friends!', 'Go to the red marker on the minimap');
      fx.meteor(m.x, m.y, m.z, m.eta ?? 12, () => { world.addCrater(m.x, m.y, m.z); const d = Math.hypot(me.x - m.x, me.z - m.z); engine.shake(Math.max(0.3, 1.2 - d / 150)); sfx.boom(1); fx.impact(m.x, m.y, m.z); });
    }
    if (m.state === 'defeated') { meteorTarget = null; sfx.mission(); for (let i = 0; i < 6; i++) setTimeout(() => fx.burst(m.x + (Math.random() - 0.5) * 12, m.y + 6 + Math.random() * 8, m.z + (Math.random() - 0.5) * 12, [0xffc94a, 0x38e0ff, 0xff5fd8][i % 3], 90, 12, 0.5, 4), i * 300); }
    if (m.state === 'left') meteorTarget = null;
  });
  n.on('colony', m => {
    base.colony(m.pad ?? 0, m.x, m.y, m.z, true); sfx.whoosh();
    const lv = rocketLevel(m.lv ?? 1), next = rocketLevel(lv.n + 1);
    const mineTeam = (m.team ?? 'free') === myTeam();
    if (mineTeam) shipAt = { x: m.x, z: m.z, until: performance.now() + 60_000 }; // 🎯 do not miss the big moment
    if (mineTeam) radio(`${lv.name.toUpperCase()} INBOUND`, `The colonists are arriving — level ${lv.n} complete! Next order: the ${next.name}.`, levelRules(next).join(' '));
    else toast(`🏁 Rival [${m.tag}] landed their ${lv.name} (level ${lv.n})!`, 'bad');
  });
  n.on('race', m => { ui.set({ race: m.rows }); base.race = m.rows; base.renderReady($('h-ready')); base.placeShips(); });
  n.on('emote', m => {
    const who = m.id === myId ? null : remotes.get(m.id);
    if (who) who.emoteT = 1.4; else if (m.id === myId) me.emoteT = 1.4;
    if (m.five) { if (m.id === myId) gameEvent('highFive'); else who?.av.emoteEvent('highFive'); }
    if (m.five && !n.side.far.has(m.id)) {
      const a = m.id === myId ? myAvatar.root.position : who?.av.root.position;
      if (a) { fx.burst(a.x, a.y + 2.2, a.z, 0xffe07a, 30, 5, 0.35); }
    }
  });
  n.on('freeze', m => { flyPets.startle(myId); me.frozen = m.secs; sfx.freeze(); toast('❄️ You are frozen!', 'bad'); });
  n.on('say', m => { const s = SAY_BY_ID[m.k]; if (s) chatLine(`<b style="color:${hex(m.color)}">${esc(m.from)}:</b> ${s.icon} ${esc(s.text)}`); });
  n.on('sys', m => chatLine(esc(m.text), true));
  n.on('board', m => { boardRows = m.rows; ui.set({ board: m.rows }); if (!$('board').classList.contains('hidden')) renderBoard(); });
  n.on('shield', m => {
    const el = $('h-shield');
    if (m.state === 'open') {
      el.classList.remove('hidden');
      el.innerHTML = `<div class="k">☄️ Meteor storm in ${Math.floor(m.secsLeft / 60)}:${String(m.secsLeft % 60).padStart(2, '0')}</div><div class="g">Fund the shield together — U = give 5 coins</div>
        <div class="bar"><div style="width:${Math.min(100, (m.fund / m.target) * 100)}%"></div></div><div class="r">${m.fund}/${m.target} · ${m.givers} giver${m.givers === 1 ? '' : 's'} · you gave ${m.mine}</div>`;
    } else { el.classList.add('hidden'); toast(m.text ?? '', m.state === 'done' ? 'good' : 'bad'); if (m.state === 'done') sfx.mission(); else if (!n.side.glow) sfx.boom(0.6); }
  });
  n.on('travel', m => {
    const el = $('travel');
    el.textContent = m.planet === 2 ? '🧸 Whoosh! TOY MOON…' : m.planet ? '🚀 Flying to LIBI PLANET…' : '🚀 Flying home to Leo Planet…';
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    sfx.whoosh(); engine.shake(0.3);
    setTimeout(() => el.classList.add('hidden'), 2200);
    if (m.planet === 2) setTimeout(() => radio('WELCOME TO TOY MOON', 'A safe playground — no monsters here! Walk to a little house and press E to play.', 'Collect 🌟 stickers and hats — and charge your team\'s batteries!'), 2300);
    else if (m.planet) setTimeout(() => radio('WELCOME TO LIBI PLANET', 'A red crystal desert with low gravity — you jump much higher here! Every deposit on Libi Planet is RICH. What you dig here stays on Libi until a 📦 Cargo Launcher ships it home.', 'Grow your colony: ⛺ Outpost (a Habitat Dome) → 🏘️ Town → 🏙️ City'), 2300);
  });
  n.on('progress', m => ui.set({ progress: m }));
  n.on('arcade', m => { ui.set({ arcade: m, arcadeOn: true }); if (m.state === 'q' && m.last) (m.last.ok ? sfx.coin : sfx.err)(); if (m.state === 'done') (m.win ? sfx.mission : sfx.whoosh)(); });
  n.on('call', m => { ui.set({ call: { id: m.id, title: m.title, text: m.text } }); sfx.radio(); setTimeout(() => { if (ui.state.call?.id === m.id) answerCall(false); }, 24_000); });
  n.on('toyRound', m => ui.set({ toyRound: m.round, toyResult: null }));
  n.on('toyResult', m => { ui.set({ toyResult: m }); if (m.ok) { sfx.mission(); fx.burst(me.x, me.y + 2, me.z, 0xffe14f, 30, 5, 0.35, 4); } });
  n.on('ping', m => { // 📍 a teammate says "look here!" (or "danger!")
    pings = [...pings.filter(p => p.until > performance.now()), { x: m.x, z: m.z, until: performance.now() + 6000, color: m.color, danger: m.danger }];
    const y = heightAt(m.x, m.z);
    for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(m.x, y + 0.2, m.z, m.danger ? 0xff4f6a : m.color, 5, 0.7), i * 350);
    fx.floatText(`${m.danger ? '⚠️' : '📍'} ${m.from}`, m.x, y + 3, m.z, m.danger ? '#ff8a9a' : hex(m.color), 1.3);
    sfx.ping(m.danger);
    if (m.from.toLowerCase() !== myName.toLowerCase()) chatLine(`${m.danger ? '⚠️' : '📍'} ${esc(m.from)} pinged ${m.danger ? 'DANGER' : 'a spot'} — look at the minimap`);
  });
  n.on('cargo', m => fx.cargoRocket(m.x, heightAt(m.x, m.z), m.z));
  n.on('siege', m => {
    const el = $('h-siege'), mine = m.team === myTeam(), whose = mine ? 'YOUR base' : `the base of [${m.tag}]`;
    const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (m.state === 'warn' || m.state === 'on') {
      if (el.classList.contains('hidden') && !n.side.glow) { sfx.alarm(); toast(m.state === 'warn' ? `☠️ MONSTER SIEGE on ${whose} in ${m.secsLeft} s!` : '☠️ The siege has begun!', 'bad'); }
      siegeAt = { x: m.x, z: m.z };
      el.classList.remove('hidden'); el.classList.toggle('mine', mine);
      el.innerHTML = m.state === 'warn'
        ? `<div class="k">☠️ Monster siege in ${mmss(m.secsLeft)}</div><div class="g">Monsters attack ${whose}! Get ready: turrets, walls, zaps — repairs (E) work during the siege.</div>`
        : `<div class="k">☠️ SIEGE · survive ${mmss(m.secsLeft)}</div><div class="g">${mine ? 'Defend your base!' : `Help [${m.tag}]!`} Wave ${m.wave}/${m.waves}</div><div class="r">👾 ${m.left} monster${m.left === 1 ? '' : 's'} · 💥 ${m.broken} broken</div>`;
      siegeNext = m.next ? { x: m.next.x, z: m.next.z } : null; siegeEarly = m.next?.early ?? 0;
      if (m.next) { // 🔭 wave preview (tower defense): who, from where, when
        const who = [m.next.mites && `🐜×${m.next.mites}`, m.next.brutes && `🦍×${m.next.brutes}`, m.next.queen && '👑 QUEEN'].filter(Boolean).join(' ');
        el.innerHTML += `<div class="nextw">Next wave ${m.wave + 1}: ${who} from the <b>${compass(m.next.x - m.x, m.next.z - m.z)}</b> in ${mmss(m.next.secs)}</div>`
          + (m.next.early ? `<div class="early">⏩ Press <kbd>Y</kbd> to call it NOW: +${m.next.early} coins each</div>` : '');
      }
      base.showRanges = mine;
    } else {
      el.classList.add('hidden'); siegeAt = null; siegeNext = null; siegeEarly = 0; base.showRanges = false;
      if (m.stars !== undefined && (m.state === 'won' || m.state === 'lost')) siegeResult(m.stars, m.state === 'won', m.tag);
      if (m.text) toast(m.text, m.state === 'won' ? 'good' : 'bad');
      if (m.state === 'won') sfx.mission(); else sfx.boom(0.6);
    }
  });
  n.on('clans', m => { ui.set({ clans: m.clans, rels: m.rels, offers: offersThatFit(ui.state.offers, myName, m) }); base.refreshTags(); land.teams(); base.renderReady($('h-ready')); });
  n.on('alarm', m => { toast(m.text, 'bad'); sfx.alarm(); alarms = [...alarms.filter(a => a.until > performance.now()), { x: m.x, z: m.z, until: performance.now() + 20_000 }]; });
  n.on('clanOffer', m => {
    const now = Date.now();
    ui.set({ offers: [...ui.state.offers.filter(o => o.exp > now && !(o.clan === m.clan && o.kind === m.kind)), { ...m, exp: now + (m.kind === 'invite' ? 120_000 : 600_000) }] });
    const c = ui.state.clans.find(x => x.id === m.clan);
    toast(m.kind === 'invite' ? `📨 ${m.from} invites you to the clan [${c?.tag}] — press K` : m.kind === 'merge' ? `📨 [${c?.tag}] invites your clan to join them — press K` : `📨 [${c?.tag}] offers ${m.kind === 'ally' ? 'an alliance' : 'peace'} — press K`, 'good');
  });
}

function addItem([id, kind, x, y, z, value]: ItemSnap) {
  if (items.has(id)) return;
  if (kind === ItemKind.Coin) { coins.add(id, x, y, z); items.set(id, { obj: null, kind, x, y, z, ph: 0, value }); return; }
  const zc = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? 0xff7a1a : Math.hypot(x - ICE.x, z - ICE.z) < ICE.r ? 0x8fe0ff : 0xff5fd8;
  const obj = kind === ItemKind.Crystal ? makeCrystal(zc) : kind === ItemKind.Diamond ? makeDiamondCoin() : kind === ItemKind.Bag ? makeBag() : makeChest();
  obj.position.set(x, y, z);
  if (kind === ItemKind.Chest) obj.rotation.y = Math.random() * Math.PI * 2;
  obj.visible = !ui.state.glow; // 🌗
  engine.scene.add(obj);
  items.set(id, { obj, kind, x, y, z, ph: Math.random() * 6, value });
}

const shoreSend = (m: Parameters<Net['send']>[0]) => { net?.send(m); };
/** 🪰 my own pet fly follows `you.pet` (released and out). live = the change happened while I play: it comes from the Institute door. */
function syncMyPet(live: boolean) {
  petOwner.x = me.x; petOwner.y = me.y; petOwner.z = me.z; petOwner.yaw = me.yaw; petOwner.speed = 0;
  flyPets.localId = myId; // Sniff is for my own pet only (S17)
  flyPets.sync(myId, you?.pet ? packPet(you.pet) : 0, petOwner, live);
}
function applyYou(y: YouState, first = false) {
  me.fitUntil = performance.now() + y.fitLeft * 1000;
  const prev = you?.coins ?? y.coins;
  const delta = y.coins - prev;
  if (!first && delta > 0) {
    if (pendingGain > 0) pendingGain = Math.max(0, pendingGain - delta);
    else { sfx.coin(); fx.floatText(`+${delta}`, me.x, me.y + 2.4, me.z); gameEvent('coin'); }
    const w = document.querySelector('.wallet')!; w.classList.remove('pop'); void (w as HTMLElement).offsetWidth; w.classList.add('pop');
  }
  if (you && Object.keys(y.arts).length > Object.keys(you.arts).length) sfx.buy();
  if (you && you.life !== LifeState.Alive && y.life === LifeState.Alive) sfx.revive();
  if (you && you.life === LifeState.Alive && y.life !== LifeState.Alive) { gameEvent('ko'); if (closeFieldTask()) toast('Your task was closed. Try it again.'); }
  you = y;
  base.mkOf = y.learn.mk ?? {};
  base.learnOf = { stars: y.learn.stars, running: y.learn.research?.node ?? null };
  ui.set({ you: y });
  if (wantTopic && y.studying) { const id = wantTopic; wantTopic = null; if (panelOpen() || chatOpen) net?.send({ t: 'study', open: false }); else showTopic(id); } // 🔬 the server says it is calm here: now the topic opens
  syncMyPet(!first);
  $('h-stars').textContent = String(y.learn.stars);
  me.setArts(y.arts, y.gearTuned); me.life = y.life;
  if (me.driving !== y.rover) { me.driving = y.rover; if (!y.rover) { me.vx *= 0.3; me.vz *= 0.3; } }
  riding = y.ride;
  const now = performance.now();
  lifeEndsAt = now + y.lifeUntil * 1000;
  cdEnds = { freeze: now + y.cd.freeze * 1000, cloak: now + y.cd.cloak * 1000, teleport: now + y.cd.teleport * 1000 };
  cloakEnds = now + y.cloakLeft * 1000;
  $('h-coins').textContent = String(y.coins);
  $('h-vault').textContent = String(y.vault);
  paintHearts($('h-hearts'), y); peaceYou(y);
  $('h-fuel').classList.toggle('hidden', !me.st.jetFuel);
  const sc = y.superCharge;
  $('h-super').innerHTML = `<div style="width:${sc}%"></div><span>${sc >= 100 ? '💥 SUPER READY — press 1' : `SUPER ${sc}%`}</span>`;
  $('h-super').classList.toggle('full', sc >= 100);
  document.body.classList.toggle('newbie', isNewbie(y));
  document.body.classList.toggle('colony', COLONY_EVENTS.has(y.mission.ev ?? '')); // the 🚀 card is open only when the mission is about it (or in Build Mode)
  paintMission(y);
  if (y.team) {
    $('h-team').classList.remove('hidden');
    $('h-team').title = `Team quest: +${y.team.reward} LEVI each, ${Math.ceil(y.team.secsLeft / 60)} min left`;
    $('h-team').innerHTML = `<div class="g">🤝 ${esc(y.team.goal)} <b>${y.team.prog}/${y.team.count}</b></div>
      <div class="bar"><div style="width:${(y.team.prog / y.team.count) * 100}%"></div></div>`;
  } else $('h-team').classList.add('hidden');
  if (!$('shop').classList.contains('hidden')) renderShop();
  if (!$('trade').classList.contains('hidden')) renderTrade();
  if (crewOpen) renderCrew();
}

/** what to do next while the marker has nothing to show (objective.ts missionTip) */
let tip = '';
function paintMission(y: YouState) {
  const m = y.mission;
  const num = (prog: number, count: number, unit?: string) => unit ? `${prog} / ${count} ${unit}` : `${prog}/${count}`;
  const step = m.kind === 'steps' && m.parts ? ` · step ${m.parts.findIndex(q => q.at === 'now') + 1} of ${m.parts.length}` : '';
  // mission engine v2: "any ONE way" missions list every way with its own little bar
  const ways = m.kind === 'ways' && m.parts ? `<ul class="ways">${m.parts.map(q => `<li><span>${esc(q.goal)}</span><b>${num(q.prog, q.count, q.unit)}</b></li>`).join('')}</ul>` : '';
  $('h-mission').innerHTML = `<div class="k">📡 HQ mission ${m.n <= m.story ? `${m.n}/${m.story}` : '· bonus'}${step}</div><div class="t">${esc(m.title)}</div><div class="g">${esc(m.goal)}</div>${ways}${tip ? `<div class="how">👉 ${esc(tip)}</div>` : ''}${isNewbie(y) ? `<div class="biggoal">🚀 Big goal: ${BIG_GOAL}</div>` : ''}
    ${ways ? '' : `<div class="bar"><div style="width:${Math.min(100, (m.prog / m.count) * 100)}%"></div></div>`}<div class="r">${ways ? '' : `${num(m.prog, m.count, m.unit)} · `}Reward: ${m.diamond ? '💎 Diamond Levi Coin' : `+${m.reward} LEVI`}</div>`;
}
function tipTick() {
  if (!you) return;
  const t = objective.target, home = !onToy(me.x, me.z) && !onNova(me.x), near = !!t && (t.kind === 'shop' || t.kind === 'lab') && Math.hypot(t.x - me.x, t.z - me.z) <= ARRIVED;
  const now = home && (!t || near) ? missionTip(you.mission.ev ?? '', near) : '';
  if (now !== tip) { tip = now; paintMission(you); }
}

/** 🐣 The first three missions: only what a new scout needs is on the screen (no colony plan, team quest, battle or trade yet). */
const isNewbie = (y: YouState) => y.mission.n <= 3;

// ---------------- UI helpers ----------------
function esc(s: string) { return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }
function toast(text: string, kind: '' | 'bad' | 'good' = '') {
  const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = text;
  $('toasts').appendChild(d); setTimeout(() => d.remove(), 3500);
  while ($('toasts').children.length > 4) $('toasts').firstElementChild!.remove();
}
function chatLine(html: string, sys = false) {
  const d = document.createElement('div'); if (sys) d.className = 'sys'; d.innerHTML = html;
  $('chatlog').appendChild(d); fadeChat(d);
  while ($('chatlog').children.length > 5) $('chatlog').firstElementChild!.remove();
}
let radioTimer = 0;
function radio(title: string, text: string, goal: string, done?: string) {
  const r = $('radio');
  r.innerHTML = `${done ? `<div class="done">${esc(done)}</div>` : ''}<div class="k">📡 HOME PLANET HQ</div><div class="t">${esc(title)}</div><div class="rx">${esc(text)}</div><div class="g">▸ ${esc(goal)}</div>`;
  r.classList.remove('hidden'); r.style.animation = 'none'; void r.offsetWidth; r.style.animation = '';
  if (done) sfx.mission(); else sfx.radio();
  clearTimeout(radioTimer); radioTimer = window.setTimeout(() => r.classList.add('hidden'), done ? 9000 : 7000);
}
function renderBoard() {
  const mine = clanOfName(myName);
  const relTxt: Record<string, string> = { ally: '🤝 ally', neutral: '', war: '⚔️ war' };
  $('board-rows').innerHTML = '<tr><th>Scout</th><th>Clan</th><th>Where</th><th></th><th>Levi</th></tr>' + [...boardRows].sort((a, b) => b[1] - a[1])
    .map(([n, c, col, battle, cid, zone]) => {
      const cl = ui.state.clans.find(x => x.id === cid);
      const me = n.toLowerCase() === myName;
      const rel = me ? 'you' : cl && mine ? (cl.id === mine.id ? 'clan mate' : relTxt[relOf(mine.id, cl.id)]) : '';
      return `<tr class="${me ? 'me' : ''}"><td style="color:${hex(col)}">${battle ? '⚔ ' : ''}${esc(n)}</td><td>${cl ? `<b style="color:${hex(cl.color)}">[${esc(cl.tag)}]</b>` : '<span class="dim">—</span>'}</td>`
        + `<td>${zone < 0 ? 'Plaza' : BIOME_NAMES[zone] ?? ''}</td><td class="rel">${rel}</td><td>${c}</td></tr>`;
    }).join('') + '<tr><td colspan="5" class="dim">K — clans and relations</td></tr>';
}
let shopTab: 'arts' | 'vault' = 'arts';
document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach(b => b.onclick = () => {
  shopTab = b.dataset.tab as any; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); renderShop();
});
/** Put new HTML into a panel only when it changed: the server sends my state again and again, and a button that is replaced
 *  between press and release loses the click. */
const painted = new Map<string, string>();
function repaint(id: string, html: string): boolean {
  if (painted.get(id) === html) return false;
  painted.set(id, html); $(id).innerHTML = html;
  return true;
}
function renderShop() {
  if (!you) return;
  const total = you.coins + you.vault;
  $('shop-coins').textContent = String(you.coins); $('shop-vaultnum').textContent = String(you.vault);
  $('shop-items').classList.toggle('hidden', shopTab !== 'arts'); $('shop-vault').classList.toggle('hidden', shopTab !== 'vault');
  if (shopTab === 'vault') {
    const html = `<div class="box"><div>CARRIED</div><div class="num">${you.coins}</div><div class="btns"><button data-v="dep:10">Deposit 10</button><button data-v="dep:50">50</button><button data-v="dep:999999">All</button></div></div>
      <div class="box"><div>IN VAULT (safe)</div><div class="num">${you.vault}</div><div class="btns"><button data-v="wd:10">Withdraw 10</button><button data-v="wd:50">50</button><button data-v="wd:999999">All</button></div></div>`;
    if (!repaint('shop-vault', html)) return;
    $('shop-vault').querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => { const [op, n] = b.dataset.v!.split(':'); net?.send({ t: 'vault', op: op as any, amount: +n }); });
    return;
  }
  const html = ARTIFACTS.map(a => {
    const lv = you!.arts[a.id] ?? 0;
    const cost = lv ? (lv < MAX_LEVEL ? levelCost(a, lv + 1) : 0) : a.price;
    const ms = you!.learn.mastery, block = lv && lv < MAX_LEVEL ? gearBlocker(a.id, lv + 1, you!.learn.nodes, ms, t => TOPIC_BY_ID[t].title) : null; // 🔬 knowledge unlocks better gear
    const can = cost > 0 && total >= cost && !block;
    const pips = lv ? '●'.repeat(lv) + '○'.repeat(MAX_LEVEL - lv) : '';
    const btn = lv >= MAX_LEVEL ? `<button class="buy" disabled>MAX LEVEL</button>`
      : `<button class="buy" data-act="${lv ? 'upgrade' : 'buy'}" data-id="${a.id}" ${can ? '' : 'disabled'}>${lv ? 'UPGRADE' : 'BUY'} <img src="/assets/levi-coin-icon.png" alt=""/>${cost}</button>`;
    return `<div class="item ${lv ? 'owned' : ''}"><div class="top"><span class="ic">${a.icon}</span><b>${a.name}</b><span class="pips">${pips}</span></div>
      <p>${a.desc}${a.key ? ` <b style="color:var(--cyan)">[${a.key}]</b>` : ''}</p>
      ${lv ? `<div class="now">Now: ${a.levels[lv - 1]}</div>` : `<div class="now">${a.levels[0]}</div>`}
      ${lv && lv < MAX_LEVEL ? `<div class="next">Next: ${a.levels[lv]}</div>` : ''}${block ? `<div class="next bad">${block} <button class="learn" data-node="${TOPIC_NODE[GEAR_TOPIC[a.id]]}">🔬 Learn it</button></div>` : ''}
      <div class="btns">${btn}${lv && (GEAR_TUNABLE as readonly string[]).includes(a.id) ? (you!.gearTuned?.[a.id] ? `<button class="tune" disabled>⚙️ tuned ${Math.ceil(you!.gearTuned[a.id] / 60)} min</button>` : `<button class="tune" data-id="${a.id}" title="A task from your gadget's real numbers — right: ${GEAR_TUNE_BOOST[a.id]?.what} for 30 min">🔧 Tune</button>`) : ''}${lv ? `<button class="sell" data-id="${a.id}" title="Sell back to the shop">Sell ${sellBackValue(a, lv)}</button>` : ''}</div></div>`;
  }).join('');
  if (!repaint('shop-items', html)) return;
  $('shop-items').querySelectorAll<HTMLButtonElement>('.buy[data-id]').forEach(b => b.onclick = () => net?.send(b.dataset.act === 'upgrade' ? { t: 'upgrade', id: b.dataset.id as ArtifactId } : { t: 'buy', id: b.dataset.id as ArtifactId }));
  $('shop-items').querySelectorAll<HTMLButtonElement>('.tune[data-id]').forEach(b => b.onclick = () => { closePanels(); net?.send({ t: 'gearTune', id: b.dataset.id! }); });
  $('shop-items').querySelectorAll<HTMLButtonElement>('.learn').forEach(b => b.onclick = () => { closePanels(); learnTopic(b.dataset.node!); });
  $('shop-items').querySelectorAll<HTMLButtonElement>('.sell').forEach(b => b.onclick = () => net?.send({ t: 'sellback', id: b.dataset.id as ArtifactId }));
}
function renderTrade() {
  if (!you) return;
  const ps = [...remotes.entries()];
  const sel = $<HTMLSelectElement>('t-player'); const keep = sel.value;
  sel.innerHTML = ps.length ? ps.map(([id, r]) => `<option value="${id}">${esc(r.snap[1])}</option>`).join('') : '<option value="">(nobody else online)</option>';
  if (keep) sel.value = keep;
  const arts = Object.keys(you.arts) as ArtifactId[];
  $('t-art').innerHTML = arts.length ? arts.map(id => `<option value="${id}">${ARTIFACT_BY_ID[id].icon} ${ARTIFACT_BY_ID[id].name} (lvl ${you!.arts[id]})</option>`).join('') : '<option value="">(no artifacts yet)</option>';
}
const TRADE_MAX = 100000; // the top price the server takes (shared/schema.ts, offer)
$('t-send').onclick = () => {
  const to = +$<HTMLSelectElement>('t-player').value, id = $<HTMLSelectElement>('t-art').value as ArtifactId, price = +$<HTMLInputElement>('t-price').value;
  if (!to || !id) return toast('Pick a player and an artifact.', 'bad');
  if (!Number.isInteger(price) || price < TRADE_TAX || price > TRADE_MAX) return toast(`Price: a whole number from ${TRADE_TAX} to ${TRADE_MAX}.`, 'bad'); // the same limits as the server (shared/schema.ts)
  net?.send({ t: 'offer', to, id, price });
};
$('t-givebtn').onclick = () => {
  const to = +$<HTMLSelectElement>('t-player').value; const n = Math.floor(+$<HTMLInputElement>('t-give').value);
  if (!to || !(n > 0)) return;
  net?.send({ t: 'give', to, amount: Math.min(n, 999_999) });
};
$('t-close').onclick = closePanels;
let currentOffer: { oid: number; price: number } | null = null;
function answerOffer(accept: boolean) {
  if ($('offer').classList.contains('hidden') || !currentOffer) return;
  net?.send({ t: 'offerReply', accept, offer: currentOffer.oid, price: currentOffer.price });
  currentOffer = null; $('offer').classList.add('hidden');
}
$('offer-yes').onclick = () => answerOffer(true);
$('offer-no').onclick = () => answerOffer(false);

function nearestNpc(maxD: number): number | null {
  let best: number | null = null, bd = maxD;
  for (const [id, n] of npcs) { if (!n.snap[10]) continue; const p = n.av.root.position; const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; best = id; } }
  return best;
}
function renderCrew() {
  const n = npcs.get(crewOpen); if (!n || !you) return;
  const crew = CREWS[n.snap[1]], f = you.friends[crew.id];
  const hostile = isHostile(crew.id, f, env.isNight);
  $('c-name').innerHTML = `<span style="color:${hex(crew.color)}">${crew.name.toUpperCase()}</span> · ${esc(n.snap[2])}`;
  $('c-desc').textContent = `From planet ${crew.planet}. ${crew.personality}`;
  const fill = $('c-fill');
  if (f >= 0) { fill.style.left = '50%'; fill.style.width = `${f / 2}%`; fill.style.background = '#5cff9d'; }
  else { fill.style.left = `${50 + f / 2}%`; fill.style.width = `${-f / 2}%`; fill.style.background = '#ff4f6a'; }
  $('c-fnum').innerHTML = `Friendship: <b>${f}</b> ${f >= FRIEND_HELP ? '— 💚 friends' : hostile ? '— ⚠️ <span style="color:var(--red)">they will attack you</span>' : ''}`;
  const acts = [`<button data-a="gift">🎁 Gift 10 LEVI (+${crew.id === 2 ? 5 : 8})</button>`,
    `<button data-a="help" ${f >= FRIEND_HELP ? '' : 'disabled'}>🛡 Ask for help (needs ${FRIEND_HELP})</button>`];
  if (crew.id === 2) acts.push(`<button data-a="protect">💰 Pay 20 to be left alone (+15)</button>`);
  $('c-acts').innerHTML = acts.join('');
  $('c-acts').querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => net?.send({ t: 'crew', npc: crewOpen, act: b.dataset.a as any }));
  if (crew.id === 1) {
    const deals = ARTIFACTS.filter(a => !you!.arts[a.id]).map(a => ({ a, price: traderPrice(a.price, f) }));
    $('c-deals').innerHTML = deals.length && deals[0].price !== null ? deals.map(({ a, price }) =>
      `<div class="item"><div class="top"><span class="ic">${a.icon}</span><b>${a.name}</b></div><p>${a.levels[0]} · shop price ${a.price}</p>
       <div class="btns"><button class="buy" data-id="${a.id}" ${you!.coins + you!.vault >= (price ?? 1e9) ? '' : 'disabled'}><img src="/assets/levi-coin-icon.png" alt=""/>${price}</button></div></div>`).join('')
      : `<p class="hint">${deals.length ? 'They don\'t trade with enemies. Give gifts first.' : 'You already own everything they sell!'}</p>`;
    $('c-deals').querySelectorAll<HTMLButtonElement>('.buy').forEach(b => b.onclick = () => net?.send({ t: 'crew', npc: crewOpen, act: 'buy', id: b.dataset.id as ArtifactId }));
  } else $('c-deals').innerHTML = '';
}
$('c-close').onclick = closePanels;

function openPanel(id: 'shop' | 'menu' | 'trade' | 'crewp') {
  $(id).classList.remove('hidden');
  if (id === 'shop') renderShop();
  if (id === 'trade') renderTrade();
  if (id === 'menu') ($('m-preset') as HTMLSelectElement).value = engine.preset;
  freeMouse();
}
function closePanels() { $('m-delete-note').classList.add('hidden'); ['shop', 'menu', 'trade', 'crewp'].forEach(i => $(i).classList.add('hidden')); crewOpen = 0; lock(); }
/** The game lets the mouse go (a panel opens). The browser says so a moment later, maybe after the panel is closed again: `freeing` tells that news apart from the player's Esc. */
let freeing = false;
function freeMouse() { if (document.pointerLockElement) { freeing = true; document.exitPointerLock(); } }
function lock() { const r = engine.renderer.domElement.requestPointerLock?.() as Promise<void> | undefined; r?.catch?.(() => { /* no click yet: the next click on the game locks the mouse */ }); }
$('shop-close').onclick = closePanels;
$('m-resume').onclick = closePanels;
$('m-progress').onclick = () => { closePanels(); openProgress(); freeMouse(); };
if (GLOWSIDE) { $('m-glow').classList.remove('hidden'); $('m-glow').onclick = () => { closePanels(); openFinds(); }; } // 🌗
if (NEW_LANDS) { $('m-shore').classList.remove('hidden'); $('m-shore').onclick = () => { closePanels(); openShore(); }; } // 🐚 only with the new lands
// 💬 feedback for the playtests: a face + a few words, saved on the server (host: feedback)
let fbFace = 0;
$('m-feedback').onclick = () => { $('m-fbtext').classList.toggle('hidden', ui.state.toyMenu); $('m-fb').classList.toggle('hidden'); }; // little astronauts: faces only (U22)
$('m-fb').querySelectorAll<HTMLButtonElement>('.fbfaces button').forEach(b => b.onclick = () => { fbFace = +b.dataset.f!; $('m-fb').querySelectorAll('.fbfaces button').forEach(x => x.classList.toggle('on', x === b)); });
$('m-fbsend').onclick = () => {
  const text = ui.state.toyMenu ? '' : $<HTMLTextAreaElement>('m-fbtext').value.trim();
  if (!fbFace && !text) return;
  net?.send({ t: 'feedback', face: fbFace, text });
  $<HTMLTextAreaElement>('m-fbtext').value = ''; fbFace = 0; $('m-fb').classList.add('hidden'); toast('Thank you! 💬', 'good');
};
$('m-leave').onclick = () => { session.set(null); net?.ws.close(); location.reload(); };
$('m-preset').onchange = (e) => { const p = (e.target as HTMLSelectElement).value as Preset; engine.setPreset(p); store.set('preset', p); };
($('m-sens') as HTMLInputElement).value = String(sens);
($('m-music') as HTMLInputElement).value = store.get('music') || '0.5';
$('m-music').oninput = (e) => { const v = (e.target as HTMLInputElement).value; music?.setVolume(+v); store.set('music', v); };
const paintCalm = () => {
  const c = $('m-calm'), m = $('m-mute');
  c.textContent = isCalmLocked() ? '🌙 ' + CALM_LOCK_HINT : isCalm() ? '🌙 Calm lights: on' : '✨ Calm lights: off'; c.setAttribute('aria-pressed', String(isCalm())); (c as HTMLButtonElement).disabled = isCalmLocked();
  m.textContent = isMuted() ? '🔇 Sound: off' : '🔊 Sound: on'; m.setAttribute('aria-pressed', String(isMuted()));
};
$('m-calm').onclick = () => setCalm(!isCalm());
$('m-mute').onclick = () => setMuted(!isMuted());
onCalmChange(paintCalm); paintCalm();
// 🪰 other players' pet flies on / off (safety L2). Kept on this device; the others never learn about it
const paintPets = () => {
  const b = $('m-pets');
  b.textContent = flyPets.hideOthers ? '🙈 Other flies: hidden' : '🪰 Other flies: shown'; b.setAttribute('aria-pressed', String(flyPets.hideOthers));
};
flyPets.hideOthers = store.get('hidepets') === '1';
$('m-pets').onclick = () => { flyPets.hideOthers = !flyPets.hideOthers; store.set('hidepets', flyPets.hideOthers ? '1' : '0'); paintPets(); };
paintPets();
// the trick key is the Blue dance while a player I can see (never a cloaked one: that would give them away) is close
setPetNear(() => {
  for (const r of remotes.values()) if (!(r.snap[10] & F.Invisible) && Math.hypot(r.av.root.position.x - me.x, r.av.root.position.y - me.y, r.av.root.position.z - me.z) < FLY_DANCE_NEAR_M) return true;
  return false;
});
($('m-hints') as HTMLInputElement).checked = store.get('hints') !== 'off';
$('m-hints').onchange = (e) => { store.set('hints', (e.target as HTMLInputElement).checked ? 'on' : 'off'); if (!(e.target as HTMLInputElement).checked) ui.set({ hint: null }); };
$('m-grownups').onclick = () => { $('menu').classList.add('hidden'); ui.set({ grownupsOpen: true }); };
$('m-delete').onclick = () => { // VS-19: little astronauts only see a note; a grown-up does this
  if (ui.state.toyMenu) { $('m-delete-note').classList.remove('hidden'); return; }
  $('menu').classList.add('hidden'); ui.set({ deleteOpen: true, deleteMsg: '', deleteBusy: false });
};
$('f-grownups').onclick = () => ui.set({ grownupsOpen: true });
$('m-rules').onclick = () => { $('menu').classList.add('hidden'); ui.set({ rulesOpen: true }); };
$('m-library').onclick = () => { $('menu').classList.add('hidden'); ui.set({ libraryOpen: true }); net?.send({ t: 'library' }); };
$('m-journal').onclick = () => { $('menu').classList.add('hidden'); ui.set({ journalOpen: true }); };
$('m-clans').onclick = () => { $('menu').classList.add('hidden'); ui.set({ clanOpen: true }); };
$('m-sens').oninput = (e) => { sens = parseFloat((e.target as HTMLInputElement).value); store.set('sens', String(sens)); };

// ---------------- abilities bar ----------------
function renderAbilities() {
  if (!you) return;
  const now = performance.now();
  const lv = (id: ArtifactId) => you!.arts[id] ?? 0;
  const slot = (icon: string, key: string, opts: { cdEnd?: number; cdTotal?: number; on?: boolean; red?: boolean; level?: number } = {}) => {
    const left = opts.cdEnd ? Math.max(0, (opts.cdEnd - now) / 1000) : 0;
    const frac = left > 0 && opts.cdTotal ? Math.min(1, left / opts.cdTotal) : 0;
    return `<div class="ab ${opts.on ? 'on' : ''} ${opts.red ? 'red' : ''}"><span class="key">${key}</span>${opts.level ? `<span class="lv">${opts.level}</span>` : ''}${icon}
      ${frac > 0 ? `<div class="cd" style="height:${frac * 100}%"></div><div class="cdt">${Math.ceil(left)}</div>` : ''}</div>`;
  };
  const zapLeft = Math.max(0, lastZap + PLAYER.zapCooldown - now / 1000);
  let html = slot('⚡', 'F', { cdEnd: now + zapLeft * 1000, cdTotal: PLAYER.zapCooldown, level: lv('superzap') });
  html += slot('💨', 'Q', { cdEnd: me.dashReady * 1000, cdTotal: 1.6 });
  if (lv('freezeray')) html += slot('❄️', 'R', { cdEnd: cdEnds.freeze, cdTotal: me.st.freezeCd, level: lv('freezeray') });
  if (lv('cloak')) html += slot('👻', 'G', { cdEnd: cdEnds.cloak, cdTotal: me.st.cloakCd, on: cloakEnds > now, level: lv('cloak') });
  if (lv('hoverboard')) html += slot('🛹', 'H', { on: !!(myFlags & F.Hover), level: lv('hoverboard') });
  if (lv('rover')) html += slot('🚙', 'Z', { on: me.driving || !!riding, level: lv('rover') });
  if (lv('teleport')) html += slot('🔮', 'X', { cdEnd: cdEnds.teleport, cdTotal: me.st.teleportCd, level: lv('teleport') });
  if (!isNewbie(you) || you.battle) html += slot('⚔️', 'B', { on: you.battle, red: true });
  html += slot('✋', 'V');
  if (!isNewbie(you)) html += slot('🤝', 'T');
  const el = $('abilities'); if (el.innerHTML !== html) el.innerHTML = html;
  const safe = Math.hypot(me.x, me.z) < SAFE_RADIUS;
  const st: string[] = [];
  if (you.battle) st.push('<span class="battle">⚔ BATTLE MODE</span>');
  if (safe) st.push('<span class="safe">🛡 SAFE ZONE</span>');
  if (cloakEnds > now) st.push(`<span>👻 INVISIBLE ${Math.ceil((cloakEnds - now) / 1000)}s</span>`);
  if (me.frozen > 0) st.push('<span>❄️ FROZEN</span>');
  const s = st.join(''); if ($('h-status').innerHTML !== s) $('h-status').innerHTML = s;
}

// ---------------- input ----------------
const keys = new Set<string>();
let jumpPressed = false;
// 💬 quick chat: Enter opens a grid of ready phrases (click one or press its key); there is no text box (shared/chat.ts)
let chatOpen = false;
function openSay() { chatOpen = true; $('say').classList.remove('hidden'); keys.clear(); freeMouse(); }
function hideSay() { chatOpen = false; $('say').classList.add('hidden'); }
function closeSay() { hideSay(); lock(); }
function say(k: SayId) { net?.send({ t: 'say', k }); closeSay(); }
$('say-grid').innerHTML = SAY.map((s, i) => `<button type="button" data-k="${s.id}"><span class="ic" aria-hidden="true">${s.icon}</span><span>${esc(s.text)}</span><kbd aria-hidden="true">${SAY_KEYS[i][1]}</kbd></button>`).join('');
$('say-grid').querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => say(b.dataset.k as SayId));
$('say-close').onclick = closeSay;
let lastZap = 0;
const htmlPanelOpen = () => ['shop', 'menu', 'trade', 'crewp'].some(i => !$(i).classList.contains('hidden'));
const panelOpen = () => uiPanelOpen() || htmlPanelOpen();
let menuAt = -1e9; // when losing the mouse lock opened the Esc menu

function zap() {
  if (!inGame || ui.state.glow || me.life !== LifeState.Alive || me.frozen > 0) return;
  if (myFlags & F.Hover) { net?.send({ t: 'ability', a: 'hover' }); toast('Hoverboard off — zap ready!'); return; }
  const now = performance.now() / 1000;
  if (now - lastZap < PLAYER.zapCooldown) return;
  lastZap = now;
  me.zapT = 0.3; me.yaw = me.camYaw;
  sfx.zap(); engine.shake(0.08);
  net?.send({ t: 'zap', yaw: me.camYaw });
  zapsSent++;
}
function ability(a: 'freeze' | 'cloak' | 'hover' | 'teleport') {
  if (!inGame || ui.state.glow || me.life !== LifeState.Alive) return;
  const owned = { freeze: 'freezeray', cloak: 'cloak', hover: 'hoverboard', teleport: 'teleport' }[a] as ArtifactId;
  if (!you?.arts[owned]) { toast(`You need ${ARTIFACT_BY_ID[owned].name} — buy it at the Levi Shop.`, 'bad'); return; }
  if (a === 'freeze') { me.zapT = 0.3; me.yaw = me.camYaw; }
  if (a === 'cloak') sfx.cloak();
  if (a === 'teleport' && cdEnds.teleport <= performance.now()) sfx.teleport();
  net?.send({ t: 'ability', a, yaw: me.camYaw });
}
/** 🧸 Toy Moon: the portal (plaza ↔ Toy Moon) or a play station I am standing at. */
function toyHere(): { kind: 'go' | 'home' } | { kind: 'game'; game: (typeof TOY_GAMES)[number]['id'] } | null {
  if (Math.hypot(me.x - TOY_PORTAL.x, me.z - TOY_PORTAL.z) < 3) return { kind: 'go' };
  if (!onToy(me.x, me.z)) return null;
  if (Math.hypot(me.x - TOY_HOME_PORTAL.x, me.z - TOY_HOME_PORTAL.z) < 3) return { kind: 'home' };
  const st = TOY_STATIONS.find(s => Math.hypot(s.x - me.x, s.z - me.z) < 4.5);
  return st ? { kind: 'game', game: st.game } : null;
}
/** 🧸 Walking into the rainbow ring travels too: no key needed. */
let ringArmed = false;
function toyRing() {
  const p = onToy(me.x, me.z) ? TOY_HOME_PORTAL : TOY_PORTAL;
  const r = ringStep(ringArmed, Math.hypot(me.x - p.x, me.z - p.z));
  ringArmed = r.armed;
  if (r.go) net?.send({ t: 'toy', act: p === TOY_PORTAL ? 'go' : 'home' });
}
/** ◎ 🌗 I stand at a flip stone of the normal side (it sleeps during the tutorial: one new thing at a time) */
const stoneHere = () => GLOWSIDE && !ui.state.glow && ui.state.tutorial < 0 && !base.active && !me.driving && !riding && !onNova(me.x) && stoneAt(me.x, me.z) >= 0;
function interact() { // the prompt in the frame loop checks the same things in the same order: change both together
  if (ui.state.glow) return flipOver(); // 🌗 on the other side E is always "go home"
  const toy = toyHere();
  if (toy) { if (toy.kind === 'game') { openToyGame(toy.game); freeMouse(); keys.clear(); } else net?.send({ t: 'toy', act: toy.kind }); return; }
  if (labNearby()) { openLab(); return; }
  if (Math.hypot(me.x - SHOP_POS.x, me.z - SHOP_POS.z) < RANGE.shop) { openPanel('shop'); return; }
  const d = downedNearby();
  if (d) { net?.send({ t: 'revive', id: d }); return; }
  const rv = roverNearby();
  if (rv) { net?.send({ t: 'ride', id: rv }); return; }
  if (stoneHere()) return flipOver();
  if (shipNear(me)) { toggleShipCard(base.ready); return; }
  const rp = repairable();
  if (rp) { net?.send({ t: 'repair', id: rp.id }); return; }
  const bc = base.beaconNear(me.x, me.z, myName);
  if (bc) { net?.send({ t: 'collect', id: bc.id }); return; }
  if (you?.training) return; // the prompt says TRAINING: E must not spend ore or fly away now
  const gym = gymNear();
  if (gym) { net?.send({ t: 'gym', id: gym }); return; }
  if (flyHere()) { net?.send({ t: 'fly' }); return; }
  const dish = dishHere();
  if (dish) { tapGlass(dish); return; }
  const rf = base.reinforceNear(me.x, me.z);
  if (rf) { net?.send({ t: 'reinforce', id: rf.id }); return; }
  const tn = base.tuneNear(me.x, me.z);
  if (tn && !tn.tuned) { net?.send({ t: 'tune', id: tn.id }); return; }
  const n = nearestNpc(RANGE.crew - 0.5);
  if (n) { crewOpen = n; openPanel('crewp'); renderCrew(); }
}
/** 🪱 The dish E would tap: not next to a Gym or a ready ship, and not when a building to reinforce or tune is closer to me. */
function dishHere(): number | null {
  const id = base.terrariumNear(me.x, me.z);
  if (!id || gymNear() || flyHere()) return null;
  const edge = (p: Placed) => Math.hypot(p.x - me.x, p.z - me.z) - MODULE_BY_ID[p.type].radius;
  const mine = edge(base.mods.get(id)!.p), rf = base.reinforceNear(me.x, me.z), tn = base.tuneNear(me.x, me.z);
  return (rf && edge(rf.p) < mine) || (tn && !tn.tuned && edge(tn.p) < mine) ? null : id;
}
/** 🪱 Tap the glass of a Worm Terrarium: the worms back away, less and less with many taps (client only). */
function tapGlass(id: number) {
  const r = worms.tap(id, performance.now() / 1000);
  if (!r) return;
  sfx.tapGlass();
  $('toasts').querySelectorAll('.tapglass').forEach(e => { e.remove(); }); // one line at a time, however fast the taps come
  toast(TAP_TEXT[r.words], 'good'); $('toasts').lastElementChild!.classList.add('tapglass');
}
/** 🚀 Where E would fly me: from my team's Landing Pad (a ship has landed) to Nova, or from Nova's spaceport home. */
function flyHere(): 'nova' | 'home' | null {
  if (onNova(me.x)) return Math.hypot(me.x - NOVA.x, me.z - NOVA.z) < NOVA.portR + 2 ? 'home' : null;
  if (!base.ready.landed) return null;
  const t = base.teamOf(myName);
  for (const e of base.mods.values()) if (e.p.type === 'pad' && e.hp > 0 && base.teamOf(e.p.owner) === t && Math.hypot(e.p.x - me.x, e.p.z - me.z) < 5.5) return 'nova';
  return null;
}
/** ⛏️ A free deposit next to me: the prompt says what it is good for (E does nothing here). */
const oreHere = () => {
  if (base.active || me.life !== LifeState.Alive) return null;
  const d = depositAt(me.x, me.z, 5);
  if (!d) return null;
  for (const e of base.mods.values()) if (e.p.type === 'mine' && Math.hypot(e.p.x - d.x, e.p.z - d.z) <= 4) return null;
  return d;
};
/** 🏃 A working Gym of my team next to me (and I am not training already). */
const gymNear = () => (you?.training ? null : base.gymNear(me.x, me.z));
/** A damaged building of mine or my clan's right next to me. */
const repairable = () => base.repairNear(me.x, me.z, owner => owner === myName || !!clanOfName(myName)?.members.includes(owner));
let alarms: { x: number; z: number; until: number }[] = [];
// ---------------- story intro camera, tutorial, smart hints ----------------
let introT = 0, introPanel = -1, tutorialPending = false;
/** 5A: the first view is wide and level so the star above the Institute is in the picture; once the player walks it eases to the normal chase camera.
 *  0 = off (the player took the camera), 1 = waiting for the first step, 2 = easing in. */
let introEase = 0, introLift = 0, introWait = 0;
const INTRO_TOTAL = INTRO.reduce((s, p) => s + p.secs, 0);
const INTRO_SPACE = INTRO.slice(0, SPACE_PANELS).reduce((s, p) => s + p.secs, 0);
/** the story's first panels play in space (introSpace.ts); it exists only while they are shown */
let introSpace: IntroSpace | null = null;
const introPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(46, 30, 44), new THREE.Vector3(32, 13, 28), new THREE.Vector3(24, 7, 21), new THREE.Vector3(12, 5, 18), new THREE.Vector3(8, 4.5, 16),
]);
const introLook = new THREE.CatmullRomCurve3([
  new THREE.Vector3(11, 4, 9), new THREE.Vector3(11, 4, 9), new THREE.Vector3(8, 4, 6), new THREE.Vector3(0, 3.6, 2), new THREE.Vector3(-2, 3.6, 2),
]);
function introCamera(dt: number) {
  introT += dt;
  if (ui.state.intro !== introPanel) { // a new comic panel: play its effect
    introPanel = ui.state.intro;
    introT = INTRO.slice(0, introPanel).reduce((s, p) => s + p.secs, 0);
    if (introPanel === 2) { sfx.whoosh(); setTimeout(() => { if (ui.state.intro === 2) sfx.boom(1); }, 3000); }
    if (introPanel === 3) { engine.shake(0.8); sfx.boom(1); fx.impact(POD_POS.x, heightAt(POD_POS.x, POD_POS.z), POD_POS.z); }
  }
  if (introPanel < SPACE_PANELS) {
    introSpace ??= new IntroSpace();
    introSpace.update(introPanel, introT - INTRO.slice(0, introPanel).reduce((s, p) => s + p.secs, 0), engine.camera.aspect, isCalm());
    return;
  }
  const k = Math.max(0, Math.min(1, (introT - INTRO_SPACE) / (INTRO_TOTAL - INTRO_SPACE)));
  const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // ease in-out
  engine.camera.position.copy(introPath.getPoint(e));
  engine.camera.lookAt(introLook.getPoint(e));
}
let tut0 = { x: 0, z: 0, coins: 0, zaps: 0 };
let zapsSent = 0;
function startTutorial() { tut0 = { x: me.x, z: me.z, coins: you?.coins ?? 0, zaps: zapsSent }; ui.set({ tutorial: 0 }); }
const hintsOn = () => store.get('hints') !== 'off';
let hintAcc = 0, hintShownAt = 0;
const hintLast = new Map<string, number>();
function showHint(id: string, text: string) {
  const key = 'hint.' + id, n = parseInt(store.get(key) || '0', 10);
  if (n >= 3 || (performance.now() - (hintLast.get(id) ?? -1e9)) < 120_000) return false;
  store.set(key, String(n + 1)); hintLast.set(id, performance.now()); hintShownAt = performance.now();
  ui.set({ hint: { id, text } });
  return true;
}
let instituteSeen = false; // I have been in the Molly Institute in this session
function guideTick(dt: number) {
  // tutorial steps that finish by themselves
  const st = ui.state.tutorial;
  if (st === 0 && Math.hypot(me.x - tut0.x, me.z - tut0.z) > 8) { ui.set({ tutorial: 1, tutCoins: 0 }); } // coins picked up on these first steps count too

  // every coin picked up counts, also when some were lost or put in the Vault meanwhile; a finished mission shows that the step is known
  const did = you?.mission.n ?? 0;
  if (st === 1) { const c = you?.coins ?? 0; if (c > tut0.coins) ui.set({ tutCoins: Math.min(3, ui.state.tutCoins + c - tut0.coins) }); tut0.coins = c; }
  if (st === 1 && (ui.state.tutCoins >= 3 || did > 1)) { ui.set({ tutorial: 2 }); tut0.zaps = zapsSent; }
  if (st === 2 && (zapsSent > tut0.zaps || did > 2)) ui.set({ tutorial: 3 });
  if (st === 3 && (did > 3 || !$('shop').classList.contains('hidden'))) ui.set({ tutorial: 4 });
  if (ui.state.labOpen) instituteSeen = true;
  if (st === 4 && instituteSeen) ui.set({ tutorial: 5 }); // also when I went in on my own before this step
  // smart hints
  const radioOn = !$('radio').classList.contains('hidden');
  if (ui.state.hint && (radioOn || ui.state.tutorial >= 0)) hintShownAt += dt * 1000; // the hint waits (hidden by CSS) while the radio or the tutorial talks
  if (ui.state.hint && performance.now() - hintShownAt > 12_000) ui.set({ hint: null });
  hintAcc += dt; if (hintAcc < 2) return; hintAcc = 0;
  if (ui.state.glow || !hintsOn() || !you || ui.state.hint || ui.state.intro >= 0 || ui.state.tutorial >= 0 || radioOn || panelOpen()) return;
  const L = you.learn;
  const mine = [...base.mods.values()].filter(e => e.p.owner === myName);
  const dark = mine.find(e => MODULE_BY_ID[e.p.type].needsPower && !e.p.powered);
  const ph = env.current;
  const checks: [string, boolean, string][] = [
    ['hearts', you.life === LifeState.Alive && you.hearts <= 2, 'Your hearts are low! Run to the plaza in the middle — it is a safe zone.'],
    ['carry', you.coins >= 40 && Math.hypot(me.x - SHOP_POS.x, me.z - SHOP_POS.z) > 25, `You carry ${you.coins} coins. If you get knocked out you drop them! Put them in the Vault at the Levi Shop.`],
    ['night', !isNight(ph) && isNight(phaseAfter(ph, 25)), 'Night comes in about 25 seconds. Shadow Gloops come out — stay with friends or near your turrets.'],
    ['mission-lab', you.mission.title === 'First Breath' && !L.nodes.includes('oxygen'), 'To build an Oxygen Generator, first research "Making Oxygen" in the Chemistry Lab of the Molly Institute on the plaza.'],
    ['first-lab', L.nodes.length === 0 && you.mission.n > 15, 'Come to the Molly Institute on the plaza (the golden star), pick a lab and research your first topic. Every right answer gives you ⭐ Molly Stars!'],
    ['unpowered', !!dark && !env.isNight, dark ? `Your ${MODULE_BY_ID[dark.p.type].name} has no power — it needs ${MODULE_BY_ID[dark.p.type].watts} W. A Solar Panel gives 900 W to machines within 14 m. Press C: the power planner shows the watts.` : ''],
    ['night-power', !!dark && env.isNight && !mine.some(e => e.p.type === 'battery'), 'At night solar panels sleep. A Battery near a Solar Panel gives 600 W at night (research Electric Power).'],
    ['research', TECH.some(n => !L.nodes.includes(n.id) && n.cost > 0 && L.stars >= n.cost && n.requires.every(r => L.nodes.includes(r))) && !L.research, `You have ${L.stars} ⭐ — enough for a new research in my Lab!`],
    ['super', you.superCharge >= 100, 'Your SUPER is ready — press 1 when bots are near you!'],
    // ✨ new in v2.3–v2.4: help players find them
    ['tune', L.level >= 0 && !!base.tuneNear(me.x, me.z) && !base.tuneNear(me.x, me.z)!.tuned, 'Press E here: I make a task from YOUR base\'s real numbers. Solve it and this machine works 25% better for 30 minutes!'],
    ['geartune', Math.hypot(me.x - SHOP_POS.x, me.z - SHOP_POS.z) < RANGE.shop && (GEAR_TUNABLE as readonly string[]).some(g => you!.arts[g as ArtifactId] && !you!.gearTuned?.[g]), 'Your gear can be tuned too: open the shop (E) and press 🔧 Tune next to your Jet Pack, Boots, Hoverboard or Rover.'],
    ['mk', MK.some(d => L.nodes.includes(TOPIC_NODE[d.topic]) && (L.mk?.[d.topic] ?? 1) < 3 && L.stars >= d.stars[(L.mk?.[d.topic] ?? 1) - 1] && (L.mastery[d.topic] ?? 0) >= d.mastery[(L.mk?.[d.topic] ?? 1) - 1]), 'You have enough ⭐ and know a topic well: buy a Mk II upgrade in my Lab (open the topic) — ALL your buildings of that kind get better!'],
    ['progress', (you.week?.count ?? 0) >= 1 && store.get('seen.progress') !== '1', 'Press P to see your week: Molly Weeks streak (5 right answers a week), goals, and what to practise.'],
    ['toycoach', !ui.state.toyMenu && onToy(me.x, me.z) && [...remotes.values()].some(r => Math.hypot(r.snap[3] - me.x, r.snap[5] - me.z) < 8), 'Stand next to a little astronaut while they play: every time they get it right, YOU get a ⭐ (Cadet Coach).'],
  ];
  for (const [id, cond, text] of checks) if (cond && showHint(id, text)) break;
}

/** Dr. Molly's Lab on the plaza, or one of your own Habitat Domes (labHere.ts: at a dome the nearest thing wins). */
function labDoor() {
  const domes = [...base.mods.values()].filter(e => e.p.type === 'habitat' && e.p.owner === myName).map(e => e.p);
  return labHere(me.x, me.z, domes, !!downedNearby(), () => { // the other things E does here (see interact)
    const rp = repairable(), ids = [rp && you && you.coins + you.vault >= repairCost(rp.p) ? rp.id : undefined, /* cannot pay: the repair does not hide the lab */ base.beaconNear(me.x, me.z, myName)?.id];
    if (!you?.training) { const tn = base.tuneNear(me.x, me.z); ids.push(gymNear() ?? undefined, base.reinforceNear(me.x, me.z)?.id, dishHere() ?? undefined, tn && !tn.tuned ? tn.id : undefined); }
    const out = ids.flatMap(id => { const e = id === undefined ? undefined : base.mods.get(id); return e ? [{ d: edgeDist(e.p, me.x, me.z) }] : []; });
    const rv = roverNearby(); if (rv) { const p = remotes.get(rv)!.av.root.position; out.push({ d: Math.hypot(p.x - me.x, p.z - me.z) - 1.2 }); }
    return out;
  });
}
const labNearby = () => labDoor() !== null;
function openLab() {
  wantTopic = null;
  ui.set({ labOpen: true, node: null, task: null, result: null });
  net?.send({ t: 'study', open: true });
  freeMouse();
  keys.clear();
}
/** 🔬 Learn where you stand: the topic that opens when the server answers that it is calm here (`you.studying`). */
let wantTopic: string | null = null;
function showTopic(id: string) {
  ui.set({ labOpen: true, lab: labOfTech(id)?.id ?? null, node: id, task: null, taskOffer: null, result: null });
  freeMouse();
  keys.clear();
}
/** Open the Institute on one topic (or on the first topic it needs), wherever I am. At the door it opens at once, like E there.
 *  Anywhere else the server decides (not in a fight, no monster near): a "no" comes back as a short red line and no panel opens. */
function learnTopic(target: string) {
  if (!you || panelOpen() || chatOpen) return;
  const id = nextToLearn(target, you.learn.nodes, you.learn.stars, you.learn.research?.node) ?? target;
  net?.send({ t: 'study', open: true });
  if (labNearby()) { wantTopic = null; showTopic(id); } else wantTopic = id;
}
/** 🔒 Build Mode with a locked building selected (a friend who needs help comes first): then the prompt and E are about learning it. */
const lockedPick = () => base.active && !!you && !canBuild(base.selected.id, you.learn.nodes) && !downedNearby();
/** E or a click opens its topic. */
function learnLocked() {
  if (!lockedPick()) return false;
  const n = nodeForModule(base.selected.id); if (!n) return false;
  learnTopic(n.id);
  return true;
}
/** 🏗️ Build Mode on and off, in one place (C, Esc, "Build it now"). `sel` = the palette slot to select. */
let buildLeftAt = -1e9;
/** The palette at once, not on its next 0.2 s turn: that turn counts frames, so a slow computer would show the old choice for seconds. */
function showPalette() { if (base.active && you) base.renderPalette($('palette'), you.coins + you.vault, you.learn.nodes, clanOfName(myName)?.roles?.[myName] === 'engineer'); }
function setBuild(on: boolean, sel = -1) {
  if (on && ui.state.glow) { toast(GO_HOME); return; }
  if (sel >= 0) base.sel = sel;
  if (base.active && !on) buildLeftAt = performance.now();
  if (on && !base.active) toast('Build Mode: aim with the camera, click to build.');
  base.setActive(on);
  document.body.classList.toggle('building', on); $('abilities').classList.toggle('hidden', on); $('palette').classList.toggle('hidden', !on);
  showPalette();
}
/** 🏗️ "Build it now" on the research result: close the Institute and stand in Build Mode with the new building selected. */
ui.buildNow = node => {
  const un = TECH_BY_ID[node]?.unlocks ?? [];
  const keep = base.active && un.includes(base.selected.id); // came from Build Mode with one of them selected: keep that one
  closeLab();
  setBuild(true, keep ? -1 : MODULES.findIndex(m => m.id === un[0]));
};
function roverNearby(): number | null {
  if (me.driving || riding) return null;
  for (const [id, r] of remotes) {
    if (net?.side.far.has(id)) continue; // 🌗 on the other side
    if (!(r.snap[10] & F.Rover)) continue;
    if ([...remotes.values()].some(o => o.snap[13] === id)) continue; // seat taken
    const p = r.av.root.position; if (Math.hypot(p.x - me.x, p.z - me.z) < RANGE.ride) return id;
  }
  return null;
}
function downedNearby(): number | null {
  for (const [id, r] of remotes) {
    if (r.snap[9] !== LifeState.Downed || net?.side.far.has(id)) continue;
    const s = r.ip.last();
    if (s && Math.hypot(s.x - me.x, s.z - me.z) < RANGE.revive) return id;
  }
  return null;
}

/** 🌗 keys of things that stay on the normal side: building, zapping, gadgets, the rover */
const HOME_KEYS = new Set(['KeyC', 'KeyF', 'Digit1', 'KeyR', 'KeyG', 'KeyH', 'KeyX', 'KeyB', 'KeyZ']);
window.addEventListener('keydown', e => {
  if (!inGame) return;
  if (ui.state.intro >= 0) return; // the opening story has its own keys (guide.tsx): no game key works under the comic
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable;
  const tradeOffer = !$('offer').classList.contains('hidden') && !!currentOffer;
  if ((e.code === 'KeyY' || e.code === 'KeyN') && tradeOffer && !typing) { answerOffer(e.code === 'KeyY'); return; } // the card says (Y) and (N): they work over any panel
  // typing inside the Lab / Library panels: only Esc is a game key
  if (uiPanelOpen()) {
    if (ui.state.labPage) { if (e.code === 'Escape') closeLabPage(); return; } // 🚪 a lab page inside the game: its own keys never reach this window
    if (e.code === 'Escape' && (ui.state.toyGame || ui.state.toyAlbum)) { closeToy(); return; }
    if (ui.state.toyGame || ui.state.toyAlbum || ui.state.toyMenu) return;
    if (ui.state.deleteOpen) { if (e.code === 'Escape') closeDelete(); return; }
    if (ui.state.grownupsOpen) { if (e.code === 'Escape') closeGrownUps(); return; }
    if (ui.state.newsOpen) { if (e.code === 'Escape' || e.code === 'Enter') closeNews(); return; }
    if (ui.state.glowOpen) { if (e.code === 'Escape' || e.code === FINDS_KEY) closeFinds(); return; } // 🌗 the page of finds
    if (ui.state.shoreOpen) { if (e.code === 'Escape' || e.code === SHORE_KEY) closeShore(); return; } // 🐚 the Shore page
    if (ui.state.progressOpen) { if (e.code === 'Escape' || (e.code === 'KeyP' && !(e.target as HTMLElement)?.closest?.('input'))) closeProgress(); return; } // 🧸 the toy games use the mouse only
    if (e.code === 'Escape' || (e.code === 'KeyE' && !(e.target as HTMLElement)?.closest?.('input'))) { if (ui.state.rulesOpen || ui.state.journalOpen || ui.state.clanOpen) { if ((e.target as HTMLElement)?.closest?.('input, select') && e.code === 'KeyE') return; ui.set({ rulesOpen: false, journalOpen: false, clanOpen: false }); lock(); } else if (ui.state.libraryOpen) closeLibrary(); else closeLab(); }
    return;
  }
  if (e.code === 'KeyU' && !chatOpen && !panelOpen() && !$('h-shield').classList.contains('hidden')) { net?.send({ t: 'fund', amount: 5 }); return; }
  if (e.code === 'KeyK' && !chatOpen && !panelOpen()) { ui.set({ clanOpen: true }); freeMouse(); return; }
  if (e.code === 'KeyJ' && !chatOpen && !panelOpen()) { ui.set({ journalOpen: true }); freeMouse(); return; }
  if (e.code === 'KeyL' && !chatOpen && !panelOpen()) { ui.set({ libraryOpen: true }); net?.send({ t: 'library' }); freeMouse(); return; }
  if (chatOpen) {
    const k = e.repeat || e.ctrlKey || e.metaKey || e.altKey ? undefined : sayForKey(e.code);
    if (k) { e.preventDefault(); say(k); }
    else if (e.key === 'Escape' || (e.key === 'Enter' && !e.repeat && !(e.target as HTMLElement)?.closest?.('#say button'))) closeSay(); // Enter on a focused phrase presses that button
    return;
  }
  if (e.code === 'Escape' && bigMapOpen()) { toggleBigMap(false); return; }
  if (e.code === 'Escape' && htmlPanelOpen()) { if (!e.repeat && performance.now() - menuAt > 250) closePanels(); return; } // Esc closes the menu, shop, trade and crew panels (not in the same press that opened the menu)
  if (typing) return;
  if (!e.repeat && askKey(e.code)) return; // 🌿 / ⚔️ a yes / no card is open (it waits while another Y / N question is on the screen)
  if (e.code === 'Tab') { e.preventDefault(); renderBoard(); $('board').classList.remove('hidden'); return; }
  if ((e.code === 'KeyY' || e.code === 'KeyN') && !tradeOffer && ui.state.call) { answerCall(e.code === 'KeyY'); return; } // 📻 Molly's call
  if ((e.code === 'KeyY' || e.code === 'KeyN') && !tradeOffer && !panelOpen() && ui.state.glow && you?.glow?.call?.s === 'offer') { answerGlowCall(e.code === 'KeyY'); return; } // 📻 her call on the other side
  if (e.code === 'KeyY' && !tradeOffer && siegeEarly > 0) { net?.send({ t: 'siegeEarly' }); siegeEarly = 0; return; } // ⏩ call the next wave
  if (e.code === 'KeyY') return answerOffer(true);
  if (e.code === 'KeyN') return answerOffer(false);
  if (e.code === 'KeyE') { if (!$('shop').classList.contains('hidden') || crewOpen) closePanels(); else if (!panelOpen() && !(base.active && (e.repeat || learnLocked()))) interact(); return; }
  if (e.code === 'KeyP') { if (panelOpen()) return; openProgress(); freeMouse(); keys.clear(); return; } // 📈 progress and goals
  if (e.code === 'KeyT') { if (!$('trade').classList.contains('hidden')) closePanels(); else if (!panelOpen()) openPanel('trade'); return; }
  if (panelOpen()) return;
  if (e.code === 'Enter' && ui.state.intro < 0 && TUTORIAL[ui.state.tutorial]?.enter) { e.preventDefault(); if (!e.repeat) nextTutorial(); return; } // the mouse is locked in the game: the tutorial goes on with a key
  if (e.code === 'Enter' && ui.state.intro < 0) { openSay(); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) jumpPressed = true; }
  if (ui.state.glow && !e.repeat && HOME_KEYS.has(e.code)) { toast(GO_HOME); return; } // 🌗
  if (!e.repeat) {
    if (e.code === 'KeyC') setBuild(!base.active);
    if (base.active) {
      const dig = /^Digit([0-9])$/.exec(e.code);
      if (dig) base.sel = dig[1] === '0' ? 9 : +dig[1] - 1;
      if (e.code === 'Minus') base.sel = 10;
      if (e.code === 'Equal') base.sel = 11;
      if (e.code === 'BracketLeft') base.sel = 12;
      if (e.code === 'BracketRight') base.sel = 13;
      if (e.code === 'Backslash') base.sel = 14;
      if (e.code === 'Semicolon') base.sel = 15;
      if (e.code === 'Quote') base.sel = 16;
      if (e.code === 'Comma') base.sel = 17;
      if (e.code === 'Period') base.sel = 18;
      if (e.code === 'Slash') { e.preventDefault(); base.sel = 19; }
      if (e.code === 'KeyR') base.rot = (base.rot + 1) % 4;
      showPalette();
      if (e.code === 'Backspace' || e.code === 'Delete') { const id = base.mineNear(myName); if (id) net?.send({ t: 'demolish', id }); else toast('Aim at one of your buildings to remove it.', 'bad'); }
      if (e.code === 'Escape') setBuild(false);
      keys.add(e.code); return;
    }
    if (e.code === LIGHT_KEY && ui.state.glow) setLighter(!ui.state.glowLight); // 🌗
    if (e.code === KIND_KEY && ui.state.glow) turnLight(); // 🌗 plain → flower → warm
    if (e.code === PEEK_KEY && GLOWSIDE) ui.peek(true); // 👁 hold it to look through
    if (e.code === FINDS_KEY && GLOWSIDE) { toggleFinds(); keys.clear(); return; } // 🌗 the page of finds
    if (e.code === PET_KEY) petToggle(); // 🪰 send my fly home / call it
    if (e.code === PET_TRICK_KEY) petTrick(); // 🪰 Moonwalk (level 2)
    if (e.code === PET_BAND_KEY) petBandNext(); // 🪰 next band colour (level 2)
    if (e.code === SHORE_KEY && NEW_LANDS) { toggleShore(); keys.clear(); return; } // 🐚 the Shore page
    if (e.code === 'Digit1') { if ((you?.superCharge ?? 0) >= 100) net?.send({ t: 'super' }); else toast('Super is charging — zap bots to fill it!'); }
    if (e.code === 'KeyF') zap();
    if (e.code === 'KeyZ') { if (riding) net?.send({ t: 'ride', id: 0 }); else if (you?.arts.rover) net?.send({ t: 'ability', a: 'rover' }); else toast('You need a Moon Rover — buy it at the Levi Shop.', 'bad'); }
    if (e.code === 'Space' && riding) net?.send({ t: 'ride', id: 0 });
    if (e.code === 'KeyQ' && me.dash(performance.now() / 1000)) { sfx.dash(); engine.shake(0.12); }
    if (e.code === 'KeyR') ability('freeze');
    if (e.code === 'KeyG') ability('cloak');
    if (e.code === 'KeyH') ability('hover');
    if (e.code === 'KeyX') ability('teleport');
    if (e.code === 'KeyB') battleKey(); // ⚔️ on asks first (peace.ts)
    if (e.code === 'KeyV') { net?.send({ t: 'emote' }); if (e.shiftKey) myAvatar.emote('angry'); } // Shift+V: show an angry face on demand (never automatic)
    if (e.code === 'KeyM') { if (onToy(me.x, me.z)) toast('Toy Moon is small: look around! 🧸'); else toggleBigMap(); } // 🗺️ (the sound switch is in the Esc menu)
    if (e.code === 'KeyI') { const a = aimPoint(); net?.send({ t: 'ping', x: a.x, z: a.z }); } // 📍 ping for my team
    if (e.code === 'KeyO') { objective.off = !objective.off; store.set('objOff', objective.off ? '1' : ''); toast(objective.off ? '🎯 Objective marker hidden (O)' : '🎯 Objective marker on'); }
  }
  keys.add(e.code);
});
window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === PEEK_KEY) ui.peek(false); if (e.code === 'Tab') $('board').classList.add('hidden'); });
window.addEventListener('blur', () => { keys.clear(); ui.peek(false); });
engine.renderer.domElement.addEventListener('mousedown', e => {
  if (!inGame || panelOpen() || ui.state.intro >= 0) return; // no zap under the opening story
  if (document.pointerLockElement !== engine.renderer.domElement) { lock(); return; }
  if (base.active) {
    if (e.button === 0) { if (learnLocked()) { /* 🔒 its topic opens */ } else if (base.target.err) { toast(base.target.err, 'bad'); sfx.err(); } else net?.send({ t: 'build', m: base.selected.id, x: base.target.x, z: base.target.z, rot: base.rot }); }
    return;
  }
  if (e.button === 0) zap();
  if (e.button === 2) ability('freeze');
});
engine.renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== engine.renderer.domElement) return;
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) introEase = 0; // the player took the camera (a tiny jitter does not count)
  me.camYaw -= e.movementX * 0.0025 * sens;
  me.camPitch = Math.max(-0.35, Math.min(1.25, me.camPitch + e.movementY * 0.0022 * sens));
});
window.addEventListener('wheel', e => { if (inGame && !panelOpen()) introEase = 0; if (inGame && !panelOpen()) me.camDist = Math.max(3, Math.min(16, me.camDist + e.deltaY * 0.01)); }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === engine.renderer.domElement;
  // the lock can arrive late (after a panel opened): a locked mouse can't click panel buttons, so let it go
  const byGame = freeing; freeing = false;
  if (locked && (panelOpen() || chatOpen)) { freeMouse(); return; }
  $('crosshair').classList.toggle('hidden', !locked);
  if (!locked && !byGame && inGame && !panelOpen() && !chatOpen) {
    // Esc in Build Mode (the browser takes the key to free the mouse): just leave Build Mode, no PAUSED menu
    if (base.active) { if (document.hasFocus()) setBuild(false); /* another window took the mouse: stay in Build Mode */ } else if (performance.now() - buildLeftAt > 400) { openPanel('menu'); menuAt = performance.now(); }
  }
});

// 🖱️ "Click to look around": the game runs, no panel is open, yet the mouse is free (after Esc, or when the browser refused the lock)
let lookFreeAt = 0;
setInterval(() => {
  const cv = engine.renderer.domElement;
  const free = inGame && !!cv.requestPointerLock && document.pointerLockElement !== cv && !panelOpen() && !chatOpen
    && !ui.state.toyMenu && ui.state.intro < 0 && ui.state.tutorial !== 0 // little astronauts tap; the story has no camera; tutorial step 1 already says "click once"
    && $('reconnect').classList.contains('hidden');
  const now = performance.now();
  if (!free) lookFreeAt = 0; else if (!lookFreeAt) lookFreeAt = now;
  $('lookhint').classList.toggle('hidden', !free || now - lookFreeAt < LOOK_HINT_MS);
}, 250);

// ---------------- minimap ----------------
const MAP = 200;
const mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = MAP;
/** 🎯 places for the objective marker: snowy tops and the inside of each area */
const PEAKS: Pt[] = [], AREAS: (Pt & { b: number })[] = [];
{
  const x = mapBg.getContext('2d')!; const img = x.createImageData(MAP, MAP);
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const wx = -WORLD_HALF + (i / MAP) * WORLD_HALF * 2, wz = -WORLD_HALF + (j / MAP) * WORLD_HALF * 2;
    const h = heightAt(wx, wz), b = biomeAt(wx, wz);
    if (i % 3 === 0 && j % 3 === 0) {
      if (h > 22) PEAKS.push({ x: wx, z: wz });
      else if (b <= 2 && h > 1.6 && Math.hypot(wx, wz) > 40 && biomeAt(wx + 9, wz) === b && biomeAt(wx - 9, wz) === b && biomeAt(wx, wz + 9) === b && biomeAt(wx, wz - 9) === b) AREAS.push({ x: wx, z: wz, b });
    }
    let c = h < -0.3 ? [18, 70, 100] : b === 3 ? [55, 42, 38] : b === 4 ? (h < 0.4 ? [150, 200, 235] : [225, 232, 242]) : h < 1.2 ? [190, 170, 120] : h > 21 ? [225, 230, 240] : b === 1 ? [100, 75, 150] : b === 2 ? [190, 155, 95] : [168, 96, 66];
    if (b === 3 && Math.hypot(wx - VOLCANO.x, wz - VOLCANO.z) < 9) c = [255, 110, 30];
    if (h > 1.2 && h < 21 && b < 3) { const k = 0.75 + Math.min(0.45, h / 35); c = c.map(v => Math.min(255, v * k)); }
    if (h < -0.3) { const k = 1 + Math.max(-0.5, h / 14); c = c.map(v => v * k); }
    c = shoreMapColor(b, h, c); // 🐚 Tide Shore
    const o = (j * MAP + i) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
// 🪐 Nova's map
const novaBg = document.createElement('canvas'); novaBg.width = novaBg.height = MAP;
{
  const x = novaBg.getContext('2d')!; const img = x.createImageData(MAP, MAP);
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const wx = NOVA.x - NOVA.half + (i / MAP) * NOVA.half * 2, wz = NOVA.z - NOVA.half + (j / MAP) * NOVA.half * 2;
    const h = heightAt(wx, wz);
    const c = h < -0.3 ? [60, 20, 70] : h < 0.6 ? [90, 42, 42] : h > 9 ? [224, 160, 184] : [180, 87 + Math.min(40, h * 4), 58];
    const o = (j * MAP + i) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
// 🌗 the map of the other side: no sea, violet land
const glowBg = document.createElement('canvas'); glowBg.width = glowBg.height = MAP;
if (GLOWSIDE) {
  const x = glowBg.getContext('2d')!; const img = x.createImageData(MAP, MAP);
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const c = glowMapColor(heightAt(-WORLD_HALF + (i / MAP) * WORLD_HALF * 2, -WORLD_HALF + (j / MAP) * WORLD_HALF * 2)), o = (j * MAP + i) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
function mapStones() { // ◎ the flip stones
  if (GLOWSIDE) for (const st of FLIP_STONES) {
    const [x, y] = toMap(st.x, st.z);
    mm.fillStyle = '#4ff0dc'; mm.strokeStyle = '#141a30'; mm.lineWidth = 1.5; mm.beginPath(); mm.arc(x, y, 4, 0, 7); mm.fill(); mm.stroke();
  }
}
function mapPeople() {
  for (const [id, r] of remotes) {
    if (r.snap[10] & F.Invisible) continue;
    const [x, y] = toMap(r.av.root.position.x, r.av.root.position.z);
    mm.globalAlpha = net?.side.far.has(id) ? 0.5 : 1; // 🌗 a friend on the other side
    mm.fillStyle = hex(r.snap[2]); mm.strokeStyle = r.snap[10] & F.Battle ? '#ff4f6a' : '#fff'; mm.lineWidth = 1.5;
    mm.beginPath(); mm.arc(x, y, 4, 0, 7); mm.fill(); mm.stroke();
  }
  mm.globalAlpha = 1;
}
function mapMe() {
  const [px, py] = toMap(me.x, me.z);
  mm.translate(px, py); mm.rotate(Math.PI - me.camYaw);
  mm.fillStyle = '#fff'; mm.beginPath(); mm.moveTo(0, -7); mm.lineTo(5, 5); mm.lineTo(0, 2); mm.lineTo(-5, 5); mm.closePath(); mm.fill();
  mm.restore();
}
/** 🌗 The map of the other side: land, the plaza (home), the stones, people. Nothing of the normal side. */
function drawGlowMap() {
  mm.drawImage(glowBg, 0, 0);
  const [cx, cz] = toMap(0, 0);
  mm.strokeStyle = '#ffd98a'; mm.lineWidth = 2; mm.beginPath(); mm.arc(cx, cz, 7, 0, 7); mm.stroke();
  for (const p of GLOW_PLACES) { // the six places: a lilac diamond, gold when both pearls are found
    const [x, y] = toMap(PLACES[p].x, PLACES[p].z);
    mm.fillStyle = foundAt(you?.glow, p) === 2 ? '#ffd98a' : '#d9b8ff'; mm.strokeStyle = '#141a30'; mm.lineWidth = 1.5; mm.beginPath(); mm.moveTo(x, y - 6); mm.lineTo(x + 5, y); mm.lineTo(x, y + 6); mm.lineTo(x - 5, y); mm.closePath(); mm.fill(); mm.stroke();
  }
  mapStones(); mapPeople(); mapMe();
  $('h-clock').textContent = `🌗 ${GLOW_NAME} · ${remotes.size + 1} online`;
}
let mm = $<HTMLCanvasElement>('minimap').getContext('2d')!;
/** World → minimap pixels, for the planet I am on. */
const toMap = (x: number, z: number) => onNova(me.x)
  ? [((x - NOVA.x + NOVA.half) / (NOVA.half * 2)) * MAP, ((z - NOVA.z + NOVA.half) / (NOVA.half * 2)) * MAP]
  : [((x + WORLD_HALF) / (WORLD_HALF * 2)) * MAP, ((z + WORLD_HALF) / (WORLD_HALF * 2)) * MAP];
/** 🏗️ Warcraft-style card of the building I look at: its real numbers, why it (doesn't) work, how knowledge improves it. */
let bcardHtml = '';
function renderBuildingCard() {
  const el = $('bcard');
  const sel = !ui.state.glow && !base.active && !panelOpen() && me.life === LifeState.Alive && ui.state.intro < 0 && !onToy(me.x, me.z) ? base.selectNear(me.x, me.z, me.camYaw) : null;
  if (!sel) { if (bcardHtml) { el.classList.add('hidden'); bcardHtml = ''; } return; }
  const mineTeam = base.teamOf(sel.p.owner) === base.teamOf(myName);
  const p = { ...sel.p, tunedUntil: sel.tuned ? Date.now() + 1e9 : 0 };
  const c = buildingCard(p, mineTeam ? base.teamMods(sel.p.owner) : [], env.isNight, mineTeam);
  const clan = clanOfName(sel.p.owner);
  const who = sel.p.owner === myName ? 'yours' : `${clan ? `[${clan.tag}] ` : ''}${sel.p.owner}`;
  const pct = Math.max(0, Math.min(100, sel.hp));
  const html = `<div class="bh"><span class="ic">${c.icon}</span><b>${esc(c.name)}</b>${c.mk > 1 ? `<span class="mk">Mk ${c.mk === 2 ? 'II' : 'III'}</span>` : ''}<small>${esc(who)}</small></div>`
    + `<div class="hp"><i style="width:${pct}%;background:${pct > 60 ? '#5cff9d' : pct > 25 ? '#ffd23a' : '#ff4f6a'}"></i><span>${c.hp} / ${c.maxHp} HP</span></div>`
    + c.lines.map(l => `<div class="ln ${l.tone}">${esc(l.text)}</div>`).join('');
  if (html !== bcardHtml) { el.innerHTML = html; bcardHtml = html; }
  el.classList.remove('hidden');
}
/** 🎯 What should I do right now? (danger first, then the story mission) */
/** 🚀 my team's Colony Ship is landing here */
let shipAt: (Pt & { until: number }) | null = null;
function pickTarget() {
  if (ui.state.glow) return null; // 🌗 the missions are at home
  const now = performance.now(), ev = you?.mission.ev;
  const planet = onToy(me.x, me.z) ? 2 : onNova(me.x) ? 1 : 0;
  const alarm = alarms.filter(a => a.until > now).at(-1) ?? null;
  const meteor = meteorTarget && meteorTarget.until > now ? meteorTarget : null;
  let boss: Pt | null = null;
  const bl: (Pt & { kind: number })[] = [];
  for (const b of bots.values()) if (b.snap[8]) {
    const p = b.view.root.position;
    if (b.snap[1] === BotKind.Overlord) boss = { x: p.x, z: p.z }; else bl.push({ x: p.x, z: p.z, kind: b.snap[1] });
  }
  const chests: Pt[] = [], crystals: Pt[] = [];
  if (ev === 'chest' || ev === 'crystal' || ev === 'magma_crystal' || ev === 'ice_crystal') for (const it of items.values()) { if (it.kind === ItemKind.Chest) chests.push(it); else if (it.kind === ItemKind.Crystal) crystals.push(it); }
  const players: Pt[] = [];
  if (ev === 'highfive') {
    for (const r of remotes.values()) if (!(r.snap[10] & F.Invisible)) players.push({ x: r.av.root.position.x, z: r.av.root.position.z });
    for (const n of npcs.values()) if (n.snap[10] && you && !isHostile(n.snap[1], you.friends[n.snap[1]], env.isNight)) players.push({ x: n.av.root.position.x, z: n.av.root.position.z }); // crew astronauts high-five too
  }
  const open = ev === 'upgrade' && you ? Object.entries(you.arts).filter(([, lv]) => lv! < MAX_LEVEL) : []; // my gadgets that can still go up
  const needLab = open.length > 0 && open.every(([id, lv]) => !!gearBlocker(id as ArtifactId, lv! + 1, you!.learn.nodes, you!.learn.mastery, t => t));
  const coinList: Pt[] = [];
  if (ev === 'coin' && you && isNewbie(you)) for (const it of items.values()) if (it.kind === ItemKind.Coin && biomeAt(it.x, it.z) <= 2) coinList.push(it);
  const guide = ui.state.tutorial === 3 ? 'shop' : ui.state.tutorial === 4 ? 'lab' : null;
  const bag = you?.bag && me.life === LifeState.Alive && (onNova(you.bag.x) ? 1 : 0) === planet ? { ...you.bag, fresh: bagFresh(you.bag) } : null; // 👜 my lost coins wait here
  return pickObjective({ me, planet, ev, guide, site: ev === 'build_solar' && planet === 0 ? siteNow() : null, bag, peace: !!you?.peace, ship: shipAt && shipAt.until > now ? shipAt : null, newScout: !!you && isNewScout({ i: you.mission.n - 1 }), coins: coinList, needLab, seen: you?.mission.seen, siege: siegeAt, alarm, meteor, boss, bots: bl, chests, crystals, camps, players, peaks: PEAKS, biomes: AREAS, biomeNames: BIOME_NAMES, shore: you && !isNewbie(you) ? shoreInvite(!!you.shore?.visited) : null });
}
/** ☀️ where the first Solar Panel can stand: looked up once a second */
let site: { at: number; p: Pt | null } = { at: -1e9, p: null };
function siteNow(): Pt | null {
  if (performance.now() - site.at > 1000) site = { at: performance.now(), p: buildSpot(me, [...base.mods.values()].map(e => e.p), camps) };
  return site.p;
}
/** 👜 when I first saw this bag (a new place = a new bag) */
let bagSeen = { key: '', at: 0 };
function bagFresh(b: Pt): boolean {
  const key = `${b.x},${b.z}`;
  if (bagSeen.key !== key) bagSeen = { key, at: performance.now() };
  return performance.now() - bagSeen.at < BAG_FRESH * 1000;
}
/** 🏠 the middle of my base on the planet I am on */
let myBase: Pt | null = null;
/** 🗺️ the names on the big map */
function mapSpots(): MapSpot[] {
  const at = (x: number, z: number, icon: string, name: string, mine = false): MapSpot => { const [px, py] = toMap(x, z); return { x: px, y: py, icon, name, mine }; };
  if (ui.state.glow) return [at(0, 0, '🏠', 'Plaza', true), ...FLIP_STONES.map(st => at(st.x, st.z, '🌗', st.name)), ...GLOW_PLACES.map(p => at(PLACES[p].x, PLACES[p].z, foundAt(you?.glow, p) === 2 ? '✅' : '🔎', PLACE_TEXT[p].name))]; // the other side
  const out = onNova(me.x) ? [at(NOVA.x, NOVA.z, '🚀', 'Spaceport')] : [at(SHOP_POS.x, SHOP_POS.z, '🛒', 'Plaza'), at(VOLCANO.x, VOLCANO.z, '🌋', 'Volcano'), at(ICE.x, ICE.z, '❄️', 'Ice Caves'),
    ...camps.map((c, i) => at(c.x, c.z, '⛺', CREWS[i].name))];
  for (const d of DEPOSITS) if (onNova(d.x) === onNova(me.x)) out.push(at(d.x, d.z, d.kind === 'ore' ? '⛏️' : '🧊', ''));
  if (you?.bag && onNova(you.bag.x) === onNova(me.x)) out.push(at(you.bag.x, you.bag.z, '👜', 'Your coins', true));
  if (myBase) out.push(at(myBase.x, myBase.z, '🏠', 'My base', true));
  return out;
}
function drawMaps() {
  myBase = baseCentre([...base.mods.values()].filter(e => e.p.owner === myName && onNova(e.p.x) === onNova(me.x)).map(e => e.p));
  drawMinimap();
  if (!bigMapOpen()) return;
  if (onToy(me.x, me.z) || panelOpen()) { toggleBigMap(false); return; }
  const small = mm;
  drawBigMap(MAP, c => { mm = c; try { drawMinimap(); } finally { mm = small; } }, mapSpots());
}
function drawMinimap() {
  mm.save(); mm.clearRect(0, 0, MAP, MAP);
  mm.beginPath(); if (bigMapOpen() && mm.canvas.id !== 'minimap') mm.rect(0, 0, MAP, MAP); else mm.arc(MAP / 2, MAP / 2, MAP / 2, 0, Math.PI * 2); mm.clip();
  if (ui.state.glow) return drawGlowMap();
  const nova = onNova(me.x);
  mm.drawImage(nova ? novaBg : mapBg, 0, 0);
  if (!nova) mm.drawImage(land.mapLayer(MAP), 0, 0);
  if (env.dayFactor < 0.9) { mm.fillStyle = `rgba(5,10,30,${(1 - env.dayFactor) * 0.45})`; mm.fillRect(0, 0, MAP, MAP); }
  if (!nova) {
    const [cx, cz] = toMap(0, 0);
    mm.strokeStyle = 'rgba(92,255,157,0.6)'; mm.lineWidth = 1; mm.beginPath(); mm.arc(cx, cz, (SAFE_RADIUS / (WORLD_HALF * 2)) * MAP, 0, 7); mm.stroke();
    const [sx, sz] = toMap(SHOP_POS.x, SHOP_POS.z);
    mm.fillStyle = '#38e0ff'; mm.fillRect(sx - 3, sz - 3, 6, 6);
  } else {
    const [px, pz] = toMap(NOVA.x, NOVA.z);
    mm.strokeStyle = 'rgba(56,224,255,0.8)'; mm.lineWidth = 1.5; mm.beginPath(); mm.arc(px, pz, (NOVA.portR / (NOVA.half * 2)) * MAP, 0, 7); mm.stroke();
  }
  for (const it of items.values()) if (it.kind !== ItemKind.Coin) {
    const [x, y] = toMap(it.x, it.z);
    mm.fillStyle = it.kind === ItemKind.Chest ? '#ffc94a' : it.kind === ItemKind.Diamond ? '#9ff6ff' : it.kind === ItemKind.Bag ? '#b48cff' : '#ff5fd8';
    const r = it.kind === ItemKind.Diamond || it.kind === ItemKind.Bag ? 3 : 1.6;
    mm.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const b of bots.values()) if (b.snap[8]) {
    const [x, y] = toMap(b.view.root.position.x, b.view.root.position.z);
    const k = b.snap[1];
    mm.fillStyle = k === BotKind.Overlord ? '#ff2a10' : k === BotKind.Mite || k === BotKind.Queen ? '#c8ff3a' : k === BotKind.Brute ? '#b48cff' : k === BotKind.Rocko || k === BotKind.Yeti ? '#ff9040' : k === BotKind.Shadow ? '#c04fff' : '#ff4f6a';
    mm.beginPath(); mm.arc(x, y, k === BotKind.Overlord ? 6 : k === BotKind.Queen ? 5 : k === BotKind.Rocko || k === BotKind.Yeti || k === BotKind.Brute ? 3 : 2, 0, 7); mm.fill();
  }
  for (const d of DEPOSITS) { // ⛏️ deposits
    const [x, y] = toMap(d.x, d.z);
    mm.fillStyle = d.kind === 'ore' ? '#ff9a3a' : '#7fe0ff'; mm.fillRect(x - 2.5, y - 2.5, 5, 5);
  }
  for (const p of pings) if (p.until > performance.now()) { // 📍 team pings
    const [x, y] = toMap(p.x, p.z), k = ((performance.now() / 700) % 1);
    mm.strokeStyle = p.danger ? '#ff4f6a' : hex(p.color); mm.lineWidth = 2.5;
    mm.globalAlpha = 1 - k; mm.beginPath(); mm.arc(x, y, 4 + k * 14, 0, 7); mm.stroke(); mm.globalAlpha = 1;
    mm.fillStyle = mm.strokeStyle; mm.beginPath(); mm.arc(x, y, 3, 0, 7); mm.fill();
  }
  if (siegeNext) { // 🔭 where the next wave comes from
    const [x, y] = toMap(siegeNext.x, siegeNext.z);
    mm.fillStyle = 'rgba(200,255,58,0.85)'; mm.font = 'bold 12px sans-serif'; mm.textAlign = 'center'; mm.textBaseline = 'middle'; mm.fillText('▼', x, y);
  }
  if (siegeAt) { // ☠️ the base under siege
    const [x, y] = toMap(siegeAt.x, siegeAt.z);
    mm.strokeStyle = '#c8ff3a'; mm.lineWidth = 2.5; mm.beginPath(); mm.arc(x, y, 9 + Math.sin(performance.now() / 200) * 3, 0, 7); mm.stroke();
  }
  for (const a of alarms) if (a.until > performance.now()) { // base under attack
    const [x, y] = toMap(a.x, a.z);
    mm.strokeStyle = '#ff2a4a'; mm.lineWidth = 2.5; mm.beginPath(); mm.arc(x, y, 6 + Math.sin(performance.now() / 120) * 3, 0, 7); mm.stroke();
  }
  if (meteorTarget && meteorTarget.until > performance.now()) {
    const [x, y] = toMap(meteorTarget.x, meteorTarget.z);
    mm.strokeStyle = '#ff7a2a'; mm.lineWidth = 2; mm.beginPath(); mm.arc(x, y, 5 + Math.sin(performance.now() / 150) * 2, 0, 7); mm.stroke();
  }
  for (const e of base.mods.values()) { const [x, y] = toMap(e.p.x, e.p.z); mm.fillStyle = e.p.owner === myName ? '#38e0ff' : '#c9ced8'; mm.fillRect(x - 1.5, y - 1.5, 3, 3); }
  if (myBase) { // 🏠 my base: a little house, so nobody loses it
    const [x, y] = toMap(myBase.x, myBase.z);
    mm.fillStyle = '#38e0ff'; mm.strokeStyle = '#00131c'; mm.lineWidth = 1.5; mm.beginPath(); mm.moveTo(x, y - 8); mm.lineTo(x + 7, y - 1); mm.lineTo(x + 4.5, y - 1); mm.lineTo(x + 4.5, y + 5); mm.lineTo(x - 4.5, y + 5); mm.lineTo(x - 4.5, y - 1); mm.lineTo(x - 7, y - 1); mm.closePath(); mm.stroke(); mm.fill();
  }
  camps.forEach((c, i) => { const [x, y] = toMap(c.x, c.z); mm.fillStyle = hex(CREWS[i].color); mm.fillRect(x - 3.5, y - 3.5, 7, 7); mm.strokeStyle = '#000'; mm.lineWidth = 1; mm.strokeRect(x - 3.5, y - 3.5, 7, 7); });
  for (const n of npcs.values()) {
    if (!n.snap[10]) continue;
    const [x, y] = toMap(n.av.root.position.x, n.av.root.position.z);
    mm.fillStyle = hex(CREWS[n.snap[1]].color); mm.beginPath(); mm.arc(x, y, 2.6, 0, 7); mm.fill();
  }
  mapPeople();
  if (!nova) mapStones();
  if (you?.bag && me.life === LifeState.Alive && onNova(you.bag.x) === nova) { // 👜 my own lost coins: a gold ring, also while the marker shows something else
    const [x, y] = toMap(you.bag.x, you.bag.z);
    mm.strokeStyle = '#ffd23a'; mm.lineWidth = 2; mm.beginPath(); mm.arc(x, y, 6, 0, 7); mm.stroke(); mm.fillStyle = '#ffd23a'; mm.fillRect(x - 2.5, y - 2.5, 5, 5);
  }
  if (!nova) world.shore?.drawMap(mm, toMap, you?.shore); // 🐚 the island sparkles until the first visit
  const ot = objective.target;
  if (ot && !objective.off) { // 🎯 the objective, clamped to the map edge
    let [x, y] = toMap(ot.x, ot.z); const dx = x - MAP / 2, dy = y - MAP / 2, r = Math.hypot(dx, dy);
    if (r > MAP / 2 - 8) { x = MAP / 2 + dx / r * (MAP / 2 - 8); y = MAP / 2 + dy / r * (MAP / 2 - 8); }
    const c = '#' + ot.color.toString(16).padStart(6, '0'), s = 6 + Math.sin(performance.now() / 180) * 1.2;
    mm.fillStyle = c; mm.strokeStyle = '#000'; mm.lineWidth = 1.5;
    mm.beginPath(); mm.moveTo(x, y - s); mm.lineTo(x + s, y); mm.lineTo(x, y + s); mm.lineTo(x - s, y); mm.closePath(); mm.fill(); mm.stroke();
  }
  mapMe();
  const h = Math.floor((6 + env.current * 24) % 24);
  const w = env.weather === Weather.Storm ? '⛈' : env.weather === Weather.Rain ? '🌧' : env.dayFactor > 0.3 ? '☀️' : '🌙';
  $('h-clock').textContent = `${w} ${String(h).padStart(2, '0')}:00 · ${remotes.size + 1} online`;
}

// ---------------- main loop ----------------
const timer = new THREE.Timer();
const camPos = new THREE.Vector3(30, 20, 30);
const focus = new THREE.Vector3();
let lastHurtAt = -99, moodAcc = 0;
let inputAcc = 0, mapAcc = 0, uiAcc = 0, fpsAcc = 0, fpsFrames = 0, slowWarned = false, dustAcc = 0;

/** VS-07: build the Institute room once, in the background (its random numbers must not shift the page's stream). */
function loadInterior() {
  if (interior || interiorLoading) return;
  interiorLoading = true;
  void import('./instituteInterior').then(async m => {
    const built = quietRandom(() => m.buildInstituteInterior(engine.scene.environment)); // the world's environment map is created once in Engine and never reassigned
    const sh = new URLSearchParams(location.search).get('shot'); if (sh && sh in m.SHOTS) built.setShot(sh as import('./instituteInterior').ShotName);
    try { await engine.renderer.compileAsync(built.scene, built.camera); } catch { /* compile on first draw instead */ }
    interior = built;
    if (perfHud) perfTargets.push({ renderer: engine.renderer, scene: built.scene });
  }).catch(e => { console.error('Institute interior failed to load; the hub stays over the plaza', e); setTimeout(() => { interiorLoading = false; }, 10_000); });
}
let lensWas = false;
/** 🌗 the room and the plaza never swap in one hard cut: a short soft fade covers the change */
let lastView = '';
function fadeView(view: string) {
  if (view === lastView) return;
  const first = !lastView; lastView = view;
  if (first || !inGame) return;
  const el = $('viewfade'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  el.classList.remove('hidden');
}

function frame(ts?: number) {
  const W = window as any;
  if (TEST_MODE && W.__pause) { if (W.__steps > 0) W.__steps--; else { requestAnimationFrame(frame); return; } }
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  const t = timer.getElapsed();
  if (ui.state.labPage && inGame) { fx.update(dt); requestAnimationFrame(frame); return; } // 🚪 a lab page covers the whole game: give it the whole computer (effects still fade, or they would pile up)
  world.update(t, dt);
  if (glowView) {
    glowView.lighter = ui.state.glowLight;
    const peekOk = peekHere();
    glowView.update(t, dt, engine.camera, world.water, env.dayFactor, me, peekOk);
    if (glowView.lens.open !== lensWas) { lensWas = glowView.lens.open; if (lensWas) sfx.peek(); }
    const eye = peekOk ? glowView.lens.open : null; if (eye !== ui.state.glowPeek) ui.set({ glowPeek: eye });
    world.lava.visible = glowView.wave.k < 0.5;
    const there = ui.state.glow && inGame;
    const pearl = glowView.places.update(t, dt, glowView.wave.k > 0, glowView.lens.a > 0 && nearAnyPlace(me.x, me.z), there ? Object.assign(glowHero, { x: me.x, z: me.z, ground: me.onGround, speed: Math.hypot(me.vx, me.vz) }) : null, you?.glow?.pearls ?? []);
    glowView.kind = ui.state.glowKind;
    if (there && !panelOpen()) lifeStep(dt);
    glowView.life.update(t, glowView.wave.k > 0, glowView.lens.a > 0 && nearAnyPlace(me.x, me.z), glowView.flower, glowView.warmth);
    if (pearlSender.offer(pearl, performance.now())) net?.send({ t: 'pearl', i: pearl });
    const near = there ? placeAt(me.x, me.z, ui.state.glowPlace ? PLACE_NEAR + 2 : PLACE_NEAR) : null; // 2 m more to leave than to come: the card never flickers
    if (near !== ui.state.glowPlace) ui.set({ glowPlace: near });
  }

  if (inGame) {
    me.hover = !!(myFlags & F.Hover);
    let thrust = false;
    if (chatOpen && panelOpen()) hideSay(); // another panel took over
    const drv = riding ? remotes.get(riding) : undefined;
    if (riding && drv) {
      const p = drv.av.root.position, yw = drv.av.root.rotation.y;
      me.x = p.x - Math.sin(yw) * 1.0; me.z = p.z - Math.cos(yw) * 1.0; me.y = p.y; me.yaw = yw; me.anim = Anim.Ride; me.vx = me.vz = me.vy = 0;
      jumpPressed = false;
    } else thrust = me.update(dt, chatOpen || panelOpen() || ui.state.intro >= 0 ? new Set() : keys, jumpPressed);
    if (ui.state.glow && !riding) { const o = outOfPlaces(me.x, me.z, 0.5, me.y - heightAt(me.x, me.z)), dx = o.x - me.x, dz = o.z - me.z, k = Math.min(1, 0.4 / Math.max(0.4, Math.hypot(dx, dz))); me.x += dx * k; me.z += dz * k; } // 🌗 the solid things of the six places (who comes down on one slides off, never jumps)
    jumpPressed = false;
    if (thrust) for (let i = 0; i < 2; i++) fx.trail(me.x - Math.sin(me.yaw) * 0.45, me.y + 1.1, me.z - Math.cos(me.yaw) * 0.45, i ? 0xff8a3a : 0xffe07a, 0.5);
    if (me.dashT > 0) for (let i = 0; i < 3; i++) fx.trail(me.x + (Math.random() - 0.5) * 0.6, me.y + 0.4 + Math.random() * 1.4, me.z + (Math.random() - 0.5) * 0.6, 0x38e0ff, 0.45);
    if (me.hover && Math.random() < 0.6) fx.trail(me.x + (Math.random() - 0.5) * 0.4, me.y + 0.05, me.z + (Math.random() - 0.5) * 0.4, 0x38e0ff, 0.35);
    const hs = Math.hypot(me.vx, me.vz);
    dustAcc += dt;
    if (me.onGround && !me.hover && hs > 9 && dustAcc > 0.09) { dustAcc = 0; fx.dust(me.x, me.y, me.z, 2); }
    if (me.tookOff) { me.tookOff = false; mySquash.bump(-0.16, isCalm()); fx.dust(me.x, me.y, me.z, 4); }
    if (me.landed > 0) { mySquash.bump(0.12 + me.landed * 0.2, isCalm()); fx.dust(me.x, me.y, me.z, Math.round(6 + me.landed * 14)); engine.shake(me.landed * 0.25); me.landed = 0; }
    myAvatar.root.position.set(me.x, me.y, me.z);
    mySquash.step(dt); myAvatar.root.scale.set(mySquash.sxz, mySquash.sy, mySquash.sxz);
    myAvatar.root.rotation.y = me.yaw;
    myAvatar.setGear(me.hover, !!(myFlags & F.Pet), me.frozen > 0 || !!(myFlags & F.Frozen));
    myAvatar.setRover(me.driving);
    if (me.driving && Math.abs(me.carSpeed) > 6 && me.onGround && Math.random() < 0.5) fx.dust(me.x - Math.sin(me.yaw) * 1.4, me.y, me.z - Math.cos(me.yaw) * 1.4, 1);
    const bio = biomeAt(me.x, me.z);
    fx.ambient(me.x, me.y, me.z, ui.state.glow ? 1 : 1 - env.dayFactor, dt, ui.state.glow ? 0 : bio);
    if (bio !== lastBiome && !ui.state.glow && heightAt(me.x, me.z) > 0.1) {
      if (lastBiome >= 0) {
        if (bio === 3 || bio === 4) { toast(`${bio === 3 ? '🌋' : '❄️'} DANGER ZONE: ${BIOME_NAMES[bio]} — monsters hunt in PACKS! Coins ×3, a whole pack = a bag of coins. Bring friends!`, 'bad'); sfx.alarm(); }
        else toast(`📍 ${BIOME_NAMES[bio]}`);
      }
      lastBiome = bio;
    }
    if (!ui.state.glow && Math.hypot(me.x - VOLCANO.x, me.z - VOLCANO.z) < 260 && Math.random() < 0.6) fx.parts.emit(VOLCANO.x + (Math.random() - 0.5) * 8, LAVA_Y + 2 + Math.random() * 4, VOLCANO.z + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 1.5, 4 + Math.random() * 3, (Math.random() - 0.5) * 1.5, new THREE.Color(Math.random() < 0.3 ? 0xff5a10 : 0x222222).multiplyScalar(Math.random() < 0.3 ? 1 : 0.35), 5, 3.5, -0.3, 0.2);
    myAvatar.setGhost(cloakEnds > performance.now());
    myHold = Math.max(0, myHold - dt);
    myAvatar.animate(me.anim, t, myHold > 0 ? 0 : dt, hs, me.zapT, me.emoteT, me.turn);
    flyPets.track(myId, me.x, me.y, me.z, me.yaw, Math.hypot(me.vx, me.vy, me.vz));
    if (!ui.state.glow) world.shore?.update(t, dt, me, you?.shore, shoreSend); // 🐚 the shore animals look at MY hero only
    (($('h-fuel').firstElementChild) as HTMLElement).style.width = `${me.fuel * 100}%`;

    inputAcc += dt;
    if (inputAcc >= 1 / INPUT_HZ) { inputAcc = 0; net?.send({ t: 'in', x: me.x, y: me.y, z: me.z, yaw: me.yaw, anim: me.anim }); }

    if (introEase === 1 && ui.state.intro < 0) { introWait += dt; if (introWait > 6) introEase = 2; } // standing still: after 6 s the view eases in and the tutorial card shows
    if (introEase === 1 && Math.hypot(me.vx, me.vz) > 0.5) introEase = 2;
    if (introEase === 2) {
      const k = 1 - Math.exp(-dt * 3);
      me.camDist += (CAM_DEFAULT.dist - me.camDist) * k; me.camPitch += (CAM_DEFAULT.pitch - me.camPitch) * k;
      if (Math.abs(me.camDist - CAM_DEFAULT.dist) < 0.05) { me.camDist = CAM_DEFAULT.dist; me.camPitch = CAM_DEFAULT.pitch; introEase = 0; }
    }
    // camera: smooth follow, FOV kick when fast
    const target = new THREE.Vector3(me.x, me.y + 1.65, me.z);
    shopView.value.copy(target);
    const cp = Math.cos(me.camPitch);
    const camD = cameraDistance(me.x, target.y, me.z, me.camYaw, me.camPitch, me.camDist, dt, base.mods); // first-hour C1: nothing solid between the camera and the hero (camera.ts)
    const want = new THREE.Vector3(
      target.x - Math.sin(me.camYaw) * cp * camD,
      target.y + Math.sin(me.camPitch) * camD,
      target.z - Math.cos(me.camYaw) * cp * camD);
    want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.6, ui.state.glow ? -99 : 0.5); // 🌗 the seabed is ground there
    camPos.lerp(want, 1 - Math.exp(-dt * 16));
    engine.camera.position.copy(camPos);
    const liftWant = introEase ? INTRO_CAM.lift * Math.max(0, Math.min(1, (me.camDist - CAM_DEFAULT.dist) / (INTRO_CAM.dist - CAM_DEFAULT.dist))) : 0; // 5A: aim a little up while the intro view is on
    introLift += (liftWant - introLift) * (1 - Math.exp(-dt * 6));
    if (introEase === 1 !== document.body.classList.contains('intro-cam')) document.body.classList.toggle('intro-cam', introEase === 1); // the tutorial card waits until the first step
    engine.camera.lookAt(target.x + Math.sin(me.camYaw) * 2, target.y + 0.35 + introLift, target.z + Math.cos(me.camYaw) * 2);
    const fovWant = engine.baseFov + Math.min(16, Math.max(0, Math.hypot(me.vx + me.kx, me.vz + me.kz) - 8) * 1.1);
    engine.camera.fov += (fovWant - engine.camera.fov) * Math.min(1, dt * 4);
    engine.camera.updateProjectionMatrix();
    focus.set(me.x, me.y, me.z);
    if (ui.state.intro >= 0) introCamera(dt);
    else if (introPanel >= 0) { introPanel = -1; if (!panelOpen()) lock(); } // the story is over: the mouse turns the camera now
    if (introSpace && (ui.state.intro < 0 || ui.state.intro >= SPACE_PANELS)) { introSpace.dispose(); introSpace = null; }
    if (ui.state.intro >= 0) { /* the tutorial waits */ }
    else if (tutorialPending && you) { tutorialPending = false; if (you.mission.n <= 1) startTutorial(); } // a known player on another computer: they did all this already
    guideTick(dt);

    if (stoneHere() !== ui.state.atStone) ui.set({ atStone: stoneHere() });
    const nearShop = !ui.state.glow && Math.hypot(me.x - SHOP_POS.x, me.z - SHOP_POS.z) < RANGE.shop;
    if (me.life === LifeState.Alive && !riding && !panelOpen() && !base.active && !ui.state.toyMenu && !ui.state.glow) toyRing();
    const dn = downedNearby();
    const prompt = $('prompt');
    { const st = stepEPrompt(ePrompt, !panelOpen() && !ui.state.glow && !nearShop && !toyHere() && labNearby(), dt); prompt.classList.toggle('hard', st === 'hard'); }
    // the same order as interact(): the prompt must name what E really does here
    if (ui.state.glow) prompt.classList.add('hidden'); // 🌗 the big "Go home" button names the key
    else if (!panelOpen() && lockedPick()) { prompt.textContent = `E — 🔬 LEARN HOW TO BUILD: ${base.selected.name.toUpperCase()}`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && toyHere()) { const t = toyHere()!; prompt.textContent = t.kind === 'go' ? 'E — 🧸 GO TO TOY MOON (a playground for little astronauts)' : t.kind === 'home' ? 'E — 🏠 BACK TO THE PLAZA' : (() => { const g = TOY_GAMES.find(x => t.kind === 'game' && x.id === t.game)!; return `E — PLAY ${g.icon} ${g.name.toUpperCase()}`; })(); prompt.classList.remove('hidden'); }
    else if (nearShop && !panelOpen()) { prompt.textContent = 'E — LEVI SHOP & VAULT'; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && labNearby()) { showLabPrompt(prompt); }
    else if (dn) { prompt.textContent = `E — REVIVE ${remotes.get(dn)!.snap[1].toUpperCase()}`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && roverNearby()) { prompt.textContent = `E — JUMP INTO ${remotes.get(roverNearby()!)!.snap[1].toUpperCase()}'S ROVER`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && stoneHere()) prompt.classList.add('hidden'); // ◎ the stone's own button names the key (ui/glowside.tsx)
    else if (!panelOpen() && shipNear(me)) { prompt.textContent = SHIP_PROMPT; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && repairable()) { const rp = repairable()!; const eng = clanOfName(myName)?.roles?.[myName] === 'engineer'; prompt.textContent = `E — REPAIR ${MODULE_BY_ID[rp.p.type].name.toUpperCase()} (${eng ? Math.ceil(repairCost(rp.p) / 2) : repairCost(rp.p)} LEVI${eng ? ' 🔧' : ''})`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && base.beaconNear(me.x, me.z, myName)) { prompt.textContent = `E — MOVE ${base.beaconNear(me.x, me.z, myName)!.store} COINS FROM THE BEACON TO YOUR VAULT`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && you?.training) { prompt.textContent = `🏃 TRAINING… ${you.training} s — stay next to the Gym`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && gymNear()) { prompt.textContent = 'E — TRAIN AT THE GYM (15 s → run 15% faster for 10 min)'; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && flyHere()) { prompt.textContent = flyHere() === 'home' ? 'E — 🚀 FLY HOME TO LEO PLANET' : `E — 🚀 FLY TO LIBI PLANET (${FLY_FUEL} ⛽ fuel)`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && dishHere()) { prompt.textContent = 'E — 🪱 TAP THE GLASS'; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && base.reinforceNear(me.x, me.z)) { const rf = base.reinforceNear(me.x, me.z)!; const lv = (rf.p.lvl ?? 1) + 1; prompt.textContent = `E — REINFORCE ${MODULE_BY_ID[rf.p.type].name.toUpperCase()} → LEVEL ${lv} (${REINFORCE_ORE[lv - 1]} ⛏️ ORE)`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && base.tuneNear(me.x, me.z)) { const tn = base.tuneNear(me.x, me.z)!; prompt.textContent = tn.tuned ? `⚙️ ${MODULE_BY_ID[tn.p.type].name.toUpperCase()} IS TUNED — ${TUNABLE[tn.p.type]!.what}` : `E — 🔧 TUNE ${MODULE_BY_ID[tn.p.type].name.toUpperCase()} with Lab knowledge (${TUNABLE[tn.p.type]!.what} for 30 min)`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && nearestNpc(RANGE.crew - 0.5)) { const n = npcs.get(nearestNpc(RANGE.crew - 0.5)!)!; prompt.textContent = `E — TALK TO ${n.snap[2].toUpperCase()} (${CREWS[n.snap[1]].name.toUpperCase()})`; prompt.classList.remove('hidden'); }
    else if (!panelOpen() && oreHere()) { const d = oreHere()!; prompt.textContent = `${d.kind === 'ore' ? '⛏️ ORE' : '🧊 ICE'}: build a MINE on it and it digs for you (press C)`; prompt.classList.remove('hidden'); }
    else prompt.classList.add('hidden');

    const downed = me.life !== LifeState.Alive;
    $('down').classList.toggle('hidden', !downed);
    if (downed) {
      const s = Math.max(0, Math.ceil((lifeEndsAt - performance.now()) / 1000));
      $('down-title').textContent = 'YOU ARE DOWN';
      $('down-text').textContent = `${remotes.size ? 'A friend can revive you (E next to you). Otherwise ' : ''}HQ sends a med-kit in ${s}s. The coins you drop wait for you in a bag 👜.`;
    }
    if (offerEndsAt && performance.now() > offerEndsAt) { $('offer').classList.add('hidden'); offerEndsAt = 0; }

    mapAcc += dt; if (mapAcc > 0.1) { mapAcc = 0; objective.set(pickTarget()); tipTick(); drawMaps(); }
    const objHidden = base.active || panelOpen() || me.life !== LifeState.Alive || ui.state.intro >= 0;
    objective.update(me, t, objHidden);
    hitArrows.update(me, me.camYaw, bots.values(), panelOpen() || me.life !== LifeState.Alive || ui.state.intro >= 0, !!you?.peace);
    shipCardTick(me, panelOpen() || me.life !== LifeState.Alive);
    { // 🪰 Sniff (S17): my pet may look at the 🎯 marker only while it is drawn (not hidden with O, not behind a panel, not arrived)
      const W = flyPets.world, ot = objective.target;
      W.obj = !!ot && !objective.off && !objHidden && Math.hypot(ot.x - me.x, ot.z - me.z) > ARRIVED;
      if (ot) { W.ox = ot.x; W.oz = ot.z; }
    }
    base.update(t, dt, me.x, me.z, me.camYaw);
    worms.update(dt, me.x, me.z, base.terrariums());
    if (base.deadlineAt && Math.floor(t) !== Math.floor(t - dt)) base.renderReady($('h-ready')); // ⏳ countdown once a second
    uiAcc += dt; if (uiAcc > 0.2) { uiAcc = 0; renderAbilities(); renderBuildingCard(); showPalette(); }
    moodAcc += dt;
    if (moodAcc > 0.5 && flyPets.has(myId)) { // 🪰 a monster comes within 12 m: one little hop (a game animation), once per approach
      let near = false;
      for (const b of bots.values()) { if (!b.snap[8] || b.snap[1] === BotKind.Zip) continue; const p = b.view.root.position; if (Math.hypot(p.x - me.x, p.z - me.z) < 12) { near = true; break; } }
      if (near && !botNear) flyPets.startle(myId);
      botNear = near;
    }
    if (moodAcc > 0.5 && !music) moodAcc = 0;
    if (moodAcc > 0.5 && music) {
      moodAcc = 0;
      let danger = performance.now() - lastHurtAt < 8000 || me.life !== LifeState.Alive;
      for (const b of bots.values()) {
        if (danger) break;
        if (!b.snap[8] || b.snap[1] === BotKind.Zip) continue;
        const p = b.view.root.position;
        if (Math.hypot(p.x - me.x, p.z - me.z) < (b.snap[10] === 1 ? 18 : 9)) danger = true;
      }
      music.setMood(ui.state.glow ? 'glow' : danger ? 'fight' : env.dayFactor < 0.3 ? 'night' : 'day');
    }
  } else {
    // title screen: YOUR hero stands on the plaza next to the form, so every colour and hero is seen at once
    const hy = heightAt(TITLE_HERO.x, TITLE_HERO.z), sway = isCalm() ? 0 : Math.sin(t * 0.25) * 0.35;
    myAvatar.root.visible = true;
    myAvatar.root.position.set(TITLE_HERO.x, hy, TITLE_HERO.z);
    myAvatar.root.rotation.y = Math.PI / 2 - 0.12 + sway * 0.3;
    titleWave = Math.max(0, titleWave - dt);
    myAvatar.animate(Anim.Idle, t, dt, 0, 0, titleWave, 0);
    engine.camera.position.set(TITLE_HERO.x + 4.3, hy + 1.75, TITLE_HERO.z + 1.9 + sway);
    engine.camera.lookAt(TITLE_HERO.x, hy + 1.35, TITLE_HERO.z + 1.75);
    focus.set(TITLE_HERO.x, hy, TITLE_HERO.z);
  }
  land.update(dt, focus);
  env.update(dt, engine.camera, focus);
  engine.followLight(focus.x, focus.y, focus.z, env.lightDir);

  // remote players
  const rt = performance.now() - 110;
  for (const [id, r] of remotes) {
    const s = r.ip.sample(rt); if (!s) continue;
    const flags = r.snap[10];
    const far = !!net?.side.far.has(id); // 🌗 on the other side: a shape of light instead of the astronaut
    r.av.root.visible = !(flags & F.Invisible) && !far;
    if (far && !(flags & F.Invisible)) glowView?.show(id, r.snap[1], r.snap[2], s.x, s.y, s.z, s.yaw); else glowView?.hide(id);
    const sp = Math.hypot(s.x - r.lastPos.x, s.z - r.lastPos.z) / Math.max(dt, 0.001);
    r.lastPos.set(s.x, s.y, s.z);
    r.av.root.position.set(s.x, s.y, s.z); r.av.root.rotation.y = s.yaw;
    r.zapT = Math.max(0, r.zapT - dt); r.emoteT = Math.max(0, r.emoteT - dt);
    const rc = clanOfName(r.snap[1]);
    r.av.setLabel(!!(flags & F.Battle), rc ? { tag: rc.tag, color: rc.color } : undefined);
    r.av.setGold(r.snap[11]);
    r.av.setGear(!!(flags & F.Hover), !!(flags & F.Pet), !!(flags & F.Frozen));
    r.av.setRover(!!(flags & F.Rover));
    if ((flags & F.Rover) && !far && sp > 6 && Math.random() < 0.4) fx.dust(s.x - Math.sin(s.yaw) * 1.4, s.y, s.z - Math.cos(s.yaw) * 1.4, 1);
    r.av.setLod(Math.hypot(s.x - me.x, s.z - me.z) > 28);
    r.av.animate(r.snap[7], t, dt, sp, r.zapT, r.emoteT, 0);
    flyPets.track(r.snap[0], s.x, s.y, s.z, s.yaw, sp, far || !!(flags & F.Invisible)); // a cloaked player's pet hides with them
    if ((flags & F.Hover) && !far && Math.random() < 0.4) fx.trail(s.x, s.y + 0.05, s.z, 0x38e0ff, 0.3);
  }
  // rival crew astronauts
  for (const n of npcs.values()) {
    const s = n.ip.sample(rt); if (!s) continue;
    n.av.root.visible = !ui.state.glow && (n.snap[10] === 1 || n.juice.isDying);
    if (!n.av.root.visible) continue;
    const sp = Math.hypot(s.x - n.lastPos.x, s.z - n.lastPos.z) / Math.max(dt, 0.001);
    n.lastPos.set(s.x, s.y, s.z);
    n.juice.step(dt); n.juice.place(n.av.root.position, s.x, s.y, s.z, dt); n.av.root.scale.set(n.juice.sxz, n.juice.sy, n.juice.sxz); n.av.root.rotation.y = s.yaw;
    n.zapT = Math.max(0, n.zapT - dt);
    n.av.setLabel(!!you && isHostile(n.snap[1], you.friends[n.snap[1]], env.isNight));
    n.av.animate(n.snap[7], t, dt, sp, n.zapT, 0, 0);
  }
  // bots
  for (const b of bots.values()) {
    const s = b.ip.sample(rt); if (!s) continue;
    b.view.root.visible = b.snap[8] === 1 || b.view.juice.isDying;
    if (!b.view.root.visible) continue;
    const moving = Math.hypot(s.x - b.last.x, s.z - b.last.z) > 0.01;
    b.last.set(s.x, s.y, s.z);
    b.view.juice.step(dt); b.view.juice.place(b.view.root.position, s.x, s.y, s.z, dt);
    let dy = s.yaw - b.view.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    b.view.root.rotation.y += dy * Math.min(1, dt * 10);
    const dmg = b.view.update(t, dt, moving, b.snap[6], b.snap[7], b.snap[9], b.snap[10], engine.camera);
    if (b.prevState === 1 && b.snap[10] === 0 && b.snap[8] === 1) { // attack lands
      const rocko = b.snap[1] === BotKind.Rocko;
      fx.ring(s.x, s.y, s.z, rocko ? 0xffa040 : b.snap[1] === BotKind.Shadow ? 0xb04fff : 0x6dffa1, rocko ? 7 : 3, rocko ? 0.5 : 0.3);
      fx.dust(s.x, s.y, s.z, rocko ? 18 : 6, 0x6a5a4a);
      const d = Math.hypot(s.x - me.x, s.z - me.z);
      if (rocko && d < 25) { engine.shake(Math.max(0.1, 0.5 - d / 50)); sfx.boom(0.25); }
    }
    b.prevState = b.snap[10];
    if (dmg > 0) fx.floatText(`-${dmg}`, s.x, s.y + (b.snap[1] === BotKind.Rocko ? 4.2 : 2), s.z, '#ff8a9a', 0.9);
    if (b.snap[1] === BotKind.Ember && Math.random() < 0.4) fx.trail(s.x + (Math.random() - 0.5) * 0.8, s.y + 1 + Math.random() * 0.5, s.z + (Math.random() - 0.5) * 0.8, 0xff6a1a, 0.5);
    if (b.snap[1] === BotKind.Overlord && Math.random() < 0.6) fx.trail(s.x + (Math.random() - 0.5) * 5, s.y + 3 + Math.random() * 6, s.z + (Math.random() - 0.5) * 5, 0xff5010, 1.2);
    if (b.snap[1] === BotKind.Shadow && Math.random() < 0.15) fx.trail(s.x + (Math.random() - 0.5), s.y + 0.6, s.z + (Math.random() - 0.5), 0x8a2fff, 0.6);
  }
  const boss = [...bots.values()].find(b => b.snap[1] === BotKind.Overlord && b.snap[8]);
  $('bossbar').classList.toggle('hidden', !inGame || !bossBarShown(me, boss ? boss.view.root.position : null, atInstitute(me, ui.state.labOpen)));
  if (boss) { ($('bossbar').querySelector('.fill') as HTMLElement).style.width = `${(boss.snap[6] / boss.snap[7]) * 100}%`; ($('bossbar').querySelector('.hp') as HTMLElement).textContent = `${boss.snap[6]} / ${boss.snap[7]}`; }
  // items
  coins.update(t);
  if (!ui.state.glow) for (const it of items.values()) {
    if (!it.obj) continue;
    if (it.kind === ItemKind.Crystal || it.kind === ItemKind.Diamond) {
      it.obj.rotation.y = t * 1.5 + it.ph; it.obj.position.y = it.y + 0.3 + Math.sin(t * 1.6 + it.ph) * 0.2;
      if (it.kind === ItemKind.Diamond && Math.random() < 0.3) fx.trail(it.x + (Math.random() - 0.5) * 1.2, it.y + 0.5 + Math.random(), it.z + (Math.random() - 0.5) * 1.2, 0x9ff6ff, 0.3);
    }
  }
  fx.update(dt);
  flyPets.world.mn = 0; bots.forEach(petMonster); // 🪰 Careful: the monsters this client already draws
  flyPets.update(t, dt, engine.camera.position, isCalm());
  // VS-07: the Institute interior replaces the world behind the hub, only while the hub is open at the Institute door
  const inInstitute = ui.state.labOpen && !!you && labDist(me.x, me.z) < RANGE.lab;
  if (inInstitute || (inGame && ui.state.intro < 0 && labDist(me.x, me.z) < 14)) loadInterior(); // on the way to the door: the room is ready when it opens
  engine.interior = introSpace ?? (inInstitute && interior ? interior : null);
  if (introSpace) engine.renderer.toneMappingExposure = 0.85; // space looks the same at any time of day
  engine.renderer.domElement.dataset.view = introSpace ? 'space' : engine.interior ? 'institute' : 'plaza';
  fadeView(engine.renderer.domElement.dataset.view!);
  document.body.classList.toggle('in-interior', !!engine.interior && !introSpace);
  if (engine.interior && interior && !introSpace) { const pr = document.querySelector('#lab .panel.lab'); interior.update(t, isCalm(), pr ? pr.getBoundingClientRect().left : undefined); }
  perfHud?.begin();
  engine.render(dt);
  perfHud?.frame(performance.now());

  fpsAcc += timer.getDelta() || dt; fpsFrames++;
  if (fpsAcc > 4) {
    const fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0;
    (window as any).__fps = fps;
    if (inGame && fps < 28 && engine.preset !== 'low' && !slowWarned) { slowWarned = true; toast('Game feels slow? Press Esc → Graphics → Low.'); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (TEST_MODE) { (window as any).__leo = { THREE, me, engine, env, items, bots, remotes, npcs, fx, world, base, land, models, myAvatar, Avatar, objective, gameEvent, ePrompt, flyPets, glowView, worms }; (window as any).__ui = ui; (window as any).__interior = () => interior; }
