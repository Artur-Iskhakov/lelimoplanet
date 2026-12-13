// 🪰 Neuro Lab little path UI (VS-13): pictures first. Three result cards, one big NOW!, six result pictures, Back to the
// plaza. No text box, no off-origin link, no number, no timer, no "missed"/"wrong" text (U10, U11, U13, U15, U19).
// Rendered only when LabState.little is true; the full-lab panels render nothing then (ui.tsx), so nothing hidden is in the DOM.
import { useEffect, useRef, useState } from 'preact/hooks';
import { isCalmLocked } from '../calm';
import type { LabApi, LabState } from './ui';
import { LINES, LITTLE_CARDS, resultPictures, smellShape, type LittleCard } from './little';
import type { OdorId } from './odors';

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
function CardPicture({ card }: { card: LittleCard }) {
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

function Cards({ s, a }: { s: LabState; a: LabApi }) {
  return (
    <div class="lt-cards">
      {LITTLE_CARDS.map(c => (
        <button key={c.id} class={`lt-card lt-card-${c.id}`} data-card={c.id} onClick={() => a.littleStart(c.id)} aria-label={c.name[s.lang]}>
          <CardPicture card={c} />
        </button>
      ))}
    </div>
  );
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

function Grown({ s, a }: { s: LabState; a: LabApi }) {
  const [open, setOpen] = useState(false);
  return (
    <details class="lt-grown" open={open} onToggle={e => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{s.lang === 'ru' ? 'Для взрослых' : 'For grown-ups'}</summary>
      <button class="lt-full" onClick={() => a.set({ little: false, grown: true })}>{s.lang === 'ru' ? 'Открыть полную лабораторию' : 'Open the full lab'}</button>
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
      {again && <Cards s={s} a={a} />}
      {s.scene === 'play' && <Now s={s} a={a} />}
      {s.scene === 'result' && <Result s={s} />}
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
