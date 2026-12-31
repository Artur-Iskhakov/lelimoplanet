// Interactive science pictures for lessons and tasks, drawn on a 2D canvas.
// reveal = false hides the outcome (used while a task is being answered); true shows what happens.
import { cannonHit, cannonRange, domeVolume, heatIce, heatSteps } from '../../../shared/learning/physics';
import type { SimId } from '../../../shared/learning/types';

export interface SimState { sim: SimId; params: Record<string, number>; value: number; extra?: Record<string, number>; reveal: boolean; unit?: string; t: number }

const C = { bg: '#0b1324', grid: 'rgba(120,190,255,0.12)', ink: '#e9f1ff', dim: '#8fa3c4', cyan: '#38e0ff', gold: '#ffc94a', green: '#5cff9d', red: '#ff4f6a', violet: '#b48cff', orange: '#ff8a3a' };

function text(x: CanvasRenderingContext2D, s: string, px: number, py: number, color = C.ink, size = 15, align: CanvasTextAlign = 'left') {
  x.fillStyle = color; x.font = `600 ${size}px Rajdhani, system-ui, sans-serif`; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(s, px, py);
}
function rr(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
}

export function drawSim(ctx: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = 0; gy < H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
  ({ circuit, molecules, growth, thermo, area, turret, bolt, cannon, powerplan, payoff, triz, neuro } as const)[s.sim](ctx, W, H, s);
}

// ⚡ panels (value) power machines (params.machines × params.need), each panel gives params.perPanel
function circuit(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const per = s.params.perPanel, need = s.params.need, n = s.params.machines, panels = Math.round(s.value);
  const made = panels * per, total = n * need;
  const pw = Math.min(46, (W * 0.42) / Math.max(1, panels));
  for (let i = 0; i < panels; i++) {
    const px = 20 + i * (pw + 4), py = 34;
    x.fillStyle = '#16305e'; x.fillRect(px, py, pw, 34); x.strokeStyle = C.cyan; x.strokeRect(px, py, pw, 34);
    x.strokeStyle = 'rgba(56,224,255,0.4)'; x.beginPath(); x.moveTo(px + pw / 2, py); x.lineTo(px + pw / 2, py + 34); x.moveTo(px, py + 17); x.lineTo(px + pw, py + 17); x.stroke();
  }
  text(x, `☀️ ${panels} panel${panels === 1 ? '' : 's'} × ${per} = ${made}`, 20, 16, C.gold);
  const mw = Math.min(60, (W - 40) / n - 8);
  let left = made;
  for (let i = 0; i < n; i++) {
    const px = 20 + i * (mw + 8), py = H - 74;
    const on = left >= need; if (on) left -= need;
    rr(x, px, py, mw, 50, 6); x.fillStyle = '#1b2236'; x.fill(); x.strokeStyle = C.dim; x.stroke();
    x.beginPath(); x.arc(px + mw / 2, py + 16, 7, 0, Math.PI * 2);
    x.fillStyle = s.reveal ? (on ? C.green : C.red) : '#3a4560'; x.fill();
    if (s.reveal && on) { x.shadowColor = C.green; x.shadowBlur = 14; x.fill(); x.shadowBlur = 0; }
    text(x, `${need}`, px + mw / 2, py + 38, C.dim, 13, 'center');
  }
  text(x, `machines need ${n} × ${need}${s.reveal ? ` = ${total}` : ''}`, 20, H - 12, C.dim, 14);
  // wire
  x.strokeStyle = s.reveal ? (made >= total ? C.green : C.orange) : 'rgba(143,163,196,0.5)'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(20, 74); x.lineTo(20, H - 86); x.lineTo(W - 20, H - 86); x.stroke(); x.lineWidth = 1;
  if (s.reveal) text(x, made >= total ? '✔ every machine runs' : `✘ short by ${total - made}`, W - 16, 16, made >= total ? C.green : C.red, 15, 'right');
}

// 🫧 water molecules split into H₂ and O₂ (animated: water → atoms move → hydrogen pairs on the left, oxygen pairs on the right)
function molecules(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const n = Math.max(0, Math.round(s.params.water ?? 2));
  const cyc = s.t % 5, k = s.reveal ? Math.max(0, Math.min(1, (cyc - 1.2) / 1.6)) : 0; // 0 = water, 1 = products
  const ease = k * k * (3 - 2 * k);
  const cols = Math.min(n, 6), rows = Math.ceil(n / Math.max(1, cols));
  const gap = Math.min(120, (W - 140) / Math.max(1, cols - 1));
  const x0 = W / 2 - (gap * (cols - 1)) / 2, rowH = Math.min(70, (H - 90) / Math.max(1, rows));
  const lerp = (a: number, b: number) => a + (b - a) * ease;
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i % cols) * gap, cy = 40 + Math.floor(i / cols) * rowH;
    // targets: H₂ molecule number i (2 H atoms) on the left, O atom i joins O₂ number floor(i/2) on the right
    const hx = 40 + (i % 3) * 52, hy = 40 + Math.floor(i / 3) * 34;
    const ox = W - 150 + (Math.floor(i / 2) % 2) * 70 + (i % 2) * 26, oy = 40 + Math.floor(i / 4) * 40;
    if (ease < 0.05) { x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 20, cy + 12); x.lineTo(cx, cy); x.lineTo(cx + 20, cy + 12); x.stroke(); x.lineWidth = 1; }
    atom(x, lerp(cx, ox), lerp(cy, oy), 15, C.red, 'O');
    atom(x, lerp(cx - 20, hx), lerp(cy + 12, hy), 10, '#f2f2f2', 'H');
    atom(x, lerp(cx + 20, hx + 18), lerp(cy + 12, hy), 10, '#f2f2f2', 'H');
  }
  if (ease > 0.95) { text(x, 'H₂', 40, H - 70, C.cyan, 16); text(x, 'O₂', W - 150, H - 70, C.red, 16); }
  text(x, `${n} × H₂O  →  H atoms: ${2 * n}   O atoms: ${n}`, 16, H - 40, C.ink);
  if (s.reveal) text(x, ease > 0.95 ? `= ${n} H₂ + ${n / 2} O₂  — no atom is lost!` : 'Electricity splits the water…', 16, H - 16, ease > 0.95 ? C.green : C.gold);
  else text(x, 'How many O₂ molecules will you get?', 16, H - 16, C.dim);
}
function atom(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, label: string) {
  const g = x.createRadialGradient(cx - r / 3, cy - r / 3, 1, cx, cy, r); g.addColorStop(0, '#fff'); g.addColorStop(1, color);
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  text(x, label, cx, cy + 1, '#111', r, 'center');
}

// 🌱 growth = smallest of light, water, CO₂ (value = the factor that is missing from params)
function growth(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const f = { light: s.params.light, water: s.params.water, co2: s.params.co2, ...(s.extra ?? {}) };
  const missing = (['light', 'water', 'co2'] as const).find(k => s.params[k] === undefined);
  if (missing) f[missing] = s.value;
  const g = Math.min(f.light ?? 0, f.water ?? 0, f.co2 ?? 0);
  const names = { light: '☀️ light', water: '💧 water', co2: '🌫 CO₂' } as const;
  (['light', 'water', 'co2'] as const).forEach((k, i) => {
    const y = 26 + i * 30;
    text(x, names[k], 16, y, C.ink, 14);
    x.fillStyle = '#1b2236'; x.fillRect(100, y - 8, 160, 16);
    x.fillStyle = k === 'light' ? C.gold : k === 'water' ? C.cyan : C.dim; x.fillRect(100, y - 8, 16 * (f[k] ?? 0), 16);
    text(x, String(f[k] ?? 0), 268, y, C.ink, 14);
  });
  // plant
  const h = (s.reveal ? g : 2) * 14 + 10;
  const bx = W - 90, by = H - 20;
  x.fillStyle = '#5a3820'; x.fillRect(bx - 24, by - 16, 48, 18);
  x.strokeStyle = C.green; x.lineWidth = 5; x.beginPath(); x.moveTo(bx, by - 16); x.lineTo(bx, by - 16 - h); x.stroke(); x.lineWidth = 1;
  for (let k = 1; k <= Math.floor(h / 22); k++) { const ly = by - 16 - k * 22; x.fillStyle = C.green; x.beginPath(); x.ellipse(bx + (k % 2 ? 12 : -12), ly, 12, 6, k % 2 ? -0.5 : 0.5, 0, Math.PI * 2); x.fill(); }
  if (s.reveal) text(x, `growth = smallest = ${g}`, 16, H - 18, C.green, 15);
}

// 🔥 thermometer + ice block. Cadet (unit °C): value = heat steps, one step warms the ice by 1 °C. Engineer/Scientist: value = energy (kJ).
// The ice never gets warmer than 0 °C before it has all melted (shared/learning/physics.ts).
function thermo(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const start = s.params.start, m = s.params.mass || 1;
  const steps = s.unit === '°C' || s.unit === undefined;
  const { temp, melted } = heatIce(start, m, steps ? heatSteps(m, s.value) : s.value);
  const shownTemp = s.reveal ? temp : start;
  // thermometer
  const tx = 40, top = 20, bot = H - 30, t2y = (t: number) => bot - ((t + 30) / 60) * (bot - top);
  x.fillStyle = '#1b2236'; rr(x, tx - 8, top, 16, bot - top, 8); x.fill();
  x.fillStyle = shownTemp < 0 ? C.cyan : C.orange; x.fillRect(tx - 4, t2y(Math.max(-30, Math.min(30, shownTemp))), 8, bot - t2y(Math.max(-30, Math.min(30, shownTemp))));
  for (let t = -30; t <= 30; t += 10) { x.strokeStyle = C.dim; x.beginPath(); x.moveTo(tx + 10, t2y(t)); x.lineTo(tx + 18, t2y(t)); x.stroke(); text(x, `${t}°`, tx + 22, t2y(t), t === 0 ? C.gold : C.dim, 12); }
  // ice block
  const iw = 120 * (1 - (s.reveal ? melted : 0)), ix = W / 2 - 10;
  if (iw > 0) { x.fillStyle = 'rgba(160,220,255,0.85)'; rr(x, ix, H / 2 - 40, Math.max(6, iw), 70, Math.min(8, Math.max(6, iw) / 2)); x.fill(); } // no ice left once it has all melted
  if (s.reveal && melted > 0) { x.fillStyle = 'rgba(56,140,255,0.6)'; x.fillRect(ix - 10, H / 2 + 30, 140 * melted + 10, 10); }
  text(x, `${m} kg ice at ${start} °C`, ix, H / 2 - 54, C.ink, 14);
  const pct = Math.floor(melted * 100), deg = Math.round(temp * 10) / 10;
  if (s.reveal && !steps) text(x, `heater: ${s.value} kJ`, ix, 16, C.gold, 14);
  if (s.reveal) text(x, melted >= 1 ? (deg > 0 ? `all melted — the water warms to ${deg} °C` : 'all melted — water at 0 °C') : melted > 0 ? `stays at 0 °C — ${pct < 1 ? 'starts to melt' : `${pct}% melted`}` : temp >= 0 ? '0 °C — the melting point!' : `now ${deg} °C`, ix, H - 18, temp >= 0 ? C.green : C.cyan, 15);
  else text(x, `heater: ${s.value} ${s.unit ?? ''}`, ix, H - 18, C.gold, 15);
}

// 📐 grid floor (width fixed, value = length), or dome (value = radius)
function area(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  if (s.params.dome) {
    const r = s.value, scale = Math.min(14, (H - 40) / Math.max(1, r)), cx = W / 2, cy = H - 20;
    x.strokeStyle = C.cyan; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, r * scale, Math.PI, 0); x.stroke(); x.lineWidth = 1;
    x.strokeStyle = C.dim; x.beginPath(); x.moveTo(cx - r * scale - 10, cy); x.lineTo(cx + r * scale + 10, cy); x.stroke();
    text(x, `r = ${r} m`, cx + 6, cy - 10, C.gold, 14);
    if (s.reveal) { const v = domeVolume(r); text(x, `V = ⅔ × π × ${r}³ ≈ ${Math.round(v)} m³ (need ${s.params.need})`, 16, 18, v >= s.params.need ? C.green : C.red, 15); }
    return;
  }
  const w = s.params.width ?? s.extra?.width ?? 3, l = Math.round(s.value);
  const cell = Math.min(26, (W - 60) / Math.max(1, l), (H - 60) / Math.max(1, w));
  const ox = 30, oy = 30;
  for (let i = 0; i < l; i++) for (let j = 0; j < w; j++) {
    x.fillStyle = (i + j) % 2 ? 'rgba(56,224,255,0.28)' : 'rgba(56,224,255,0.18)'; x.fillRect(ox + i * cell, oy + j * cell, cell - 1, cell - 1);
  }
  x.strokeStyle = C.cyan; x.strokeRect(ox, oy, l * cell, w * cell);
  text(x, `length ${l}`, ox + (l * cell) / 2, oy + w * cell + 14, C.gold, 14, 'center');
  text(x, `width ${w}`, ox - 6, oy - 12, C.gold, 14, 'left');
  text(x, s.reveal ? `area = ${l} × ${w} = ${l * w}` : 'area = ?', W - 16, 16, s.reveal ? C.green : C.dim, 15, 'right');
}

// 🎯 turret seen from above. value = turn angle in degrees (clockwise from up).
function turret(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const cx = W / 2, cy = H / 2 + 6, R = Math.min(W, H) / 2 - 26;
  x.strokeStyle = C.grid; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
  for (let a = 0; a < 360; a += 45) {
    const rad = (a * Math.PI) / 180, l = a % 90 === 0 ? 12 : 6;
    x.strokeStyle = C.dim; x.beginPath(); x.moveTo(cx + Math.sin(rad) * (R - l), cy - Math.cos(rad) * (R - l)); x.lineTo(cx + Math.sin(rad) * R, cy - Math.cos(rad) * R); x.stroke();
  }
  // turn arc
  const a = (s.value * Math.PI) / 180;
  x.strokeStyle = C.gold; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 30, -Math.PI / 2, -Math.PI / 2 + a); x.stroke(); x.lineWidth = 1;
  text(x, `${s.value}°`, cx + 36, cy - 36, C.gold, 15);
  // barrel
  x.strokeStyle = C.cyan; x.lineWidth = 8; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.sin(a) * (R - 30), cy - Math.cos(a) * (R - 30)); x.stroke(); x.lineWidth = 1;
  x.fillStyle = '#2f3440'; x.beginPath(); x.arc(cx, cy, 16, 0, Math.PI * 2); x.fill();
  text(x, 'start ↑', cx, 14, C.dim, 12, 'center');
  if (s.reveal) {
    const b = ((s.params.target ?? 90) * Math.PI) / 180;
    const hit = Math.abs(((s.value - (s.params.target ?? 90)) % 360 + 360) % 360) < 1;
    x.fillStyle = hit ? C.green : C.red; x.beginPath(); x.arc(cx + Math.sin(b) * (R - 8), cy - Math.cos(b) * (R - 8), 10, 0, Math.PI * 2); x.fill();
    text(x, hit ? '✔ facing the bot!' : '✘ the bot is over there', 16, H - 14, hit ? C.green : C.red, 15);
  }
}

// ⚡ laser bolt: distance params.distance, value = speed, params.time = wanted time
function bolt(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const d = s.params.distance, v = Math.max(0.0001, s.value);
  const x0 = 30, x1 = W - 40, y = H / 2;
  x.strokeStyle = C.dim; x.beginPath(); x.moveTo(x0, y + 20); x.lineTo(x1, y + 20); x.stroke();
  text(x, `${d} m`, (x0 + x1) / 2, y + 36, C.dim, 14, 'center');
  x.fillStyle = C.red; x.beginPath(); x.arc(x1, y, 12, 0, Math.PI * 2); x.fill();
  const tHit = d / v;
  const tt = s.reveal ? Math.min(tHit, s.t % (tHit + 1)) : 0;
  const bx = x0 + ((x1 - x0) * (v * tt)) / d;
  x.strokeStyle = C.cyan; x.lineWidth = 4; x.beginPath(); x.moveTo(bx - 18, y); x.lineTo(bx, y); x.stroke(); x.lineWidth = 1;
  text(x, `speed ${s.value} m/s`, 16, 18, C.gold, 15);
  if (s.reveal) text(x, `hits after ${Math.round(tHit * 10) / 10} s${s.params.time ? ` (wanted ${s.params.time} s)` : ''}`, W - 16, 18, Math.abs(tHit - (s.params.time ?? tHit)) < 0.05 ? C.green : C.orange, 15, 'right');
}

// 🎯 cannon side view: value = angle, params speed, g, target
function cannon(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const v = s.params.speed, g = s.params.g, target = s.params.target;
  const th = (s.value * Math.PI) / 180;
  const range = cannonRange(v, g, s.value), maxR = (v * v) / g;
  const scale = (W - 60) / (maxR * 1.05), ox = 30, oy = H - 24;
  x.strokeStyle = C.dim; x.beginPath(); x.moveTo(0, oy); x.lineTo(W, oy); x.stroke();
  // target flag
  const tx = ox + target * scale;
  x.strokeStyle = C.red; x.lineWidth = 2; x.beginPath(); x.moveTo(tx, oy); x.lineTo(tx, oy - 26); x.stroke(); x.lineWidth = 1;
  x.fillStyle = C.red; x.beginPath(); x.moveTo(tx, oy - 26); x.lineTo(tx + 14, oy - 21); x.lineTo(tx, oy - 16); x.fill();
  text(x, `${target} m`, tx, oy + 12, C.red, 12, 'center');
  // barrel
  x.strokeStyle = C.cyan; x.lineWidth = 6; x.beginPath(); x.moveTo(ox, oy); x.lineTo(ox + Math.cos(th) * 30, oy - Math.sin(th) * 30); x.stroke(); x.lineWidth = 1;
  text(x, `θ = ${s.value}°   v = ${v} m/s   g = ${g} m/s²`, 16, 16, C.gold, 14);
  if (s.reveal) {
    const T = (2 * v * Math.sin(th)) / g, k = Math.min(1, (s.t % 3) / 1.6);
    x.strokeStyle = C.gold; x.setLineDash([4, 4]); x.beginPath();
    for (let i = 0; i <= 60 * k; i++) { const t = (T * i) / 60; const px = ox + v * Math.cos(th) * t * scale, py = oy - (v * Math.sin(th) * t - 0.5 * g * t * t) * scale; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); }
    x.stroke(); x.setLineDash([]);
    const hit = cannonHit({ speed: v, g, target }, s.value);
    text(x, `lands at ${Math.round(range * 10) / 10} m ${hit ? '✔ HIT' : '✘ miss'}`, W - 16, 16, hit ? C.green : C.red, 15, 'right');
  }
}

// ☀️/🌙 power plan: panels by day, batteries at night (extra.panels, extra.batteries). Sums and checks only after the answer.
function powerplan(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const p = s.params, pan = Math.round(s.extra?.panels ?? s.value), bat = Math.round(s.extra?.batteries ?? 0);
  const half = W / 2;
  // day / night backgrounds
  x.fillStyle = 'rgba(255,201,74,0.07)'; x.fillRect(0, 0, half - 2, H);
  x.fillStyle = 'rgba(120,140,255,0.08)'; x.fillRect(half + 2, 0, half - 2, H);
  text(x, `☀️ DAY · needs ${p.dayNeed} W`, 12, 16, C.gold, 14);
  text(x, `🌙 NIGHT · needs ${p.nightNeed} W`, half + 12, 16, C.violet, 14);
  const icon = (ox: number, n: number, color: string, bw: number, bh: number) => {
    const per = Math.max(1, Math.floor((half - 24) / (bw + 4)));
    for (let i = 0; i < n; i++) {
      const px = ox + (i % per) * (bw + 4), py = 34 + Math.floor(i / per) * (bh + 6);
      x.fillStyle = '#16305e'; x.fillRect(px, py, bw, bh); x.strokeStyle = color; x.strokeRect(px, py, bw, bh);
    }
  };
  icon(12, pan, C.cyan, 22, 16);
  icon(half + 12, bat, C.green, 14, 22);
  text(x, `${pan} panel${pan === 1 ? '' : 's'} × ${p.perPanel} W`, 12, H - 54, C.ink, 14);
  text(x, `${bat} batter${bat === 1 ? 'y' : 'ies'} × ${p.perBattery} W`, half + 12, H - 54, C.ink, 14);
  const cost = pan * p.costPanel + bat * p.costBattery;
  if (!s.reveal) { text(x, `budget ${p.budget} coins · panel ${p.costPanel}, battery ${p.costBattery}`, 12, H - 14, C.dim, 13); return; }
  const day = pan * p.perPanel, night = bat * p.perBattery;
  const bar = (ox: number, got: number, need: number, label: string) => {
    const w = half - 24, k = Math.min(1, got / Math.max(1, need * 1.5));
    x.fillStyle = '#1b2236'; x.fillRect(ox, H - 40, w, 10);
    x.fillStyle = got >= need ? C.green : C.red; x.fillRect(ox, H - 40, w * k, 10);
    x.fillStyle = C.ink; x.fillRect(ox + w / 1.5, H - 44, 2, 18);
    text(x, `${label} ${got} W ${got >= need ? '✔' : '✘'}`, ox + w, H - 54, got >= need ? C.green : C.red, 13, 'right');
  };
  bar(12, day, p.dayNeed, '=');
  bar(half + 12, pan === 0 ? 0 : night, p.nightNeed, '=');
  text(x, `cost ${pan} × ${p.costPanel} + ${bat} × ${p.costBattery} = ${cost} / ${p.budget} coins ${cost <= p.budget ? '✔' : '✘'}`, 12, H - 14, cost <= p.budget ? C.green : C.red, 13);
  if (bat > 0 && pan === 0) text(x, '✘ no panel to charge the batteries', W - 12, H - 14, C.red, 13, 'right');
}

// 🤝 public-goods game: value = coins YOU put in, params.others = what each other player puts in.
function payoff(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const N = Math.round(s.params.players), m = s.params.mult, b = s.params.budget, other = s.params.others;
  const give = [s.value, ...Array(N - 1).fill(other)];
  const fund = give.reduce((a, c) => a + c, 0), share = (fund * m) / N;
  const end = give.map(c => b - c + share);
  const top = Math.max(b * m, ...end, 1);
  const colW = Math.min(70, (W - 60) / N - 14), base = H - 34, scale = (H - 90) / top;
  text(x, `fund ${fund} × ${m} = ${Math.round(fund * m * 10) / 10} → ${Math.round(share * 10) / 10} each`, 16, 16, s.reveal ? C.gold : C.dim, 14);
  if (s.params.target) text(x, `shield needs ${s.params.target}: ${fund >= s.params.target ? (fund === s.params.target ? '✔ exactly' : '✔ more than enough') : `✘ ${s.params.target - fund} missing`}`, W - 16, 16, fund >= s.params.target ? C.green : C.red, 14, 'right');
  give.forEach((c, i) => {
    const px = 30 + i * (colW + 14);
    // what they gave (cyan, thin) and what they have at the end (gold)
    x.fillStyle = 'rgba(56,224,255,0.35)'; x.fillRect(px, base - c * scale, colW * 0.35, c * scale);
    if (s.reveal) { x.fillStyle = i === 0 ? C.gold : 'rgba(255,201,74,0.6)'; x.fillRect(px + colW * 0.4, base - end[i] * scale, colW * 0.6, end[i] * scale); text(x, String(Math.round(end[i] * 10) / 10), px + colW * 0.7, base - end[i] * scale - 9, C.ink, 13, 'center'); }
    text(x, i === 0 ? 'YOU' : `scout ${i + 1}`, px + colW / 2, base + 14, i === 0 ? C.cyan : C.dim, 13, 'center');
    text(x, `gave ${c}`, px + colW / 2, base + 28, C.dim, 11, 'center');
  });
  x.strokeStyle = C.dim; x.beginPath(); x.moveTo(20, base); x.lineTo(W - 20, base); x.stroke();
  if (s.reveal) { const yb = base - b * scale; x.setLineDash([4, 4]); x.strokeStyle = 'rgba(233,241,255,0.4)'; x.beginPath(); x.moveTo(20, yb); x.lineTo(W - 20, yb); x.stroke(); x.setLineDash([]); text(x, `start: ${b}`, W - 20, yb - 8, C.dim, 11, 'right'); }
}

// 💡 TRIZ: a contradiction. value = Landing Pad size (1–10). Bigger = ships land safely, but less room for the base.
// params.trick = 1 shows the inventor's way: a folding pad gives BOTH.
function triz(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const v = Math.max(1, Math.min(10, s.value)), a = v / 10, b = 1 - (v - 1) / 10;
  const bar = (px: number, label: string, k: number, col: string) => {
    const h = H - 110, y0 = H - 40;
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(px, y0 - h, 46, h);
    x.fillStyle = col; x.fillRect(px, y0 - h * k, 46, h * k);
    text(x, `${Math.round(k * 100)}%`, px + 23, y0 - h * k - 10, C.ink, 13, 'center');
    text(x, label, px + 23, y0 + 16, C.dim, 12, 'center');
  };
  text(x, `Landing Pad size: ${v}`, 16, 18, C.cyan, 14);
  bar(30, '🚀 ships land', a, a > 0.8 ? C.green : C.gold);
  bar(100, '🏠 room left', b, b > 0.8 ? C.green : C.gold);
  const both = Math.min(a, b);
  text(x, both > 0.8 ? 'both happy!' : 'a compromise: never both 100%', 76, 40, both > 0.8 ? C.green : C.red, 13, 'center');
  if (s.params.trick) {
    const px = W / 2 + 20;
    text(x, '💡 Inventor\'s trick: a FOLDING pad', px, 18, C.gold, 14);
    text(x, 'It opens only when a ship lands (Dynamics, #15)', px, 38, C.dim, 12);
    bar(px + 10, '🚀 ships land', 1, C.green);
    bar(px + 80, '🏠 room left', 1, C.green);
    text(x, 'BOTH 100% — no compromise!', px + 60, H - 8, C.green, 13, 'center');
  }
}

// 🧠 How a Fly Learns (params.mode): 0 Kenyon-cell code vs the APL brake, 1 synapse weakened by pairings,
// 2 the fading KC trace vs dopamine timing (or a whole training round in a design task), 3 a T-maze tally and PI.
const NB = '#3b82f6', TEAL = '#2dd4bf';
const hash = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
function neuro(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const m = s.params.mode ?? 0;
  if (m === 0) return neuroCode(x, W, H, s);
  if (m === 1) return neuroPairings(x, W, H, s);
  if (m === 2) return s.extra?.gap !== undefined ? neuroRound(x, W, H, s) : neuroTrace(x, W, H, s);
  return neuroTmaze(x, W, H, s);
}
function neuroCode(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const pct = Math.max(0, Math.min(100, s.value)), f = pct / 100, cols = 20, rows = 10;
  const sz = Math.min((W * 0.58) / cols, (H - 44) / rows), ox = 14, oy = 34;
  let nb = 0, no = 0, both = 0;
  for (let i = 0; i < cols * rows; i++) {
    const b = hash(i, 1) < f, o = hash(i, 2) < f;
    nb += +b; no += +o; both += +(b && o);
    x.beginPath(); x.arc(ox + (i % cols) * sz + sz / 2, oy + Math.floor(i / cols) * sz + sz / 2, sz * 0.36, 0, Math.PI * 2);
    x.fillStyle = b && o ? C.violet : b ? NB : o ? C.orange : '#1d2740'; x.fill();
  }
  text(x, `APL brake → ${pct}% of Kenyon cells lit per smell`, 14, 16, C.cyan, 14);
  const tx = ox + cols * sz + 16;
  text(x, '🔵 blue smell', tx, 46, NB, 14); text(x, '🟠 orange smell', tx, 68, C.orange, 14); text(x, '🟣 lit by BOTH', tx, 90, C.violet, 14);
  text(x, `model dots: ${nb} · ${no} · shared ${both}`, tx, 116, C.dim, 12);
  if (s.reveal) {
    text(x, `real fly (5,177 cells): ${Math.round(5177 * f)} lit,`, tx, 140, C.ink, 13);
    text(x, `≈ ${Math.round(5177 * f * f)} shared (${pct}% × ${pct}%)`, tx, 160, f <= 0.06 ? C.green : f >= 0.15 ? C.red : C.gold, 13);
  }
}
function neuroPairings(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const k = Math.max(0, Math.round(s.value)), w = 0.5 ** k, pun = !!s.params.pun;
  const wTo = pun ? w : 1, wAway = pun ? 1 : w, show = s.reveal;
  const kx = 70, ky = H / 2, mx = W - 120;
  x.beginPath(); x.arc(kx, ky, 26, 0, Math.PI * 2); x.fillStyle = '#16305e'; x.fill(); x.strokeStyle = NB; x.lineWidth = 2; x.stroke();
  text(x, 'KC', kx, ky, C.ink, 14, 'center'); text(x, 'Kenyon cells (🔵)', kx, ky + 42, C.dim, 12, 'center');
  const syn = (y: number, wt: number, col: string, label: string) => {
    const vis = show ? wt : 1;
    x.strokeStyle = col; x.globalAlpha = 0.25 + 0.75 * vis; x.lineWidth = 1 + 12 * vis;
    x.beginPath(); x.moveTo(kx + 28, ky); x.lineTo(mx - 24, y); x.stroke(); x.globalAlpha = 1; x.lineWidth = 1;
    x.beginPath(); x.arc(mx, y, 22, 0, Math.PI * 2); x.fillStyle = '#1b2236'; x.fill(); x.strokeStyle = col; x.lineWidth = 2; x.stroke(); x.lineWidth = 1;
    text(x, label, mx + 30, y, col, 13);
    text(x, show ? `w = ${Math.round(wt * 10000) / 10000}` : 'w = ?', (kx + mx) / 2, (ky + y) / 2 - 12, C.ink, 13, 'center');
  };
  syn(46, wTo, C.green, 'go towards');
  syn(H - 46, wAway, C.red, 'go away');
  text(x, `${pun ? '⚡ PPL1' : '🍬 PAM'} pairings: ${k}`, 14, 16, C.gold, 14);
  if (show) {
    const d = wTo - wAway;
    text(x, d > 0.05 ? '→ the fly walks TOWARDS blue' : d < -0.05 ? '← the fly walks AWAY from blue' : 'no preference yet', W / 2, H - 12, d > 0.05 ? C.green : d < -0.05 ? C.red : C.dim, 14, 'center');
  }
}
function neuroTrace(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const lim = s.params.limit, tmax = lim ? 10 : 8, t = Math.max(0, s.value);
  const x0 = 40, x1 = W - 20, y0 = H - 30, y1 = 34;
  const X = (sec: number) => x0 + ((sec + 1.5) / (tmax + 1.5)) * (x1 - x0), Y = (v: number) => y0 - v * (y0 - y1);
  x.strokeStyle = C.dim; x.beginPath(); x.moveTo(x0, y1); x.lineTo(x0, y0); x.lineTo(x1, y0); x.stroke();
  for (let sec = 0; sec <= tmax; sec += 2) text(x, `${sec} s`, X(sec), y0 + 14, C.dim, 11, 'center');
  x.fillStyle = 'rgba(59,130,246,0.25)'; x.fillRect(X(-1.5), y1, X(0) - X(-1.5), y0 - y1);
  text(x, lim ? '🟠 smell' : '🔵 smell', X(-0.75), y1 - 10, lim ? C.orange : NB, 12, 'center');
  const mark = lim ? '🔵 next smell + 🍬' : '🍬 dopamine';
  x.fillStyle = 'rgba(255,201,74,0.35)'; x.fillRect(X(t) - 3, y1, 6, y0 - y1);
  text(x, mark, Math.min(X(t) + 6, x1 - 110), y1 - 10, C.gold, 12);
  if (lim) {
    x.setLineDash([5, 4]); x.strokeStyle = C.red; x.beginPath(); x.moveTo(x0, Y(lim / 100)); x.lineTo(x1, Y(lim / 100)); x.stroke(); x.setLineDash([]);
    text(x, `limit ${lim}%`, x1 - 4, Y(lim / 100) - 9, C.red, 11, 'right');
  }
  if (!s.reveal) { text(x, 'trace: ? (check to see)', W / 2, H / 2, C.dim, 14, 'center'); return; }
  x.strokeStyle = C.cyan; x.lineWidth = 2; x.beginPath(); x.moveTo(X(-1.5), Y(1)); x.lineTo(X(0), Y(1));
  for (let sec = 0; sec <= tmax; sec += 0.1) x.lineTo(X(sec), Y(Math.exp(-sec / 1.5)));
  x.stroke(); x.lineWidth = 1;
  const v = Math.exp(-t / 1.5), pct = Math.round(v * 1000) / 10;
  x.beginPath(); x.arc(X(t), Y(v), 6, 0, Math.PI * 2); x.fillStyle = C.gold; x.fill();
  const good = lim ? pct < lim : pct >= 25;
  text(x, `trace left: ${pct}%  (e^(−${t}/1.5))`, 14, 16, good ? C.green : C.gold, 14);
}
function neuroRound(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const p = s.params, gap = s.extra?.gap ?? 0, da = s.extra?.da ?? 0, tmax = 2 + 10 + p.cs;
  const x0 = 20, x1 = W - 20, y0 = H - 30, y1 = 40, X = (sec: number) => x0 + (sec / tmax) * (x1 - x0), Y = (v: number) => y0 - v * (y0 - y1);
  const bs = 2 + gap, dS = bs + da;
  x.fillStyle = 'rgba(255,138,58,0.3)'; x.fillRect(X(0), y1, X(2) - X(0), y0 - y1);
  x.fillStyle = 'rgba(59,130,246,0.3)'; x.fillRect(X(bs), y1, X(bs + p.cs) - X(bs), y0 - y1);
  x.fillStyle = 'rgba(255,201,74,0.6)'; x.fillRect(X(dS), y1, X(dS + p.pulse) - X(dS), y0 - y1);
  text(x, '🟠', X(1), y1 - 10, C.orange, 12, 'center'); text(x, `air ${gap} s`, (X(2) + X(bs)) / 2, y1 - 10, C.dim, 12, 'center');
  text(x, '🔵 4 s', X(bs + 2), y1 - 10, NB, 12, 'center'); text(x, '🍬', X(dS + 0.5), y0 + 14, C.gold, 12, 'center');
  x.strokeStyle = C.dim; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y0); x.stroke();
  if (!s.reveal) return;
  const tr = (t: number) => Math.exp(-t / p.tau);
  x.lineWidth = 2; x.strokeStyle = C.orange; x.beginPath(); x.moveTo(X(0), Y(1));
  for (let t = 2; t <= tmax; t += 0.1) x.lineTo(X(t), Y(tr(t - 2)));
  x.stroke(); x.strokeStyle = NB; x.beginPath(); x.moveTo(X(bs), Y(0));
  for (let t = bs; t <= bs + p.cs; t += 0.1) x.lineTo(X(t), Y(1 - tr(t - bs)));
  x.stroke(); x.lineWidth = 1;
  const o = Math.round(tr(gap + da) * 1000) / 10, b = Math.round((1 - tr(da)) * 1000) / 10;
  text(x, `at 🍬: 🔵 ${b}%  🟠 ${o}%`, W - 16, 16, b >= p.build && o < p.leak ? C.green : C.red, 14, 'right');
}
function neuroTmaze(x: CanvasRenderingContext2D, W: number, H: number, s: SimState) {
  const p = s.params, nA = p.nA ?? 0, nB = p.nB ?? 0, mode = p.slider ?? 0, colA = NB, colB = p.teal ? TEAL : C.orange;
  const cx = W / 2, armW = Math.min(150, W * 0.3), armH = 54, top = 28, stemW = 46;
  x.fillStyle = '#16203a';
  x.fillRect(cx - armW - stemW / 2, top, armW, armH); x.fillRect(cx + stemW / 2, top, armW, armH); x.fillRect(cx - stemW / 2, top, stemW, H - top - 26);
  x.strokeStyle = colA; x.strokeRect(cx - armW - stemW / 2, top, armW, armH); x.strokeStyle = colB; x.strokeRect(cx + stemW / 2, top, armW, armH);
  text(x, '🔵 blue', cx - armW / 2 - stemW / 2, top - 12, colA, 13, 'center');
  text(x, p.teal ? '🩵 teal' : '🟠 orange', cx + stemW / 2 + armW / 2, top - 12, colB, 13, 'center');
  const dots = (n: number, x0: number, col: string, ghost = false) => {
    const per = 10, d = Math.min(12, (armW - 8) / per);
    for (let i = 0; i < Math.min(n, 30); i++) {
      x.beginPath(); x.arc(x0 + 6 + (i % per) * d + d / 2, top + 8 + Math.floor(i / per) * d + d / 2, d * 0.36, 0, Math.PI * 2);
      if (ghost) { x.strokeStyle = col; x.stroke(); } else { x.fillStyle = col; x.fill(); }
    }
  };
  const lx = cx - armW - stemW / 2, rx = cx + stemW / 2;
  if (mode === 2) { // Cadet: blue is given, the slider guesses orange
    const v = Math.max(0, Math.round(s.value));
    dots(nA, lx, colA); dots(v, rx, colB, !s.reveal);
    text(x, `${nA}`, lx + armW / 2, top + armH + 14, colA, 14, 'center'); text(x, `${v}?`, rx + armW / 2, top + armH + 14, colB, 14, 'center');
    if (s.reveal) { const ok = nA + v === nA + nB; text(x, ok ? `✔ ${nA} + ${v} = ${nA + nB} flies` : `✘ ${nA} + ${v} = ${nA + v}, but ${nA + nB} flies were tested`, cx, H - 10, ok ? C.green : C.red, 14, 'center'); }
    return;
  }
  const n = nA + nB, pi = n ? (nA - nB) / n : 0;
  if (mode === 1 || s.reveal) {
    dots(nA, lx, colA); dots(nB, rx, colB);
    text(x, `n_A = ${nA}`, lx + armW / 2, top + armH + 14, colA, 13, 'center'); text(x, `n_B = ${nB}`, rx + armW / 2, top + armH + 14, colB, 13, 'center');
  } else { text(x, '?', lx + armW / 2, top + armH / 2, C.dim, 22, 'center'); text(x, '?', rx + armW / 2, top + armH / 2, C.dim, 22, 'center'); }
  // PI gauge −1 … +1
  const gx0 = 30, gx1 = W - 30, gy = H - 16, G = (v: number) => gx0 + ((v + 1) / 2) * (gx1 - gx0);
  x.strokeStyle = C.dim; x.beginPath(); x.moveTo(gx0, gy); x.lineTo(gx1, gy); x.stroke();
  text(x, '−1', gx0, gy - 10, C.dim, 11, 'center'); text(x, '0', G(0), gy - 10, C.dim, 11, 'center'); text(x, '+1', gx1, gy - 10, C.dim, 11, 'center');
  if (mode === 1) { x.fillStyle = C.gold; x.beginPath(); x.arc(G(Math.max(-1, Math.min(1, s.value))), gy, 6, 0, Math.PI * 2); x.fill(); text(x, `your PI ${Math.round(s.value * 100) / 100}`, 14, 14, C.gold, 13); }
  if (s.reveal) { x.fillStyle = C.green; x.beginPath(); x.arc(G(pi), gy, 5, 0, Math.PI * 2); x.fill(); text(x, `PI = (${nA} − ${nB}) ÷ ${n} = ${Math.round(pi * 100) / 100}`, W - 14, 14, C.green, 13, 'right'); }
}

/** Slider settings for the free "see how it works" picture in a lesson. */
export function lessonSlider(sim: SimId, p: Record<string, number>): { key: string; label: string; min: number; max: number; step: number; start: number; unit?: string } {
  switch (sim) {
    case 'circuit': return { key: 'panels', label: 'Solar panels', min: 0, max: Math.max(8, Math.ceil((p.machines * p.need) / p.perPanel) + 3), step: 1, start: 1 };
    case 'molecules': return { key: 'water', label: 'Water molecules', min: 2, max: 12, step: 2, start: p.water ?? 2 };
    case 'growth': return { key: 'water', label: 'Water', min: 0, max: 10, step: 1, start: p.water ?? 3 };
    case 'thermo': {
      if (!p.energy) return { key: 'heat', label: 'Heater (heat steps)', min: 0, max: 30, step: 1, start: 0, unit: '°C' };
      const warm = (p.mass || 1) * 2.1 * -p.start, all = warm + (p.mass || 1) * 334; // Engineer: warm the ice; Scientist (melt): warm + melt, a bit more to warm the water
      return { key: 'heat', label: 'Heater energy (kJ)', min: 0, max: Math.ceil((p.melt ? all * 1.12 : warm * 2.4) / 10) * 10, step: 1, start: 0, unit: 'kJ' };
    }
    case 'area': if (p.dome) return { key: 'radius', label: 'Dome radius (m)', min: 1, max: 12, step: 1, start: 2 };
      return { key: 'length', label: 'Length', min: 1, max: 12, step: 1, start: p.length ?? 4 };
    case 'turret': return { key: 'angle', label: 'Turn (degrees)', min: 0, max: 360, step: 15, start: 0 };
    case 'bolt': return { key: 'speed', label: 'Bolt speed (m/s)', min: 1, max: 40, step: 1, start: p.speed ?? 10 };
    case 'cannon': return { key: 'angle', label: 'Angle (degrees)', min: 5, max: 85, step: 1, start: 30 };
    case 'powerplan': return { key: 'panels', label: 'Solar panels', min: 0, max: 10, step: 1, start: 2 };
    case 'payoff': return { key: 'give', label: 'Coins YOU put in', min: 0, max: p.budget ?? 10, step: p.step ?? 1, start: 0 };
    case 'triz': return { key: 'size', label: 'Landing Pad size', min: 1, max: 10, step: 1, start: 5 };
    case 'neuro':
      if (p.mode === 0) return { key: 'pct', label: 'Kenyon cells lit per smell', min: 1, max: 50, step: 1, start: 30, unit: '%' };
      if (p.mode === 1) return { key: 'k', label: 'Pairings (smell + dopamine)', min: 0, max: 8, step: 1, start: 0 };
      if (p.mode === 2) return { key: 't', label: 'Dopamine delay after the smell', min: 0, max: 8, step: 0.5, start: 0, unit: 's' };
      return { key: 'pi', label: 'PI', min: -1, max: 1, step: 0.1, start: 0 };
  }
}
