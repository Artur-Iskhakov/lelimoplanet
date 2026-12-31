// 🪱🪰 "Fly or worm?": two animals side by side, one question, one tap, one short answer (rules: duel.ts).
// Drawings, not the 3D worm: both animals get the same size, light and style. Not to scale: said on the page (notSize).
import { ANSWER, ROUNDS, WHO, type LessonResult, type Round, type Who } from './duel';
import { T, WHO_NAME, type Lang } from './text';
import type { P } from './ui';

/** a fruit fly from the side, about 120 × 90, feet on y = 0 */
function Fly({ asleep = false }: { asleep?: boolean }) {
  const leg = (d: string) => <path key={d} d={d} fill="none" stroke="#6b4526" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />;
  const far = (d: string) => <path key={d} d={d} fill="none" stroke="#4a301b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />;
  return (
    <g>
      {['M0 -30 L-9 -17 L-14 -3', 'M10 -28 L10 -14 L7 -3', 'M22 -32 L34 -20 L40 -3'].map(far)}
      {['M-6 -30 L-18 -16 L-26 0', 'M4 -28 L2 -13 L-4 0', 'M16 -30 L26 -17 L30 0'].map(leg)}
      <path d="M-4 -46 C-24 -56 -56 -46 -62 -28 C-52 -16 -22 -18 -4 -30 Z" fill="#c98b4a" stroke="#7a4d25" stroke-width="2" />
      <path d="M-22 -51 C-25 -40 -25 -30 -22 -21 M-35 -51 C-39 -41 -39 -30 -35 -20 M-48 -45 C-51 -38 -51 -30 -48 -22" stroke="#6b4526" stroke-width="5" fill="none" stroke-linecap="round" opacity=".75" />
      <ellipse cx="8" cy="-43" rx="22" ry="18" fill="#d59a57" stroke="#7a4d25" stroke-width="2" />
      <path d="M0 -58 C10 -62 20 -58 25 -50" stroke="#8a5a2d" stroke-width="2" fill="none" />
      <path d="M2 -54 C-22 -76 -66 -72 -82 -50 C-64 -40 -22 -42 2 -50 Z" fill="#cfe8ff" opacity=".55" stroke="#eaf6ff" stroke-width="1.6" /><path d="M0 -53 C-24 -62 -50 -62 -78 -51 M-22 -61 C-28 -56 -30 -50 -30 -45" stroke="#eaf6ff" stroke-width="1.2" fill="none" opacity=".8" />
      <circle cx="37" cy="-44" r="15" fill="#d59a57" stroke="#7a4d25" stroke-width="2" />
      <ellipse cx="39" cy="-47" rx="10" ry="11.5" fill={asleep ? '#7c2a2a' : '#c2342e'} stroke="#6d1a1a" stroke-width="1.5" /><ellipse cx="42" cy="-51" rx="3" ry="4" fill="#ff9d8f" opacity={asleep ? 0.15 : 0.8} />
      <path d="M50 -47 L57 -44 L56 -38 M57 -44 L65 -50 M60 -46 l1 -6 M62 -48 l5 0" stroke="#7a4d25" stroke-width="2" fill="none" stroke-linecap="round" />
      <path d="M44 -31 L45 -24" stroke="#7a4d25" stroke-width="5" stroke-linecap="round" />
    </g>
  );
}
/** the worm lying on the ground line, about 130 wide */
function Worm({ asleep = false }: { asleep?: boolean }) {
  const d = asleep ? 'M-58 -8 C-30 -10 0 -7 26 -9 C44 -10 56 -14 60 -24' : 'M-62 -10 C-48 -34 -32 -34 -20 -16 S10 2 24 -16 S50 -34 62 -24';
  return <g><path d={d} fill="none" stroke="#7fb9dd" stroke-width="17" stroke-linecap="round" /><path d={d} fill="none" stroke="#d9f1ff" stroke-width="12" stroke-linecap="round" /><path d={d} fill="none" stroke="#d99a5e" stroke-width="4" stroke-linecap="round" stroke-dasharray="78 400" stroke-dashoffset="-22" opacity=".7" /><circle cx={asleep ? 60 : 62} cy={asleep ? -25 : -24} r="2.2" fill="#e58a9c" /></g>;
}
const Z = ({ x, y }: { x: number; y: number }) => <g class="wd-z" fill="none" stroke="#cfe0ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d={`M${x} ${y} h13 l-13 14 h13`} /><path d={`M${x + 20} ${y - 20} h9 l-9 10 h9`} stroke-width="3" /></g>;
/** 1 dot = 1,000 cells: 139 dots for the fly's brain, not even a third of a dot for the whole worm */
const DOTS = Array.from({ length: 139 }, (_, i) => { const a = i * 2.39996, d = 5.7 * Math.sqrt(i + 0.5); return [160 + d * Math.cos(a) * 1.55, 86 + d * Math.sin(a)] as const; });

function Meter({ v, lang, name }: { v: readonly [number, number]; lang: Lang; name: string }) {
  const x = (k: number) => 160 + Math.max(-1, Math.min(1, k)) * 112;
  return (
    <g data-meter={name} data-after={v[1].toFixed(2)} transform="translate(0 26)">
      <rect x="44" y="0" width="116" height="16" rx="8" fill="#ff8a6a" /><rect x="160" y="0" width="116" height="16" rx="8" fill="#5fe08a" /><rect x="156" y="0" width="8" height="16" fill="#dfeaff" />
      <circle cx={x(v[0])} cy="8" r="9" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 4" />
      <g class="wd-move" style={{ '--from': `${x(v[0]) - x(v[1])}px` }}><circle cx={x(v[1])} cy="8" r="12" fill="#fff" stroke="#0a1730" stroke-width="3" /></g>
      <text x="48" y="36" font-size="15" font-weight="700" fill="#ffc2ae">{T.avoids[lang]}</text><text x="272" y="36" text-anchor="end" font-size="15" font-weight="700" fill="#b9f5cd">{T.likes[lang]}</text>
    </g>
  );
}
function Scene({ who, round, told, lesson, lang }: { who: 'fly' | 'worm'; round: Round; told: boolean; lesson: LessonResult | null; lang: Lang }) {
  const A = who === 'fly' ? Fly : Worm, asleep = round === 'sleep' && told, jump = told && round === 'shadow' && who === 'fly';
  const cells = round === 'cells' && told;
  return (
    <svg viewBox="0 0 320 210" class={told ? 'told' : ''} aria-hidden="true" focusable="false">
      <rect width="320" height="210" rx="16" fill={round === 'sleep' ? '#0a1230' : '#10294a'} />
      {round === 'sleep' && who === 'fly' && <path d="M282 24 a18 18 0 1 0 12 30 a15 15 0 0 1 -12 -30" fill="#ffe9a8" />}
      <path d="M0 176 H320 V194 a16 16 0 0 1 -16 16 H16 a16 16 0 0 1 -16 -16 Z" fill="#1f4468" />
      {round === 'shadow' && <ellipse class="wd-shadow" cx="96" cy="58" rx={told ? 62 : 22} ry={told ? 56 : 20} fill="#03060d" stroke="#51719c" stroke-width="2" />}
      {round === 'lesson' && <g><path d="M250 164 q-10 -14 0 -26 t0 -26 M270 164 q-10 -14 0 -26 t0 -26" stroke="#b07cff" stroke-width="5" fill="none" stroke-linecap="round" /><circle cx="260" cy="170" r="11" fill="#b07cff" /></g>}
      {cells
        ? <g fill={who === 'fly' ? '#ffc23d' : '#d9f1ff'}>{who === 'fly' ? DOTS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.4" />) : <circle cx="160" cy="86" r={3.4 * Math.sqrt(0.302)} />}
          {who === 'worm' && <circle cx="160" cy="86" r="20" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="5 5" />}
          <text x="160" y="200" text-anchor="middle" font-size="22" font-weight="800">{who === 'fly' ? (lang === 'ru' ? '≈ 140 000' : '≈ 140,000') : '302'}</text></g>
        : <g transform={`translate(${jump ? 214 : 150} ${jump ? 128 : 178})`}><g class={jump ? 'wd-jump' : ''}><A asleep={asleep} /></g></g>}
      {asleep && <Z x={who === 'fly' ? 206 : 220} y={who === 'fly' ? 108 : 134} />}
      {round === 'lesson' && told && lesson && <Meter v={lesson[who]} lang={lang} name={who} />}
    </svg>
  );
}
export function DuelStage({ s }: P) {
  const D = s.game.duel, told = D.picked !== null, r = D.round, yes = (w: 'fly' | 'worm') => ANSWER[r] === w || ANSWER[r] === 'both';
  return (
    <section class="wd" data-testid="wd-stage" data-round={r} data-told={told ? '1' : '0'}>
      {(['fly', 'worm'] as const).map(w => (
        <figure key={`${r}${w}`} class={`wd-side ${told ? (yes(w) ? 'yes' : 'no') : ''}`} data-side={w} data-yes={told ? (yes(w) ? '1' : '0') : ''}>
          <Scene who={w} round={r} told={told} lesson={s.lesson} lang={s.lang} />
          <figcaption>{WHO_NAME[w][s.lang]}{told && yes(w) && <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ffc23d" /><path d="M7 12.5 l3.4 3.4 L17 9" stroke="#23180a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" /></svg>}</figcaption>
        </figure>
      ))}
      <p class="wd-note">{T[r === 'cells' && told ? 'dotIs' : 'notSize'][s.lang]}</p>
    </section>
  );
}
export function WhoPic({ w, size = 92 }: { w: Who; size?: number }) {
  return <svg viewBox="0 0 160 76" width={size} height={(size * 76) / 160} aria-hidden="true" focusable="false">
    {w !== 'worm' && <g transform={w === 'both' ? 'translate(50 60) scale(.55)' : 'translate(86 72) scale(.9)'}><Fly /></g>}
    {w !== 'fly' && <g transform={w === 'both' ? 'translate(118 62) scale(.52)' : 'translate(80 58) scale(.95)'}><Worm /></g>}
  </svg>;
}
export function DuelActions({ s, a }: P) {
  const D = s.game.duel, last = D.i === ROUNDS.length - 1;
  return (
    <div class="wl-row" data-testid="wl-actions" data-round={D.i}>
      <div class="wl-tries" role="img" aria-label={`${D.hits.length} / ${ROUNDS.length}`}>{ROUNDS.map((r, i) => <i key={r} class={i < D.hits.length ? (D.hits[i] ? 'hit' : 'did') : ''} />)}</div>
      {WHO.map(w => { const mark = !D.picked ? '' : w === ANSWER[D.round] ? 'right' : w === D.picked ? 'wrong' : ''; // the right answer is always shown: gold + ✓; a wrong pick: dashed + ✗ (never colour alone)
        return <button key={w} class={`wl-btn wl-guess ${D.picked === w ? 'picked' : ''} ${mark} ${D.picked && !mark ? 'faded' : ''}`} data-who={w} data-mark={mark} disabled={D.picked !== null} onClick={() => a.who(w)}><WhoPic w={w} /><span>{WHO_NAME[w][s.lang]}</span>{mark && <b class="wl-mark" aria-hidden="true">{mark === 'right' ? '✓' : '✗'}</b>}</button>; })}
      {D.picked && <button class="wl-btn wl-next" data-testid="wd-next" onClick={last ? a.duelAgain : a.duelNext}><svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path d={last ? 'M38 18 A16 16 0 1 0 40 28 M38 8 V19 H27' : 'M8 24 H38 M27 12 L39 24 L27 36'} fill="none" stroke="#ffc23d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" /></svg><span>{T[last ? 'duelAgain' : 'duelNext'][s.lang]}</span></button>}
    </div>
  );
}
