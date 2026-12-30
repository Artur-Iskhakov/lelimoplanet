// 🪱 Worm Lab panels of the smell school: the route card (nose → turn, teacher → link → turn) and the buttons.
import { MOSTS, SMELL_PARTS, WORMS, type Most, type SmellPart } from './smell';
import { MOST_NAME, SMELL_NAME, T, type LineId } from './text';
import type { P } from './ui';

const PURPLE = '#b07cff', GREEN = '#5fe08a';
const COLOR: Record<SmellPart, string> = { nose: '#ffc23d', teacher: '#ff8f5a', link: '#7cc4ff' };
export function FoodPic({ f, x = 24, y = 24, r = 16 }: { f: 'purple' | 'green'; x?: number; y?: number; r?: number }) {
  const c = f === 'purple' ? PURPLE : GREEN;
  return <g><circle cx={x} cy={y} r={r} fill={c} opacity=".4" /><circle cx={x} cy={y} r={r} fill="none" stroke={c} stroke-width="2.5" />
    {f === 'purple' ? <circle cx={x} cy={y} r={r * 0.5} fill="none" stroke={c} stroke-width="3" /> : [[-0.4, -0.3], [0.4, -0.3], [0, 0.45]].map(([a, b]) => <circle key={`${a}`} cx={x + a * r} cy={y + b * r} r={r * 0.17} fill={c} />)}</g>;
}
const mini = (x: number, y: number, k: number) => <path key={k} d={`M${x} ${y} q3 -5 6 0 t6 0`} fill="none" stroke="#e6f5ff" stroke-width="3" stroke-linecap="round" />;
/** where most worms are: both foods with little worms on them */
export function MostPic({ m, size = 104 }: { m: Most; size?: number }) {
  const l = m === 'purple' ? 5 : m === 'half' ? 3 : 1, spots = [[-13, -7], [2, -7], [-13, 3], [2, 3], [-6, 12]];
  return (
    <svg viewBox="0 0 120 56" width={size} height={(size * 56) / 120} aria-hidden="true" focusable="false">
      <FoodPic f="purple" x={29} y={28} r={25} /><FoodPic f="green" x={91} y={28} r={25} />
      {spots.slice(0, l).map(([x, y], i) => mini(29 + x, 28 + y, i))}{spots.slice(0, 6 - l).map(([x, y], i) => mini(91 + x, 28 + y, 9 + i))}
    </svg>
  );
}
export function PartPic({ p, off = false, size = 44 }: { p: SmellPart; off?: boolean; size?: number }) {
  const c = off ? '#6f7f9c' : COLOR[p];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">
      {p === 'nose' && <><path d="M46 34 C36 34 34 26 24 25 C16 24 12 27 12 31 C12 36 18 38 25 37" fill="none" stroke="#bfe6ff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".6" /><circle cx="14" cy="30" r="5" fill={c} /><path d="M4 20 q3 -4 0 -8 M11 18 q3 -4 0 -9 M18 16 q3 -4 0 -8" fill="none" stroke={c} stroke-width="3" stroke-linecap="round" /></>}
      {p === 'teacher' && <><path d="M12 33 C15 30 14 17 24 15 C34 17 33 30 36 33 Z" fill={c} /><circle cx="24" cy="12" r="3.5" fill={c} /><path d="M20 37 q4 5 8 0" stroke={c} stroke-width="4" fill="none" stroke-linecap="round" /><path d="M8 18 q-3 6 0 12 M40 18 q3 6 0 12" stroke="#ffe9c2" stroke-width="3" fill="none" stroke-linecap="round" /></>}
      {p === 'link' && <g fill="none" stroke={c} stroke-width="5"><rect x="5" y="17" width="23" height="14" rx="7" /><rect x="20" y="17" width="23" height="14" rx="7" /></g>}
      {off && <path d="M8 40 L40 8" stroke="#ff4d6a" stroke-width="5" stroke-linecap="round" />}
    </svg>
  );
}
const TurnPic = () => <svg viewBox="0 0 48 40" width="44" height="37" aria-hidden="true"><path d="M44 32 C32 34 34 22 22 22" fill="none" stroke="#bfe6ff" stroke-width="7" stroke-linecap="round" /><path d="M20 10 A13 13 0 0 0 8 22 M8 22 l-4 -6 M8 22 l6 -4" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" /></svg>;
const tx = (s: P['s'], id: LineId) => T[id][s.lang];

const NODE: Record<SmellPart, [number, number]> = { nose: [62, 62], teacher: [62, 214], link: [230, 214] };
export function SmellCard({ s, a }: P) {
  const L = s.game.smell, moving = L.step === 'trying' || L.step === 'testing', off = (p: SmellPart) => L.off === p;
  const nose = !off('nose') && (moving || L.step === 'eating'), teach = L.step === 'eating' && !off('teacher') && !off('nose'), keep = !off('link') && (teach || (L.step === 'testing' && L.brain.memory > 0.5));
  const wire = (d: string, on: boolean, c: string) => <path d={d} fill="none" stroke={c} stroke-width={on ? 7 : 3} opacity={on ? 1 : 0.32} stroke-linecap="round" marker-end="url(#ws-arrow)" />;
  const lit: Record<SmellPart, boolean> = { nose, teacher: teach, link: keep };
  return (
    <section class="wl-card" aria-label={tx(s, 'signal')} data-testid="wl-smellcard">
      <svg class="wl-wires" viewBox="0 0 300 280" aria-hidden="true" focusable="false">
        <defs><marker id="ws-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M1 1 L8 5 L1 9" fill="none" stroke="#dfeaff" stroke-width="2" stroke-linecap="round" /></marker></defs>
        {wire('M112 62 H176', nose, COLOR.nose)}{wire('M62 110 V162', teach, COLOR.nose)}{wire('M112 214 H176', teach, COLOR.teacher)}{wire('M230 164 V110', keep, COLOR.link)}
      </svg>
      {SMELL_PARTS.map(p => {
        const can = L.canCut(p), [cx, cy] = NODE[p];
        return <button key={p} class={`wl-node ${can ? 'can' : ''} ${off(p) ? 'off' : ''}`} data-part-node={p} data-off={off(p) ? '1' : '0'} disabled={!can} style={{ left: `${(cx / 300) * 100}%`, top: `${(cy / 280) * 100}%`, '--c': COLOR[p], '--g': lit[p] ? 0.8 : 0 }} onClick={() => a.cut(p)}>
          <PartPic p={p} off={off(p)} /><b>{SMELL_NAME[p][s.lang]}</b><small>{SMELL_NAME[p].cells}</small></button>;
      })}
      <div class="wl-node wl-out" style={{ left: `${(230 / 300) * 100}%`, top: `${(62 / 280) * 100}%`, '--c': '#dfeaff', '--g': moving ? 0.4 : 0 }}><TurnPic /><b>{tx(s, 'steer')}</b></div>
    </section>
  );
}
function Count({ s, name, purple }: { s: P['s']; name: LineId; purple: number | null }) {
  return (
    <div class={`wl-seen wl-count ${purple !== null ? 'got' : ''}`} data-count={name} data-purple={purple ?? ''}>
      <b>{tx(s, name)}</b>
      {purple === null ? <span>…</span> : <>
        <svg viewBox="0 0 100 22" width="116" height="26" role="img" aria-label={`${MOST_NAME.purple[s.lang]} ${purple}, ${MOST_NAME.green[s.lang]} ${WORMS - purple}`}><rect width={(purple / WORMS) * 100} height="22" fill={PURPLE} /><rect x={(purple / WORMS) * 100} width={100 - (purple / WORMS) * 100} height="22" fill={GREEN} /></svg>
        <span class="wl-nums"><svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><FoodPic f="purple" /></svg>{purple}<i /><svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><FoodPic f="green" /></svg>{WORMS - purple}</span></>}
    </div>
  );
}
export function SmellActions({ s, a }: P) {
  const L = s.game.smell, st = L.step;
  const seenBefore = L.before !== null && st !== 'trying' && st !== 'off' && !(L.off && st !== 'seen');
  return (
    <div class="wl-row" data-testid="wl-actions" data-step={st} data-runs={L.runs}>
      <div class="wl-tries" role="img" aria-label={`${Math.min(2, L.runs)} / 2`}>{[0, 1].map(i => <i key={i} class={i < L.runs ? 'hit' : ''} />)}</div>
      {st === 'try' && <button class="wl-btn glow" data-testid="ws-choose" onClick={a.choose}><MostPic m="half" /><span>{tx(s, 'goChoose')}</span></button>}
      {st === 'off' && SMELL_PARTS.map(p => <button key={p} class={`wl-btn wl-pick ${L.canCut(p) ? 'glow' : ''}`} data-cut={p} disabled={!L.canCut(p)} onClick={() => a.cut(p)}><PartPic p={p} off={!L.canCut(p)} /><span>{SMELL_NAME[p][s.lang]}</span></button>)}
      {st === 'teach' && <button class="wl-btn glow" data-testid="ws-teach" onClick={a.teach}><svg viewBox="0 0 48 48" width="60" height="60" aria-hidden="true"><FoodPic f="purple" r={20} />{mini(12, 22, 0)}{mini(22, 32, 1)}</svg><span>{tx(s, 'goTaste')}</span></button>}
      {(st === 'guess' || st === 'testing') && MOSTS.map(m => <button key={m} class={`wl-btn wl-guess ${L.guess === m ? 'picked' : ''} ${L.guess && L.guess !== m ? 'faded' : ''}`} data-most={m} disabled={st !== 'guess'} onClick={() => a.most(m)}><MostPic m={m} /><span>{MOST_NAME[m][s.lang]}</span></button>)}
      {seenBefore && <Count s={s} name="before" purple={L.before} />}
      {st === 'seen' && <><Count s={s} name="after" purple={L.after} /><button class="wl-btn wl-next" data-testid="ws-again" onClick={a.again}><svg viewBox="0 0 60 40" width="72" height="48" aria-hidden="true">{mini(8, 14, 0)}{mini(30, 12, 1)}{mini(18, 28, 2)}{mini(40, 27, 3)}</svg><span>{tx(s, 'goAgain')}</span></button></>}
    </div>
  );
}
