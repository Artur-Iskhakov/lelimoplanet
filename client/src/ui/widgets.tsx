// Task widgets (slider + picture, number, choice, atom tiles), the formula renderer and the sim canvas.
import katex from 'katex';
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { parseNumberInput } from '../../../shared/learning/parse';
import { sideAtoms } from '../../../shared/learning/chem';
import type { Answer, TaskView } from '../../../shared/learning/types';
import { drawSim, type SimState } from './sims';

export function Tex({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, displayMode: block, output: 'html' }), [tex, block]);
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { // a long formula gets smaller until it fits its panel (the docked Institute is narrow; it used to be cut at the right edge)
    const el = ref.current; if (!el || !block) return;
    const shrink = () => {
      el.style.fontSize = '';
      for (let k = 0; k < 4 && el.scrollWidth > el.clientWidth && el.clientWidth > 0; k++) el.style.fontSize = `${Math.max(11, parseFloat(getComputedStyle(el).fontSize) * (el.clientWidth / el.scrollWidth) * 0.98)}px`;
    };
    shrink();
    // the formula fonts load on first use and change the width of the parts: measure again
    let raf = 0;
    const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(shrink); }, ro = new ResizeObserver(again);
    ro.observe(el); for (const part of el.querySelectorAll('.base')) ro.observe(part);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, [html, block]);
  return <span ref={ref} class={block ? 'tex block' : 'tex'} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Canvas that draws a science picture; animates while `reveal` is on. */
export function SimCanvas({ state, height = 190 }: { state: Omit<SimState, 't'>; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef(state); st.current = state;
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const frame = () => {
      const c = ref.current; if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const ctx = c.getContext('2d')!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSim(ctx, w, h, { ...st.current, t: (performance.now() - t0) / 1000 });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} class="sim" style={{ height: `${height}px` }} />;
}

interface WidgetProps { task: TaskView; locked: boolean; revealed: boolean; onSubmit: (a: Answer) => void; /** how the last answer went: marks the picked option */ verdict?: 'good' | 'bad' | 'try' }

/** Callers must pass `key={task.tid}`: each task is a fresh mount, so the widgets need no reset effect (a late effect used to wipe the first taps of a fast player). */
export function TaskWidget(p: WidgetProps) {
  const t = p.task;
  if (t.kind === 'slider') return <SliderTask {...p} />;
  if (t.kind === 'tiles') return <TilesTask {...p} />;
  if (t.kind === 'choice') return <ChoiceTask {...p} />;
  if (t.kind === 'mistake') return <MistakeTask {...p} />;
  if (t.kind === 'order') return <OrderTask {...p} />;
  if (t.kind === 'design') return <DesignTask {...p} />;
  return <NumberTask {...p} />;
}

/** Pictures that would give the answer away are only shown after the answer. */
const SHOW_AFTER = new Set(['turret']);

/** Multiple choice. With a picture it is "predict, then see": the picture plays after you answer. */
function ChoiceTask({ task, locked, revealed, onSubmit, verdict }: WidgetProps) {
  const [picked, setPicked] = useState(-1);
  if (task.kind !== 'choice') return null;
  const sim = task.sim;
  const showSim = sim && (revealed || !SHOW_AFTER.has(sim));
  return (
    <div>
      {sim && (showSim
        ? <div class="predict"><SimCanvas state={{ sim, params: task.params ?? {}, value: task.simValue ?? 0, reveal: revealed, unit: sim === 'thermo' ? 'kJ' : undefined }} />
            {!revealed && <small class="simnote">🔭 Predict first — after you answer, the picture shows what really happens.</small>}</div>
        : <div class="predict-wait">🔭 Answer first — then watch what happens.</div>)}
      <div class="choices">{task.choices.map((c, i) => (
        <button class={`choice ${picked === i ? `picked ${verdict ?? ''}` : ''}`} disabled={locked} onClick={() => { setPicked(i); onSubmit(i); }}>{c}</button>
      ))}</div>
    </div>
  );
}

/** "Robot Bolt-9 solved it — which line is wrong?" Tap a line, then check. */
function MistakeTask({ task, locked, onSubmit, verdict }: WidgetProps) {
  const [sel, setSel] = useState(-1);
  if (task.kind !== 'mistake') return null;
  return (
    <div class="mistake">
      <div class="bolt9"><span class="bot">🤖</span><span>Bolt-9's work:</span></div>
      <ol class="work">{task.work.map((w, i) => (
        <li><button class={`wline ${sel === i ? `sel ${verdict ?? ''}` : ''}`} disabled={locked} onClick={() => setSel(i)}>{w}</button></li>
      ))}</ol>
      <button class="big check" disabled={locked || sel < 0} onClick={() => onSubmit(sel)}>THIS LINE IS WRONG</button>
    </div>
  );
}

/** Put the steps in order: tap them one by one. */
function OrderTask({ task, locked, onSubmit }: WidgetProps) {
  const [seq, setSeq] = useState<number[]>([]);
  if (task.kind !== 'order') return null;
  const all = seq.length === task.items.length;
  return (
    <div class="order">
      <ol class="seq">{seq.map((i, k) => <li><span>{task.items[i]}</span>{!locked && k === seq.length - 1 && <button class="small" onClick={() => setSeq(seq.slice(0, -1))}>↩</button>}</li>)}
        {!all && <li class="empty">tap the {seq.length ? 'next' : 'first'} step below…</li>}</ol>
      <div class="pool">{task.items.map((it, i) => !seq.includes(i) && (
        <button class="choice" disabled={locked} onClick={() => setSeq([...seq, i])}>{it}</button>
      ))}</div>
      <div class="orow">
        <button class="pill" disabled={locked || !seq.length} onClick={() => setSeq([])}>start again</button>
        <button class="big check" disabled={locked || !all} onClick={() => onSubmit(seq)}>CHECK ORDER</button>
      </div>
    </div>
  );
}

/** Design with several right answers: set the sliders, the picture shows the result after you check. */
function DesignTask({ task, locked, revealed, onSubmit }: WidgetProps) {
  const sliders = task.kind === 'design' ? task.sliders : [];
  const init = () => sliders.map(sl => sl.min);
  const [v, setV] = useState<number[]>(init);
  if (task.kind !== 'design') return null;
  const set = (i: number, x: number) => setV(a => a.map((y, j) => j === i ? Math.max(sliders[i].min, Math.min(sliders[i].max, x)) : y));
  const extra: Record<string, number> = {};
  sliders.forEach((sl, i) => { extra[sl.key] = v[i]; });
  const pics = task.sim === 'cannon'
    ? v.map(a => <SimCanvas state={{ sim: 'cannon', params: task.params, value: a, reveal: revealed }} height={150} />)
    : task.sim ? [<SimCanvas state={{ sim: task.sim, params: task.params, value: v[0], extra, reveal: revealed }} />] : [];
  return (
    <div class="design">
      <small class="simnote">✏️ Many answers are right — find one that keeps every rule.</small>
      {pics}
      {sliders.map((sl, i) => (
        <div class="sliderrow"><span class="slabel">{sl.label}</span>
          <button class="small" disabled={locked} onClick={() => set(i, v[i] - sl.step)}>−</button>
          <input type="range" min={sl.min} max={sl.max} step={sl.step} value={v[i]} disabled={locked} onInput={e => set(i, parseFloat((e.target as HTMLInputElement).value))} />
          <button class="small" disabled={locked} onClick={() => set(i, v[i] + sl.step)}>+</button>
          <span class="sval">{v[i]} {sl.unit ?? ''}</span>
        </div>
      ))}
      <button class="big check" disabled={locked} onClick={() => onSubmit(v)}>TEST MY DESIGN</button>
    </div>
  );
}

function NumberTask({ task, locked, onSubmit }: WidgetProps) {
  const [v, setV] = useState('');
  const unit = task.kind === 'number' ? task.unit : '';
  const n = parseNumberInput(v), box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!locked) box.current?.focus(); }, [task, locked]); // autofocus works only once in a page: every new task takes the keys
  const go = () => { if (n !== null) onSubmit(n); };
  return (
    <div class="numrow">
      <input ref={box} type="text" inputMode="decimal" autoComplete="off" value={v} disabled={locked} placeholder="your answer"
        onInput={e => setV((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') go(); }} />
      {unit && <span class="unit">{unit}</span>}
      <button class="big check" disabled={locked || n === null} onClick={go}>CHECK</button>
      {v && n === null && <span class="hintline">Type a number, like 12 or 1,5</span>}
    </div>
  );
}

function SliderTask({ task, locked, revealed, onSubmit }: WidgetProps) {
  const min = task.kind === 'slider' ? task.min : 0;
  const [v, setV] = useState(min);
  if (task.kind !== 'slider') return null;
  return (
    <div>
      <SimCanvas state={{ sim: task.sim, params: task.params, value: v, reveal: revealed, unit: task.unit }} />
      <div class="sliderrow">
        <input type="range" min={task.min} max={task.max} step={task.step} value={v} disabled={locked} onInput={e => setV(parseFloat((e.target as HTMLInputElement).value))} />
        <span class="sval">{v} {task.unit}</span>
        <button class="small" disabled={locked} onClick={() => setV(x => Math.max(task.min, +(x - task.step).toFixed(3)))}>−</button>
        <button class="small" disabled={locked} onClick={() => setV(x => Math.min(task.max, +(x + task.step).toFixed(3)))}>+</button>
        <button class="big check" disabled={locked} onClick={() => onSubmit(v)}>{task.sim === 'cannon' || task.sim === 'turret' || task.sim === 'bolt' ? 'FIRE!' : 'CHECK'}</button>
      </div>
    </div>
  );
}

function TilesTask({ task, locked, onSubmit }: WidgetProps) {
  const count = task.kind === 'tiles' ? task.labels.length : 0;
  const [n, setN] = useState<number[]>(Array(count).fill(0));
  if (task.kind !== 'tiles') return null;
  const bump = (i: number, d: number) => setN(a => a.map((x, j) => j === i ? Math.max(0, Math.min(task.max, x + d)) : x));
  const counter = (i: number) => (
    <span class="tile">
      <button class="small" disabled={locked} onClick={() => bump(i, -1)}>−</button>
      <b>{n[i]}</b>
      <button class="small" disabled={locked} onClick={() => bump(i, 1)}>+</button>
    </span>
  );
  const eq = task.equation;
  let atomTable = null;
  if (eq) {
    const L = sideAtoms(eq.left, n.slice(0, eq.left.length)), R = sideAtoms(eq.right, n.slice(eq.left.length));
    const els = [...new Set([...Object.keys(L), ...Object.keys(R)])];
    atomTable = (
      <table class="atoms"><tr><th>atom</th><th>left</th><th>right</th></tr>
        {els.map(el => <tr><td>{el}</td><td>{L[el] ?? 0}</td><td>{R[el] ?? 0}</td></tr>)}</table>
    );
  }
  return (
    <div>
      {eq ? (
        <div class="equation">
          {eq.left.map((m, i) => <span>{i > 0 && <i class="op">+</i>}{counter(i)}<span class="mol">{m}</span></span>)}
          <i class="op">→</i>
          {eq.right.map((m, i) => <span>{i > 0 && <i class="op">+</i>}{counter(eq.left.length + i)}<span class="mol">{m}</span></span>)}
        </div>
      ) : (
        <div class="tiles">{task.labels.map((l, i) => <div class="tilebox"><div class="tilelabel">{l}</div>{counter(i)}</div>)}</div>
      )}
      {atomTable}
      <button class="big check" disabled={locked} onClick={() => onSubmit(n)}>CHECK</button>
    </div>
  );
}
