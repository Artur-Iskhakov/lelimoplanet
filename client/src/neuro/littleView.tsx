// 🪰 Neuro Lab little path UI (VS-13): pictures first. Three result cards, one big NOW!, six result pictures, Back to the
// plaza. 🎓 Fly School (docs/specs/fly-pet.md) is its default view: the three cards are the medallions jump → drive → blue
// (exactly one glows: the next one), then the hatch; stage `drive` adds the wire pad; a chain ribbon lights from model events. No text box, no off-origin link, no number, no timer, no "missed"/"wrong" text (U10, U11, U13, U15, U19).
// Rendered only when LabState.little is true; the full-lab panels render nothing then (ui.tsx), so nothing hidden is in the DOM.
import { useEffect, useRef, useState } from 'preact/hooks';
import { isCalmLocked } from '../calm';
import type { LabApi, LabState } from './ui';
import { LINES, LITTLE_CARDS, resultPictures, smellShape, type LittleCard } from './little';
import type { OdorId } from './odors';
import { ribbonFor, SCHOOL_STAGES, STAGE_CARD, WIRE_CELL, WIRES, type RibbonIcon, type Wire } from './flySchool';
import { FLY_LINES, FLY_NAMES, type FlyLabel, type FlyLineId } from './flySchoolText';

const COLORS: Record<string, string> = { blue: '#3b82f6', orange: '#ff9f43', teal: '#14b8a6' };
const text = (s: LabState, id: keyof typeof LINES) => LINES[id][s.lang];

/** One smell as a shape (circle / triangle / square). filled = solid, otherwise only the outline. */
export function Shape({ odor, filled = true, size = 56 }: { odor: OdorId; filled?: boolean; size?: number }) {
  const c = COLORS[odor] ?? '#3b82f6', sh = smellShape(odor);
  const p = { fill: filled ? c : 'none', stroke: filled ? '#fff' : c, 'stroke-width': filled ? 3 : 5, 'stroke-linejoin': 'round' as const };
  return (
    <svg class={`lt-shape ${filled ? 'filled' : 'outline'}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" data-shape={sh}>
      {sh === 'circle' && <circle cx="24" cy="24" r="18" {...p} />}
      {sh === 'triangle' && <path d="M24 5 L43 40 H5 Z" {...p} />}
      {sh === 'square' && <rect x="6" y="6" width="36" height="36" rx="4" {...p} />}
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
function CardPicture({ card }: { card: Pick<LittleCard, 'id'> | { id: 'drive' } }) {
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
    </svg>
  );
}

/** U15: a home icon, ≥ 64 px. window.close() works only for tabs a script opened; if it is blocked, show the game tab as a picture. */
/** timeouts that must not outlive the component (the little path can unmount while one is pending) */
function useTimers() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => { for (const id of ids.current) clearTimeout(id); }, []);
  return (fn: () => void, ms: number) => { ids.current.push(window.setTimeout(fn, ms)); };
}

function BackButton({ s, a }: { s: LabState; a: LabApi }) {
  const later = useTimers();
  const label = s.lang === 'ru' ? 'Назад на площадь' : 'Back to the plaza';
  const go = () => {
    try { window.close(); } catch { /* blocked */ }
    // a tab that really closed never runs this; a blocked one is still here a moment later
    later(() => { if (!window.closed) { a.set({ blocked: true }); a.say(LINES.blocked[s.lang]); } }, 350);
  };
  return (
    <button class="lt-btn lt-back" onClick={go} aria-label={label} title={label} data-testid="lt-back">
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><path d="M6 24 L24 7 L42 24 H36 V40 H28 V29 H20 V40 H12 V24 Z" fill="#fff" /></svg>
    </button>
  );
}

/** The game tab as a picture (never a keyboard shortcut): a browser window, its first tab glowing with the Leo Planet star, and an arrow. A click tries again and answers (pulse + voice); it never just vanishes. */
function TabPicture({ s, a }: { s: LabState; a: LabApi }) {
  const cap = text(s, 'blocked');
  const [tapped, setTapped] = useState(false);
  const later = useTimers();
  const tap = () => { try { window.close(); } catch { /* blocked */ } a.say(cap); setTapped(true); later(() => setTapped(false), 900); };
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

/** 🎓 The Fly School strip: three medallions in order and the hatch. done = gold with a star, next = the one soft glow, todo = outline. */
function School({ s, a }: { s: LabState; a: LabApi }) {
  const sc = s.school;
  return (
    <div class="lt-school" data-testid="fly-school" data-level={sc.level}>
      <div class="lt-cards">
        {SCHOOL_STAGES.map((st, i) => {
          const card = STAGE_CARD[st as 'jump' | 'drive' | 'blue'], medal = sc.medals[i] ?? 'todo';
          return (
            <button key={st} class={`lt-card lt-card-${card} lt-medal ${medal}`} data-card={card} data-stage={st} data-medal={medal} onClick={() => a.littleStart(card)} aria-label={FLY_NAMES[st as 'jump' | 'drive' | 'blue'][s.lang]}>
              <CardPicture card={{ id: card }} />
              {medal === 'done' && <svg class="lt-star" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#ffc23d" stroke="#fff" stroke-width="3" /><path d="M24 9 l4.6 9.6 10.4 1.2 -7.7 7.2 2.1 10.4 -9.4 -5.2 -9.4 5.2 2.1 -10.4 -7.7 -7.2 10.4 -1.2 Z" fill="#fff" /></svg>}
            </button>
          );
        })}
        <button class={`lt-hatch ${sc.hatch}`} data-testid="lt-hatch" data-hatch={sc.hatch} disabled={sc.hatch !== 'ready'} onClick={() => a.hatch()} aria-label={FLY_NAMES[sc.hatch === 'open' ? 'hatchOpen' : 'hatch'][s.lang]}>
          <svg viewBox="0 0 100 140" width="100%" height="100%" aria-hidden="true" focusable="false">
            <rect x="6" y="6" width="88" height="128" rx="44" fill="#0b1630" stroke="#8fb3e6" stroke-width="5" />
            {sc.hatch === 'open'
              ? <><rect x="18" y="18" width="64" height="104" rx="32" fill="#5ec8ff" /><circle cx="64" cy="44" r="9" fill="#fff" opacity=".9" /></>
              : <><rect x="18" y="18" width="64" height="104" rx="32" fill="#16294a" /><path d="M50 18 V122" stroke="#8fb3e6" stroke-width="4" /><circle cx="50" cy="70" r="9" fill={sc.hatch === 'ready' ? '#ffc23d' : '#8fb3e6'} /></>}
          </svg>
        </button>
      </div>
      <div class="lt-notes">
        <Note s={s} id="levels" />
        {sc.hatch === 'open' && <div class="lt-pair"><Note s={s} id="practiceReal" /><Note s={s} id="practiceRule" /></div>}
        <button class="lt-toy" data-card="eat" onClick={() => a.littleStart('eat')} aria-label={LITTLE_CARDS[1].name[s.lang]}><CardPicture card={LITTLE_CARDS[1]} /></button>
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

function Icon({ icon, wire }: { icon: RibbonIcon; wire: Wire | null }) {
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
      {icon === 'antenna' && <><circle cx="24" cy="30" r="11" fill="#4b3526" stroke="#fff" stroke-width="2" /><path d="M19 21 L13 8 M29 21 L35 8" stroke="#fff" stroke-width="3.5" stroke-linecap="round" /><circle cx="13" cy="8" r="3.5" fill="#3b82f6" /><circle cx="35" cy="8" r="3.5" fill="#3b82f6" /></>}
      {icon === 'mb' && <><path d="M10 22 a14 12 0 0 1 28 0 Z" fill="#ffc23d" stroke="#fff" stroke-width="2" /><rect x="20" y="22" width="8" height="18" rx="3" fill="#ffe08a" stroke="#fff" stroke-width="2" /></>}
      {icon === 'treat' && em('🍬')}
      {icon === 'walkTo' && <><g transform="translate(15 26) scale(.42)"><Fly /></g><circle cx="38" cy="26" r="7" fill="#3b82f6" stroke="#fff" stroke-width="2" /></>}
    </svg>
  );
}
/** The chain ribbon: sense → brain → wire → body. A step glows only while the model does it (S.school.lit comes from model events). */
function RibbonView({ s }: { s: LabState }) {
  const steps = ribbonFor(s.school.stage);
  if (!steps.length) return null;
  const firing = s.school.firing;
  return (
    <div class="lt-ribbon" data-testid="lt-ribbon" role="img" aria-label={FLY_NAMES.ribbon[s.lang]}>
      {steps.map((st, i) => (
        <div key={st.icon} class={`lt-step ${s.school.lit[i] ? 'lit' : ''}`} data-step={st.icon} data-lit={s.school.lit[i] ? '1' : '0'} data-wire={st.icon === 'wire' || st.icon === 'legs' ? firing ?? '' : undefined}>
          <span class="lt-step-pic"><Icon icon={st.icon} wire={firing} /></span>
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
  const press = () => { a.dopamine(s.now!, true); later(() => a.dopamine(pam ? 'pam' : 'ppl1', false), 60); };
  return (
    <button class={`lt-btn lt-now ${pam ? 'reward' : 'punish'} ${s.nudge ? 'nudge' : ''}`} data-testid="lt-now" onClick={press}>
      <span class="em" aria-hidden="true">{pam ? '🍬' : '⚡'}</span>{LINES.now[s.lang]}
    </button>
  );
}

function Result({ s }: { s: LabState }) {
  const pics = resultPictures(s.choices);
  const smell = s.littleOdor;
  return (
    <div class="lt-result" data-testid="lt-result" role="img" aria-label={s.littleResult}>
      {pics.map((p, i) => <Shape key={i} odor={smell} filled={p === 'filled'} size={72} />)}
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

export function LittlePath({ s, a }: { s: LabState; a: LabApi }) {
  const last = s.captions[s.captions.length - 1];
  const again = s.scene === 'pick' || s.scene === 'again';
  return (
    <div class="lt" data-scene={s.scene} data-testid="little-path">
      <BackButton s={s} a={a} />
      <button class={`lt-btn lt-speak ${s.autoSpeak ? 'on' : ''}`} aria-pressed={s.autoSpeak} aria-label={s.lang === 'ru' ? 'Читать вслух' : 'Read aloud'} data-testid="lt-speak"
        onClick={() => { const on = !s.autoSpeak; a.setMuted(!on); a.setAutoSpeak(on); if (on && last) a.say(last.text); }}>{s.autoSpeak ? '🔊' : '🔇'}</button>
      <button class={`lt-btn lt-calm ${s.calm ? 'on' : ''}`} aria-pressed={s.calm} disabled={isCalmLocked()} data-testid="lt-calm" aria-label={s.lang === 'ru' ? 'Спокойный свет' : 'Calm lights'}
        onClick={() => a.setCalm(!s.calm)}>🌙</button>
      {again && <School s={s} a={a} />}
      {s.scene === 'play' && <Now s={s} a={a} />}
      {s.scene === 'play' && s.school.stage === 'drive' && <WirePadView s={s} a={a} />}
      {s.scene === 'play' && <RibbonView s={s} />}
      {s.school.flyOut && <FlyOut />}
      {s.scene === 'result' && <Result s={s} />}
      {s.scene === 'result' && s.school.stage === 'blue' && <div class="lt-resultnote"><Note s={s} id="blueMemory" /></div>}
      {s.scene === 'result' && (
        <button class="lt-btn lt-again" onClick={() => a.littleReset()} aria-label={s.lang === 'ru' ? 'Ещё раз' : 'Again'} data-testid="lt-again">↻</button>
      )}
      {s.blocked && <TabPicture s={s} a={a} />}
      <div class="lt-molly" aria-live="polite">
        <img src="/assets/molly/molly-avatar-256.png" alt="" />
        {last && <p class="lt-cap" data-testid="lt-caption">{last.text}</p>}
      </div>
      <Grown s={s} a={a} />
    </div>
  );
}
