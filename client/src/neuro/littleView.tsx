// 🪰 Neuro Lab little path UI (VS-13): pictures first. Three result cards, one big NOW!, six result pictures, Back to the
// plaza. No text box, no off-origin link, no number, no timer, no "missed"/"wrong" text (U10, U11, U13, U15, U19).
// Rendered only when LabState.little is true; the full-lab panels render nothing then (ui.tsx), so nothing hidden is in the DOM.
import { useState } from 'preact/hooks';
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
        <rect x="116" y="82" width="38" height="38" rx="6" fill="#fff" stroke="#ffc23d" stroke-width="4" />
        <path d="M122 92 L148 92 M122 102 L148 102" stroke="#ffe08a" stroke-width="3" />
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
function BackButton({ s, a }: { s: LabState; a: LabApi }) {
  const label = s.lang === 'ru' ? 'Назад на площадь' : 'Back to the plaza';
  const go = () => {
    try { window.close(); } catch { /* blocked */ }
    // a tab that really closed never runs this; a blocked one is still here a moment later
    setTimeout(() => { if (!window.closed) { a.set({ blocked: true }); a.say(LINES.blocked[s.lang]); } }, 350);
  };
  return (
    <button class="lt-btn lt-back" onClick={go} aria-label={label} title={label} data-testid="lt-back">
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><path d="M6 24 L24 7 L42 24 H36 V40 H28 V29 H20 V40 H12 V24 Z" fill="#fff" /></svg>
    </button>
  );
}

/** The game tab as a picture (never a keyboard shortcut): a tab strip with the glowing Leo Planet star, first on the left. */
function TabPicture({ s, a }: { s: LabState; a: LabApi }) {
  const cap = text(s, 'blocked');
  return (
    <button class="lt-tabpic" data-testid="lt-tabpic" onClick={() => { try { window.close(); } catch { /* blocked */ } a.set({ blocked: false }); }} aria-label={cap}>
      <svg viewBox="0 0 320 110" width="100%" aria-hidden="true" focusable="false">
        <rect x="4" y="4" width="312" height="102" rx="14" fill="#0b1630" stroke="#38e0ff" stroke-width="3" />
        <rect x="14" y="14" width="110" height="40" rx="10" fill="#ffc23d"><animate attributeName="opacity" values="1;.55;1" dur="1.6s" repeatCount="indefinite" /></rect>
        <path d="M69 20 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1 Z" fill="#fff" />
        <rect x="132" y="14" width="110" height="40" rx="10" fill="#26456f" />
        <rect x="14" y="62" width="292" height="36" rx="8" fill="#122848" />
      </svg>
      <span>{cap}</span>
    </button>
  );
}

function Cards({ s, a }: { s: LabState; a: LabApi }) {
  return (
    <div class="lt-cards" role="group" aria-label={text(s, 'pick')}>
      {LITTLE_CARDS.map(c => (
        <button key={c.id} class={`lt-card lt-card-${c.id}`} data-card={c.id} onClick={() => a.littleStart(c.id)} aria-label={c.name[s.lang]}>
          <CardPicture card={c} />
        </button>
      ))}
    </div>
  );
}

function Now({ s, a }: { s: LabState; a: LabApi }) {
  if (!s.now) return null;
  const pam = s.now === 'pam';
  const press = () => { a.dopamine(s.now!, true); setTimeout(() => a.dopamine(pam ? 'pam' : 'ppl1', false), 60); };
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
        onClick={() => { const on = !s.autoSpeak; a.setAutoSpeak(on); if (on && last) a.say(last.text); }}>🔊</button>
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
