// ⚡ Molly Arcade (Synthesis-style): a 60-second race of quick maths against Dr. Molly's ghost, in the Math & Engineering Lab of the Molly Institute.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ARCADE_SECONDS, ARCADE_STAR_WINS_PER_DAY, ARCADE_WIN_STARS, arcadeText, mollyTarget } from '../../../shared/arcade';
import type { Level } from '../../../shared/learning/types';
import { parseNumberInput } from '../../../shared/learning/parse';
import type { ServerMsg } from '../../../shared/protocol';
import { ui, useUI } from './store';

export type ArcadeMsg = Extract<ServerMsg, { t: 'arcade' }>;

/** The question as the player reads it (first-hour C3): the server's text as it is. Only a bare sum from an older server ("7 × 8") gets its " = ?". */
export const raceQuestion = (q: string | undefined) => { const t = (q ?? '').trim(); return t && arcadeText(t); };
/** How many answers Molly gets in the next race: the server's own rule (shared/arcade.ts), so the promise on the result card is kept. */
export const mollyNext = (best: number | undefined, level: number | undefined) => mollyTarget(best ?? 0, Math.max(0, Math.min(2, level ?? 0)) as Level);

/** The start card in the Math & Engineering Lab. */
export function ArcadeCard() {
  return (
    <div class="arcadecard">
      <div><b>⚡ Molly Arcade</b> <small>60 seconds of quick maths — race Dr. Molly! Beat her to win {ARCADE_WIN_STARS} ⭐ (up to {ARCADE_STAR_WINS_PER_DAY}× a day). She gets faster when you do.</small></div>
      <button class="pill go" onClick={() => { ui.set({ arcade: null, arcadeOn: true }); ui.send({ t: 'arcade', act: 'start' }); }}>RACE MOLLY</button>
    </div>
  );
}

export function ArcadeScreen() {
  const s = useUI();
  const m = s.arcade;
  const [val, setVal] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; answer: number; k: number } | null>(null);
  const [now, setNow] = useState(performance.now());
  const startAt = useRef(0), input = useRef<HTMLInputElement>(null), sentEnd = useRef(false);
  // a new race: start the clock before the first question is drawn (in an effect it came one frame late: "Time!" and a box that took no keys)
  const race = useRef<typeof m>(null), first = m?.state === 'q' && m.i === 0 ? m : null;
  if (first && race.current !== first) { race.current = first; startAt.current = performance.now(); sentEnd.current = false; }
  useEffect(() => { if (first) { setVal(''); setFlash(null); } }, [first]);
  useEffect(() => { if (m?.last) setFlash({ ...m.last, k: m.i ?? 0 }); setVal(''); input.current?.focus(); }, [m?.i]);
  useEffect(() => { const t = setInterval(() => setNow(performance.now()), 100); return () => clearInterval(t); }, []);
  const elapsed = Math.min(ARCADE_SECONDS, Math.max(0, now - startAt.current) / 1000);
  const left = Math.max(0, Math.ceil(ARCADE_SECONDS - elapsed));
  useEffect(() => { if (m?.state === 'q' && left <= 0 && !sentEnd.current) { sentEnd.current = true; ui.send({ t: 'arcade', act: 'end' }); } }, [left, m?.state]);
  const quit = () => { ui.send({ t: 'arcade', act: 'quit' }); ui.set({ arcade: null, arcadeOn: false }); };
  if (!m) return <div class="arcade"><p class="say">Getting ready… 🏁</p></div>;

  if (m.state === 'done') {
    return (
      <div class="arcade done">
        <h2 class={m.win ? 'win' : 'lose'}>{m.win ? '🏆 YOU BEAT MOLLY!' : m.right === m.molly ? '🤝 A tie! One more answer wins' : '🤖 Molly wins this time'}</h2>
        <p class="ascore">{m.right} right <small>· Molly: {m.molly}</small></p>
        {m.win && (m.stars ? <p class="ok">+{m.stars} ⭐ Molly Stars!</p> : <p class="fine">No more stars today (you won {ARCADE_STAR_WINS_PER_DAY}× — come back tomorrow). Still great practice!</p>)}
        {m.newBest && <p class="ok">⚡ NEW PERSONAL BEST: {m.best}! Next time Molly answers {mollyNext(m.best, s.you?.learn?.level)}.</p>}
        {!m.win && <p class="fine">Molly answers one more than your best (never fewer than {mollyNext(1, s.you?.learn?.level)}) — beat yourself to beat her!</p>}
        {!!m.top?.length && <div class="top"><b>🏆 Family best</b>{m.top.map((r, i) => <div class={r.name === s.myName || r.name.toLowerCase() === s.myName ? 'me' : ''}>{['🥇', '🥈', '🥉', '4.', '5.'][i]} {r.name} — {r.best}</div>)}</div>}
        <div class="row"><button class="pill go" onClick={() => { ui.set({ arcade: null }); ui.send({ t: 'arcade', act: 'start' }); }}>RACE AGAIN</button><button class="pill" onClick={quit}>← back to the lab</button></div>
      </div>
    );
  }
  const goal = Math.max(m.molly + 1, m.right + 1);
  const ghost = Math.min(m.molly, (m.molly * elapsed) / ARCADE_SECONDS);
  // C3: the clock is at 0: "Time!" at once (typed or not), the result card follows as soon as the server has counted
  const timeUp = left <= 0;
  const submit = () => { const n = parseNumberInput(val); if (n === null || timeUp) return; ui.send({ t: 'arcade', act: 'answer', a: n }); };
  return (
    <div class="arcade">
      <div class="ahead"><span class={`atimer ${left <= 10 ? 'hurry' : ''}`}>⏱ {left}s</span><button class="pill" onClick={quit}>✕ stop</button></div>
      <div class="lanes">
        <div class="lane you"><span>🧑‍🚀 You {m.right}</span><i style={`width:${(m.right / goal) * 100}%`} /></div>
        <div class="lane molly"><span>👩‍🔬 Molly {Math.floor(ghost)}</span><i style={`width:${(ghost / goal) * 100}%`} /></div>
      </div>
      {timeUp ? <div class="q timeup" role="status">⏱ Time!</div> : <div class="q">{raceQuestion(m.q)}</div>}
      <form onSubmit={e => { e.preventDefault(); submit(); }}>
        <input ref={input} class="ans" inputMode="decimal" autoFocus disabled={timeUp} value={timeUp ? '' : val} onInput={e => setVal((e.target as HTMLInputElement).value)} placeholder={timeUp ? '' : 'answer ⏎'} />
      </form>
      <div class="flash">{flash && <span key={flash.k} class={flash.ok ? 'ok' : 'bad'}>{flash.ok ? '✔ right!' : `✘ it was ${flash.answer}`}</span>}</div>
    </div>
  );
}
