// 🪰 Neuro Lab little path UI (VS-13): pictures first. Three result cards, one big NOW!, six result pictures, Back to the
// plaza. 🎓 Fly School (docs/specs/fly-pet.md) is its default view: the three cards are the medallions jump → drive → blue
// (exactly one glows: the next one), then the hatch; stage `drive` adds the wire pad; a chain ribbon lights from model events.
// After the hatch four more medallions open (sugar, danger, groom, brake: §15); nothing glows then, the child picks (S5, S14).
// No text box, no off-origin link, no number, no timer, no "missed"/"wrong" text (U10, U11, U13, U15, U19).
// Rendered only when LabState.little is true; the full-lab panels render nothing then (ui.tsx), so nothing hidden is in the DOM.
import { useEffect, useRef, useState } from 'preact/hooks';
import { isCalmLocked } from '../calm';
import { BACK, leaveLab } from '../ui/embed';
import type { LabApi, LabState } from './ui';
import { LINES, LITTLE_CARDS, resultPictures, smellShape, type LittleCard } from './little';
import type { OdorId } from './odors';
import { FLY_CORE, FLY_EXTRA, type FlyStage } from '../../../shared/flypet';
import { KC_DOTS, NO_MORE, ribbonFor, SCHOOL_STAGES, STAGE_CARD, WIRE_CELL, WIRES, YUCK_SIGNAL, type Medal, type RibbonIcon, type SchoolApi, type SchoolCard, type SchoolMore, type Wire } from './flySchool';
import { FLY_LINES, FLY_NAMES, type FlyLabel, type FlyLineId } from './flySchoolText';

/** stages 4-7 keep their view state and calls next to the ones of ui.tsx (flySchool.ts SchoolMore / SchoolApi; main.ts fills both) */
/** the Fly School view with the stage 4-7 fields; missing fields (a state built elsewhere) fall back to NO_MORE */
const moreOf = (s: LabState): LabState['school'] & SchoolMore => ({ ...NO_MORE, ...s.school });
const apiOf = (a: LabApi) => a as LabApi & SchoolApi;

const COLORS: Record<string, string> = { blue: '#3b82f6', orange: '#ff9f43', teal: '#14b8a6', vinegar: '#e8d27a' };
const text = (s: LabState, id: keyof typeof LINES) => LINES[id][s.lang];

/** One smell as a shape (circle / triangle / square). filled = solid, otherwise only the outline. */
export function Shape({ odor, filled = true, size = 56, away = false }: { odor: OdorId; filled?: boolean; size?: number; away?: boolean }) {
  const c = COLORS[odor] ?? '#3b82f6', sh = smellShape(odor);
  const p = { fill: filled ? c : 'none', stroke: filled ? '#fff' : c, 'stroke-width': filled ? 3 : 5, 'stroke-linejoin': 'round' as const };
  return (
    <svg class={`lt-shape ${filled ? 'filled' : 'outline'}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" data-shape={sh} data-away={away ? '1' : undefined}>
      {sh === 'circle' && <circle cx="24" cy="24" r="18" {...p} />}
      {sh === 'triangle' && <path d="M24 5 L43 40 H5 Z" {...p} />}
      {sh === 'square' && <rect x="6" y="6" width="36" height="36" rx="4" {...p} />}
      {/* stage danger: a filled picture means "stayed away from this smell": the shape with a bar across it */}
      {away && filled && <path d="M8 40 L40 8" stroke="#fff" stroke-width="6" stroke-linecap="round" />}
    </svg>
  );
}

/** The yuck drop: a drop with a wrinkled face (stage danger). A funny face, never a lightning bolt. */
function YuckDrop({ size = 56 }: { size?: number }) {
  return (
    <svg class="lt-yuckdrop" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M24 4 C24 4 9 22 9 31 a15 15 0 0 0 30 0 C39 22 24 4 24 4 Z" fill="#9bd05a" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" />
      <path d="M15 27 l5 2 -5 2 M33 27 l-5 2 5 2" stroke="#24400f" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M17 38 q2.5 -3 4.5 0 t4.5 0 t4.5 0" stroke="#24400f" stroke-width="2.5" fill="none" stroke-linecap="round" />
    </svg>
  );
}
/** A puff of air: three soft curls. */
function PuffPic({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <g stroke="#cfe8ff" stroke-width="4" fill="none" stroke-linecap="round">
        <path d="M5 16 H27 a6 6 0 1 0 -6 -6" /><path d="M5 26 H37 a6 6 0 1 1 -6 6" /><path d="M5 36 H20" />
      </g>
    </svg>
  );
}
/** The brake as a picture: a wheel and a brake block. on = the block presses on the wheel; off = the block is lifted away. */
function BrakePic({ on, size = 56 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-brake={on ? 'on' : 'off'}>
      <circle cx="20" cy="28" r="14" fill="#16294a" stroke="#fff" stroke-width="3" /><circle cx="20" cy="28" r="3.5" fill="#fff" />
      <g transform={on ? 'translate(0 0)' : 'translate(5.5 -6) rotate(10 38 14)'}>
        <rect x="31" y="9" width="9" height="20" rx="3" fill={on ? '#ffc23d' : '#8fb3e6'} stroke="#fff" stroke-width="2" transform="rotate(-22 35 19)" />
      </g>
    </svg>
  );
}

/** A small fly drawn from simple shapes (no text). */
function Fly({ x = 0, y = 0, rot = 0 }: { x?: number; y?: number; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <ellipse cx="-14" cy="-10" rx="16" ry="7" fill="#cfe8ff" opacity=".8" transform="rotate(-25 -14 -10)" />
      <ellipse cx="-14" cy="10" rx="16" ry="7" fill="#cfe8ff" opacity=".8" transform="rotate(25 -14 10)" />
      <ellipse cx="0" cy="0" rx="20" ry="12" fill="#3a2a1d" stroke="#fff" stroke-width="2" />
      <circle cx="20" cy="0" r="10" fill="#4b3526" stroke="#fff" stroke-width="2" />
      <circle cx="24" cy="-4" r="4.5" fill="#e0344b" /><circle cx="24" cy="4" r="4.5" fill="#e0344b" />
    </g>
  );
}

/** U10: the picture shows the RESULT (fly jumps / eats / walks to a shape), never the cause. */
function CardPicture({ card }: { card: Pick<LittleCard, 'id'> | { id: SchoolCard } }) {
  return (
    <svg viewBox="0 0 200 140" width="100%" height="100%" aria-hidden="true" focusable="false">
      <rect width="200" height="140" rx="16" fill="#12304f" />
      {card.id === 'jump' && <>
        <path d="M70 118 Q100 30 130 60" stroke="#ffd76a" stroke-width="5" fill="none" stroke-dasharray="2 9" stroke-linecap="round" />
        <path d="M120 54 L136 62 L120 72 Z" fill="#ffd76a" />
        <ellipse cx="70" cy="124" rx="26" ry="6" fill="#0a1a2c" /><Fly x={78} y={44} rot={-35} />
      </>}
      {card.id === 'eat' && <>
        <g stroke="#9bb8d8" stroke-width="2.5" stroke-linejoin="round">
          <path d="M112 100 L130 92 L148 100 L130 108 Z" fill="#fff" /><path d="M112 100 V116 L130 124 V108 Z" fill="#dbe7f5" /><path d="M148 100 V116 L130 124 V108 Z" fill="#eef4fb" />
        </g>
        <g fill="#ffd76a"><path d="M150 76 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z" /><path d="M110 78 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" /></g>
        <Fly x={84} y={98} rot={0} />
        <path d="M108 98 q6 -4 10 0" stroke="#ff8fb3" stroke-width="5" fill="none" stroke-linecap="round" />
      </>}
      {card.id === 'drive' && <>
        <Fly x={62} y={92} rot={-20} />
        <path d="M92 80 Q120 62 140 50" stroke="#fff" stroke-width="4" stroke-dasharray="2 8" stroke-linecap="round" fill="none" />
        <g stroke="#9bb8d8" stroke-width="2.5" stroke-linejoin="round"><path d="M140 40 L156 33 L172 40 L156 47 Z" fill="#fff" /><path d="M140 40 V54 L156 61 V47 Z" fill="#dbe7f5" /><path d="M172 40 V54 L156 61 V47 Z" fill="#eef4fb" /></g>
        <g fill="#38e0ff" stroke="#fff" stroke-width="2"><path d="M40 20 l12 14 h-24 Z" /><path d="M40 62 l12 -14 h-24 Z" /><path d="M14 41 l14 -12 v24 Z" /><path d="M66 41 l-14 -12 v24 Z" /></g>
      </>}
      {card.id === 'teach' && <>
        <Fly x={56} y={96} rot={0} />
        <path d="M92 96 H132" stroke="#fff" stroke-width="4" stroke-dasharray="2 8" stroke-linecap="round" />
        <g transform="translate(134 70) scale(1.1)"><Shape odor="blue" size={56} /></g>
      </>}
      {card.id === 'sugar' && <>
        {/* the fly follows the smell cloud to the sugar by itself */}
        <g fill="#e8d27a" opacity=".45"><circle cx="146" cy="52" r="30" /><circle cx="118" cy="70" r="18" /><circle cx="98" cy="84" r="10" /></g>
        <g stroke="#9bb8d8" stroke-width="2.5" stroke-linejoin="round"><path d="M130 48 L146 41 L162 48 L146 55 Z" fill="#fff" /><path d="M130 48 V62 L146 69 V55 Z" fill="#dbe7f5" /><path d="M162 48 V62 L146 69 V55 Z" fill="#eef4fb" /></g>
        <Fly x={56} y={100} rot={-25} />
        <path d="M84 88 Q100 78 112 72" stroke="#fff" stroke-width="4" stroke-dasharray="2 8" stroke-linecap="round" fill="none" />
      </>}
      {card.id === 'danger' && <>
        {/* the fly walks away from the triangle */}
        <g transform="translate(118 44) scale(1.1)"><Shape odor="orange" size={56} /></g>
        <Fly x={62} y={98} rot={180} />
        <path d="M112 96 H92 M100 88 L92 96 L100 104" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </>}
      {card.id === 'groom' && <>
        <g transform="translate(118 26)"><PuffPic size={64} /></g>
        <Fly x={78} y={96} rot={0} />
        <path d="M100 84 q10 -2 8 10 M100 108 q10 2 8 -10" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" />
      </>}
      {card.id === 'brake' && <>
        <g transform="translate(22 34)"><BrakePic on size={76} /></g>
        <g transform="translate(112 30)"><Shape odor="blue" size={46} /></g>
        <g transform="translate(140 74)"><Shape odor="teal" size={46} /></g>
      </>}
    </svg>
  );
}

/** timeouts that must not outlive the component (the little path can unmount while one is pending) */
function useTimers() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => { for (const id of ids.current) clearTimeout(id); }, []);
  return (fn: () => void, ms: number) => { ids.current.push(window.setTimeout(fn, ms)); };
}

/** U15: a home icon, ≥ 64 px. Inside the game it shows the Institute again; in a tab of its own it closes the tab, and if that is blocked, shows the game tab as a picture. */
function BackButton({ s, a }: { s: LabState; a: LabApi }) {
  const label = BACK[s.lang];
  const go = () => leaveLab(() => a.set({ blocked: true }));
  return (
    <button class="lt-btn lt-back" onClick={go} aria-label={label} title={label} data-testid="lt-back">
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><path d="M6 24 L24 7 L42 24 H36 V40 H28 V29 H20 V40 H12 V24 Z" fill="#fff" /></svg>
    </button>
  );
}

/** The game tab as a picture (never a keyboard shortcut): a browser window, its first tab glowing with the Leo Planet star, and an arrow. A click tries again and answers with a pulse; it never just vanishes. */
function TabPicture({ s, a }: { s: LabState; a: LabApi }) {
  const cap = text(s, 'blocked');
  const [tapped, setTapped] = useState(false);
  const later = useTimers();
  const tap = () => { try { window.close(); } catch { /* blocked */ } setTapped(true); later(() => setTapped(false), 900); };
  return (
    <button class={`lt-tabpic ${tapped ? 'tapped' : ''}`} data-testid="lt-tabpic" onClick={tap} aria-label={cap}>
      <svg viewBox="0 0 320 170" width="100%" aria-hidden="true" focusable="false">
        <rect x="4" y="24" width="312" height="142" rx="14" fill="#0b1630" stroke="#8fb3e6" stroke-width="3" />
        <rect x="4" y="24" width="312" height="34" rx="14" fill="#16294a" />
        <path d="M14 58 V40 a10 10 0 0 1 10 -10 H104 a10 10 0 0 1 10 10 V58 Z" fill="#ffc23d"><animate attributeName="opacity" values="1;.6;1" dur="1.4s" repeatCount="indefinite" /></path>
        <path d="M64 33 l4 9 10 1 -8 7 2 10 -8 -5 -8 5 2 -10 -8 -7 10 -1 Z" fill="#fff" />
        <path d="M122 58 V42 a8 8 0 0 1 8 -8 H196 a8 8 0 0 1 8 8 V58 Z" fill="#26456f" />
        <circle cx="160" cy="130" r="30" fill="#1b3a66" /><path d="M148 130 h24 M164 120 l10 10 -10 10" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M64 2 V20 M54 12 L64 2 L74 12" stroke="#ffc23d" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"><animate attributeName="opacity" values="1;.3;1" dur="1.4s" repeatCount="indefinite" /></path>
      </svg>
      <span>{cap}</span>
    </button>
  );
}

const LABEL_CHIP: Record<FlyLabel, { em: string; name: keyof typeof FLY_NAMES; cls: string }> = {
  REAL: { em: '🔬', name: 'real', cls: 'real' }, MODEL: { em: '🧮', name: 'model', cls: 'model' },
  GAME_RULE: { em: '🎲', name: 'rule', cls: 'rule' }, FICTION: { em: '✨', name: 'rule', cls: 'rule' },
};
/** One Fly School line with its honesty badge(s): 🔬 real, 🧮 model, 🎲 game rule. */
function Note({ s, id }: { s: LabState; id: FlyLineId }) {
  const l = FLY_LINES[id];
  return (
    <p class="lt-note" data-line={id}>
      {l.labels.map(k => <span key={k} class={`lt-chip ${LABEL_CHIP[k].cls}`}><span aria-hidden="true">{LABEL_CHIP[k].em}</span> {k === 'FICTION' ? (s.lang === 'ru' ? 'выдумка' : 'made-up') : FLY_NAMES[LABEL_CHIP[k].name][s.lang]}</span>)}
      {l[s.lang]}
    </p>
  );
}

/**
 * One medallion. done = gold with a star, next = the one soft glow, todo = outline, locked = grey and not tappable
 * (stages 4-7 before the hatch), open = a plain outline the child may tap (stages 4-7 after the hatch; no glow, S5).
 */
// (the three core cards keep the class `lt-card`: "three cards" of the little path, U10; the four later ones are `lt-xcard`)
function Medallion({ s, a, st, medal }: { s: LabState; a: LabApi; st: FlyStage; medal: Medal }) {
  const card = STAGE_CARD[st], locked = medal === 'locked';
  const name = FLY_NAMES[st][s.lang];
  return (
    <button class={`${FLY_CORE.includes(st) ? 'lt-card' : 'lt-xcard'} lt-card-${card} lt-medal ${medal}`} data-card={card} data-stage={st} data-medal={medal} disabled={locked} onClick={() => apiOf(a).littleStart(card)} aria-label={locked ? `${name}. ${FLY_NAMES.locked[s.lang]}` : name}>
      <CardPicture card={{ id: card }} />
      {medal === 'done' && <svg class="lt-star" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#ffc23d" stroke="#fff" stroke-width="3" /><path d="M24 9 l4.6 9.6 10.4 1.2 -7.7 7.2 2.1 10.4 -9.4 -5.2 -9.4 5.2 2.1 -10.4 -7.7 -7.2 10.4 -1.2 Z" fill="#fff" /></svg>}
    </button>
  );
}
/** 🎓 The Fly School strip: three medallions in order and the hatch, then the four that open after the hatch. */
function School({ s, a }: { s: LabState; a: LabApi }) {
  const sc = s.school;
  const medal = (st: FlyStage): Medal => sc.medals[SCHOOL_STAGES.indexOf(st)] ?? (FLY_CORE.includes(st) ? 'todo' : 'locked');
  return (
    <div class="lt-school" data-testid="fly-school" data-level={sc.level}>
      <div class="lt-cards">
        {FLY_CORE.map(st => <Medallion key={st} s={s} a={a} st={st} medal={medal(st)} />)}
        <button class={`lt-hatch ${sc.hatch}`} data-testid="lt-hatch" data-hatch={sc.hatch} disabled={sc.hatch !== 'ready'} onClick={() => a.hatch()} aria-label={FLY_NAMES[sc.hatch === 'open' ? 'hatchOpen' : 'hatch'][s.lang]}>
          <svg viewBox="0 0 100 140" width="100%" height="100%" aria-hidden="true" focusable="false">
            <rect x="6" y="6" width="88" height="128" rx="44" fill="#0b1630" stroke="#8fb3e6" stroke-width="5" />
            {sc.hatch === 'open'
              ? <><rect x="18" y="18" width="64" height="104" rx="32" fill="#5ec8ff" /><circle cx="64" cy="44" r="9" fill="#fff" opacity=".9" /></>
              : <><rect x="18" y="18" width="64" height="104" rx="32" fill="#16294a" /><path d="M50 18 V122" stroke="#8fb3e6" stroke-width="4" /><circle cx="50" cy="70" r="9" fill={sc.hatch === 'ready' ? '#ffc23d' : '#8fb3e6'} /></>}
          </svg>
        </button>
      </div>
      <div class="lt-cards lt-extra" data-testid="fly-school-extra">
        {FLY_EXTRA.map(st => <Medallion key={st} s={s} a={a} st={st} medal={medal(st)} />)}
      </div>
      <div class="lt-notes">
        <Note s={s} id="levels" />
        <button class="lt-toy" data-card="eat" onClick={() => a.littleStart('eat')} aria-label={LITTLE_CARDS[1].name[s.lang]}><CardPicture card={LITTLE_CARDS[1]} /></button>
        {sc.hatch === 'open' && <div class="lt-pair"><Note s={s} id="practiceReal" /><Note s={s} id="practiceRule" /></div>}
      </div>
    </div>
  );
}

/** Stage `drive`: four wires around a small fly. Each tap = light on that command-cell type for 1 s of model time. */
const WIRE_ARROW: Record<Wire, string> = { fwd: 'M24 8 L40 34 H8 Z', back: 'M24 40 L40 14 H8 Z', left: 'M8 24 L34 8 V40 Z', right: 'M40 24 L14 8 V40 Z' };
function WirePadView({ s, a }: { s: LabState; a: LabApi }) {
  return (
    <>
      <div class="lt-pad" data-testid="lt-pad">
        {WIRES.map(w => (
          <button key={w} class={`lt-btn lt-wire lt-wire-${w} ${s.school.wires[w] ? 'on' : ''}`} data-wire={w} aria-pressed={s.school.wires[w]} onClick={() => a.wireTap(w)} aria-label={FLY_NAMES[w][s.lang]} title={FLY_NAMES[w][s.lang]}>
            <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path d={WIRE_ARROW[w]} fill="currentColor" /></svg>
          </button>
        ))}
        <svg class="lt-padfly" viewBox="-40 -40 80 80" aria-hidden="true"><Fly rot={-90} /></svg>
      </div>
      <div class="lt-padtext">
        <Note s={s} id="padReal" /><Note s={s} id="padModel" /><Note s={s} id="padRule" />
      </div>
    </>
  );
}

function Icon({ icon, wire, smell = '#3b82f6' }: { icon: RibbonIcon; wire: Wire | null; smell?: string }) {
  const em = (e: string) => <text x="24" y="33" text-anchor="middle" font-size="26">{e}</text>;
  const turn = wire === 'left' || wire === 'right';
  return (
    <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true" focusable="false">
      {icon === 'eye' && <><circle cx="24" cy="24" r="15" fill="#e0344b" stroke="#fff" stroke-width="2" /><circle cx="19" cy="19" r="4" fill="#fff" opacity=".8" /></>}
      {icon === 'optic' && <><ellipse cx="24" cy="24" rx="10" ry="13" fill="#8a93a8" /><ellipse cx="9" cy="24" rx="6" ry="11" fill="#7aa2ff" /><ellipse cx="39" cy="24" rx="6" ry="11" fill="#7aa2ff" /></>}
      {icon === 'gf' && <path d="M24 6 V18 L16 26 L32 32 L24 42" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round" />}
      {icon === 'jumpBody' && <><g transform="translate(24 30) scale(.55)"><Fly rot={-90} /></g><path d="M24 4 L31 13 H17 Z" fill="#ffd76a" /></>}
      {icon === 'light' && em('💡')}
      {icon === 'wire' && <path d={WIRE_ARROW[wire ?? 'fwd']} fill="#38e0ff" stroke="#fff" stroke-width="2" opacity={wire ? 1 : 0.45} />}
      {icon === 'legs' && (turn
        // ◀ ▶: the whole body turns
        ? <><g transform="translate(24 24) scale(.5)"><Fly rot={-90} /></g><path d={wire === 'left' ? 'M38 30 A16 16 0 1 0 12 34 M12 34 l-2 -9 M12 34 l9 -1' : 'M10 30 A16 16 0 1 1 36 34 M36 34 l2 -9 M36 34 l-9 -1'} stroke="#ffd76a" stroke-width="3.5" fill="none" stroke-linecap="round" /></>
        // ▲ ▼ (or nothing yet): all six legs
        : <><g stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M17 16 L6 10 M17 24 H5 M17 32 L6 38 M31 16 L42 10 M31 24 H43 M31 32 L42 38" /></g><ellipse cx="24" cy="24" rx="8" ry="13" fill="#3a2a1d" stroke="#fff" stroke-width="2" /></>)}
      {icon === 'antenna' && <><circle cx="24" cy="30" r="11" fill="#4b3526" stroke="#fff" stroke-width="2" /><path d="M19 21 L13 8 M29 21 L35 8" stroke="#fff" stroke-width="3.5" stroke-linecap="round" /><circle cx="13" cy="8" r="3.5" fill={smell} /><circle cx="35" cy="8" r="3.5" fill={smell} /></>}
      {icon === 'mb' && <><path d="M10 22 a14 12 0 0 1 28 0 Z" fill="#ffc23d" stroke="#fff" stroke-width="2" /><rect x="20" y="22" width="8" height="18" rx="3" fill="#ffe08a" stroke="#fff" stroke-width="2" /></>}
      {icon === 'treat' && em('🍬')}
      {icon === 'walkTo' && <><g transform="translate(15 26) scale(.42)"><Fly /></g><circle cx="38" cy="26" r="7" fill="#3b82f6" stroke="#fff" stroke-width="2" /></>}
      {icon === 'walk' && <><g stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M17 16 L6 10 M17 24 H5 M17 32 L6 38 M31 16 L42 10 M31 24 H43 M31 32 L42 38" /></g><ellipse cx="24" cy="24" rx="8" ry="13" fill="#3a2a1d" stroke="#fff" stroke-width="2" /></>}
      {icon === 'mouth' && <><circle cx="17" cy="20" r="11" fill="#4b3526" stroke="#fff" stroke-width="2" /><path d="M24 26 L33 33" stroke="#ff8fb3" stroke-width="5" stroke-linecap="round" /><rect x="30" y="31" width="13" height="11" rx="2" fill="#fff" stroke="#9bb8d8" stroke-width="2" /></>}
      {icon === 'tongue' && <><circle cx="24" cy="15" r="11" fill="#4b3526" stroke="#fff" stroke-width="2" /><path d="M24 26 V40" stroke="#ff8fb3" stroke-width="6" stroke-linecap="round" /><path d="M17 42 H31" stroke="#ff8fb3" stroke-width="5" stroke-linecap="round" /></>}
      {icon === 'yuck' && <g transform="translate(4 4) scale(.84)"><YuckDrop size={48} /></g>}
      {icon === 'walkAway' && <><g transform="translate(16 26) scale(.42)"><Fly rot={180} /></g><path d="M38 12 L46 30 H30 Z" fill="#ff9f43" stroke="#fff" stroke-width="2" stroke-linejoin="round" /></>}
      {icon === 'puff' && <><circle cx="30" cy="32" r="10" fill="#4b3526" stroke="#fff" stroke-width="2" /><path d="M25 24 L20 12 M35 24 L40 12" stroke="#fff" stroke-width="3.5" stroke-linecap="round" /><g stroke="#cfe8ff" stroke-width="3" fill="none" stroke-linecap="round"><path d="M3 10 H13" /><path d="M3 18 H11" /></g></>}
      {icon === 'groomCells' && <><circle cx="14" cy="14" r="6" fill="#fff" /><circle cx="34" cy="14" r="6" fill="#fff" /><path d="M14 20 V30 L24 42 M34 20 V30 L24 42" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" /></>}
      {icon === 'wipe' && <><circle cx="24" cy="28" r="12" fill="#4b3526" stroke="#fff" stroke-width="2" /><path d="M18 18 L14 7 M30 18 L34 7" stroke="#fff" stroke-width="3" stroke-linecap="round" /><path d="M8 34 Q10 14 16 10 M40 34 Q38 14 32 10" stroke="#ffd76a" stroke-width="3.5" fill="none" stroke-linecap="round" /></>}
    </svg>
  );
}
/** Kenyon cells as dots (stage brake): few lit = brake on, many = brake off. The count is our model's (🧮); it changes slowly, a few dots at a time (S16). */
const DOT_ORDER = Array.from({ length: KC_DOTS }, (_, i) => (i * 17) % KC_DOTS); // a fixed scatter, so the lit dots are spread over the field
function KcDotsPic({ lit, calm }: { lit: number; calm: boolean }) {
  return (
    <svg class={`lt-dots ${calm ? 'calm' : ''}`} viewBox="0 0 104 54" width="208" height="108" aria-hidden="true" focusable="false" data-testid="lt-dots" data-lit={lit}>
      {DOT_ORDER.map((slot, i) => <circle key={slot} class={i < lit ? 'on' : ''} cx={7 + (slot % 10) * 10} cy={7 + Math.floor(slot / 10) * 10} r="3.4" />)}
    </svg>
  );
}
const STAGE_SMELL: Partial<Record<FlyStage, string>> = { sugar: COLORS.vinegar, danger: COLORS.orange };
/** The chain ribbon: sense → brain → wire → body. A step glows only while the model does it (S.school.lit comes from model events). */
function RibbonView({ s }: { s: LabState }) {
  const steps = ribbonFor(s.school.stage);
  if (!steps.length) return null;
  const firing = s.school.firing;
  const smell = (s.school.stage && STAGE_SMELL[s.school.stage]) || undefined;
  return (
    <div class="lt-ribbon" data-testid="lt-ribbon" role="img" aria-label={FLY_NAMES.ribbon[s.lang]}>
      {steps.map((st, i) => st.icon === 'kc' ? (
        <div key={st.icon} class={`lt-step lt-step-wide ${s.school.lit[i] ? 'lit' : ''}`} data-step={st.icon} data-lit={s.school.lit[i] ? '1' : '0'}>
          <span class="lt-step-pic"><KcDotsPic lit={moreOf(s).dots} calm={s.calm} /></span>
          <span class="lt-chip model" title={FLY_NAMES.model[s.lang]}><span aria-hidden="true">🧮</span></span>
        </div>
      ) : (
        <div key={st.icon} class={`lt-step ${st.icon === 'yuck' ? 'lt-step-yuck' : ''} ${s.school.lit[i] ? 'lit' : ''}`} data-step={st.icon} data-lit={s.school.lit[i] ? '1' : '0'} data-wire={st.icon === 'wire' || st.icon === 'legs' ? firing ?? '' : undefined}>
          <span class="lt-step-pic"><Icon icon={st.icon} wire={firing} smell={smell} /></span>
          <span class={`lt-chip ${st.badge}`} title={FLY_NAMES[st.badge][s.lang]}><span aria-hidden="true">{st.badge === 'real' ? '🔬' : '🧮'}</span>{st.icon === 'wire' && firing ? ` ${WIRE_CELL[firing]}` : ''}</span>
        </div>
      ))}
    </div>
  );
}

/** The fly leaves through the hatch: one loop, then out. Nothing is asked of the child. */
function FlyOut() {
  return <div class="lt-flyout" data-testid="lt-flyout" aria-hidden="true"><svg viewBox="-40 -40 80 80" width="120" height="120" aria-hidden="true"><Fly /></svg></div>;
}

function Now({ s, a }: { s: LabState; a: LabApi }) {
  const later = useTimers();
  if (!s.now) return null;
  const pam = s.now === 'pam';
  // the treat gives the "treat" signal; the yuck drop gives the "danger" one (YUCK_SIGNAL), never the treat one
  const kind = pam ? 'pam' : YUCK_SIGNAL;
  const press = () => { a.dopamine(kind, true); later(() => a.dopamine(kind, false), 60); };
  return (
    <button class={`lt-btn lt-now ${pam ? 'reward' : 'yuck'} ${s.nudge ? 'nudge' : ''}`} data-testid="lt-now" data-now={pam ? 'treat' : 'yuck'} onClick={press} aria-label={pam ? undefined : `${FLY_NAMES.yuck[s.lang]}. ${LINES.now[s.lang]}`}>
      {pam ? <span class="em" aria-hidden="true">🍬</span> : <YuckDrop size={64} />}{LINES.now[s.lang]}
    </button>
  );
}

/** Stage sugar: the floor is the thing to tap. A soft ring on the floor says so; it never takes the tap itself. */
function FloorHint({ s }: { s: LabState }) {
  return (
    <div class="lt-floorhint" data-testid="lt-floorhint" role="img" aria-label={FLY_NAMES.floor[s.lang]}>
      <svg viewBox="0 0 96 96" width="150" height="150" aria-hidden="true" focusable="false">
        <ellipse cx="48" cy="66" rx="34" ry="14" fill="none" stroke="#ffd76a" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round" />
        <path d="M48 12 V50 M36 40 L48 52 L60 40" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <g stroke="#9bb8d8" stroke-width="2" stroke-linejoin="round"><path d="M38 64 L48 60 L58 64 L48 68 Z" fill="#fff" /><path d="M38 64 V71 L48 75 V68 Z" fill="#dbe7f5" /><path d="M58 64 V71 L48 75 V68 Z" fill="#eef4fb" /></g>
      </svg>
    </div>
  );
}
/** Stage groom: the puff button. It glows while it is the thing to tap. */
function PuffButton({ s, a }: { s: LabState; a: LabApi }) {
  const m = moreOf(s), ask = m.ask === 'puff';
  return (
    <button class={`lt-btn lt-puff ${ask ? 'ask' : ''} ${ask && m.askNudge ? 'nudge' : ''}`} data-testid="lt-puff" disabled={!ask} onClick={() => apiOf(a).puffTap()} aria-label={FLY_NAMES.puff[s.lang]} title={FLY_NAMES.puff[s.lang]}>
      <PuffPic size={64} />
    </button>
  );
}
/** One finished run of stage brake: the brake picture, six pictures (filled = went to Blue) and the honest count. */
function BrakeRows({ s }: { s: LabState }) {
  const rows = moreOf(s).brake.rows;
  if (!rows.length) return null;
  return (
    <div class="lt-rows" data-testid="lt-rows">
      {rows.map(r => (
        <div key={r.on ? 'on' : 'off'} class="lt-row" data-brake={r.on ? 'on' : 'off'} data-n={r.n}>
          <div class="lt-rowpics" role="img" aria-label={r.text}>
            <BrakePic on={r.on} size={52} />
            {Array.from({ length: 6 }, (_, i) => <Shape key={i} odor="blue" filled={i < r.n} size={44} />)}
          </div>
          <p class="lt-note"><span class="lt-chip model"><span aria-hidden="true">🧮</span> {FLY_NAMES.model[s.lang]}</span>{r.text}</p>
        </div>
      ))}
    </div>
  );
}
/** Stage brake: the switch (two pictures). A tap flips it and a run begins; it rests while a run is going. */
function BrakeSwitch({ s, a }: { s: LabState; a: LabApi }) {
  const m = moreOf(s), ask = m.ask === 'brake', on = m.brake.on;
  const name = FLY_NAMES[on ? 'brakeOn' : 'brakeOff'][s.lang];
  return (
    <button class={`lt-btn lt-brake ${on ? 'on' : 'off'} ${ask ? 'ask' : ''}`} data-testid="lt-brake" data-brake={on ? 'on' : 'off'} role="switch" aria-checked={on} disabled={!ask} onClick={() => apiOf(a).brakeFlip()} aria-label={name} title={name}>
      <BrakePic on={on} size={72} />
      <span class="lt-brake-track" aria-hidden="true"><span class="lt-brake-knob" /></span>
    </button>
  );
}

function Result({ s }: { s: LabState }) {
  // stage danger counts the choices that went to the OTHER arm: a filled picture = stayed away from Orange
  const away = s.school.stage === 'danger';
  const pics = resultPictures(s.choices, undefined, away ? 'other' : 'cs');
  const smell = s.littleOdor;
  return (
    <div class="lt-result" data-testid="lt-result" role="img" aria-label={s.littleResult}>
      {pics.map((p, i) => <Shape key={i} odor={smell} filled={p === 'filled'} size={72} away={away} />)}
    </div>
  );
}

const FOLD_LINES = (Object.keys(FLY_LINES) as FlyLineId[]).filter(id => FLY_LINES[id].where === 'fold');
function Grown({ s, a }: { s: LabState; a: LabApi }) {
  const [open, setOpen] = useState(false);
  return (
    <details class="lt-grown" open={open} onToggle={e => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{s.lang === 'ru' ? 'Для взрослых' : 'For grown-ups'}</summary>
      <button class="lt-full" onClick={() => a.set({ little: false, grown: true })}>{s.lang === 'ru' ? 'Открыть полную лабораторию' : 'Open the full lab'}</button>
      {open && <div class="lt-fold">{FOLD_LINES.map(id => <Note key={id} s={s} id={id} />)}</div>}
    </details>
  );
}

/** ⭐ Molly Stars a lesson has just earned, as pictures (no words: the game's own toast is hidden under the lab page). */
function StarsPic({ s }: { s: LabState }) {
  return (
    <div class="lt-stars" role="status">
      {s.starToasts.filter(t => t.kind === 'stars').map(t => <span key={t.id} role="img" aria-label={t.text} data-testid="lt-stars">{'⭐'.repeat(Math.min(5, t.n ?? 1))}</span>)}
    </div>
  );
}

export function LittlePath({ s, a }: { s: LabState; a: LabApi }) {
  const last = s.captions[s.captions.length - 1];
  const again = s.scene === 'pick' || s.scene === 'again';
  const brake = s.school.stage === 'brake';
  return (
    <div class="lt" data-scene={s.scene} data-testid="little-path">
      <BackButton s={s} a={a} />
      <button class={`lt-btn lt-sound ${s.muted ? '' : 'on'}`} aria-pressed={!s.muted} aria-label={s.lang === 'ru' ? 'Звук' : 'Sound'} data-testid="lt-sound"
        onClick={() => { const was = s.muted; a.setMuted(!was); if (was && last) a.sayAgain(last.text); }}>{s.muted ? '🔇' : '🔊'}</button>
      <button class={`lt-btn lt-calm ${s.calm ? 'on' : ''}`} aria-pressed={s.calm} disabled={isCalmLocked()} data-testid="lt-calm" aria-label={s.lang === 'ru' ? 'Спокойный свет' : 'Calm lights'}
        onClick={() => a.setCalm(!s.calm)}>🌙</button>
      {again && <School s={s} a={a} />}
      {s.scene === 'play' && <Now s={s} a={a} />}
      {s.scene === 'play' && s.school.stage === 'drive' && <WirePadView s={s} a={a} />}
      {s.scene === 'play' && s.school.stage === 'sugar' && moreOf(s).ask === 'floor' && <FloorHint s={s} />}
      {s.scene === 'play' && s.school.stage === 'sugar' && <div class="lt-padtext"><Note s={s} id="sugarModel" /></div>}
      {s.scene === 'play' && s.school.stage === 'groom' && <PuffButton s={s} a={a} />}
      {s.scene === 'play' && s.school.stage === 'brake' && <BrakeSwitch s={s} a={a} />}
      {brake && (s.scene === 'play' || s.scene === 'result') && <BrakeRows s={s} />}
      {s.scene === 'play' && <RibbonView s={s} />}
      {s.school.flyOut && <FlyOut />}
      {s.scene === 'result' && !brake && <Result s={s} />}
      {s.scene === 'result' && s.school.stage === 'blue' && <div class="lt-resultnote"><Note s={s} id="blueMemory" /></div>}
      {s.scene === 'result' && s.school.stage === 'danger' && <div class="lt-resultnote"><Note s={s} id="dangerCells" /></div>}
      {s.scene === 'result' && (
        <button class="lt-btn lt-again" onClick={() => a.littleReset()} aria-label={s.lang === 'ru' ? 'Ещё раз' : 'Again'} data-testid="lt-again">↻</button>
      )}
      {s.blocked && <TabPicture s={s} a={a} />}
      <StarsPic s={s} />
      <div class="lt-molly" aria-live="polite">
        <img src="/assets/molly/molly-avatar-256.png" alt="" />
        {last && <p class="lt-cap" data-testid="lt-caption">{last.text}</p>}
      </div>
      <Grown s={s} a={a} />
    </div>
  );
}
