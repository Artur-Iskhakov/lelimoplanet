// ⚡ Molly Arcade — a 60-second mental-maths race against Dr. Molly's ghost (Synthesis "arcade" style).
// Fast, short questions built on the topics of the Lab (times tables, watts, oxygen, percentages).
// Molly's pace adapts to YOUR best score, so the race is always close. Winning pays a few Molly Stars (a few times a day).
// It does NOT count as a Lab task (the Saturday metric stays honest) — it is practice for speed.
import type { Level } from './learning/types';

export const ARCADE_SECONDS = 60;
export const ARCADE_WIN_STARS = 2;
export const ARCADE_STAR_WINS_PER_DAY = 3;
export const ARCADE_QUESTIONS = 40; // more than anyone answers in 60 s

/** q is the whole question as the player reads it: it has exactly one "?" (the client prints it as it is and adds nothing). */
export interface ArcadeQ { q: string; a: number }

/** small seeded random (mulberry32) so the server and tests get the same questions */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function arcadeQuestion(level: Level, r: () => number): ArcadeQ {
  const n = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const k = r();
  if (level === 0) { // Cadet: times tables, adding, simple watts
    if (k < 0.45) { const a = n(2, 10), b = n(2, 10); return { q: `${a} × ${b} = ?`, a: a * b }; }
    if (k < 0.7) { const a = n(11, 60), b = n(5, 39); return { q: `${a} + ${b} = ?`, a: a + b }; }
    if (k < 0.85) { const b = n(2, 9), a = b * n(2, 9); return { q: `${a} ÷ ${b} = ?`, a: a / b }; }
    const p = n(2, 6); return { q: `${p} panels × 100 W = ? W`, a: p * 100 };
  }
  if (level === 1) { // Engineer: bigger tables, watts, simple percent, P = V × I
    if (k < 0.3) { const a = n(6, 15), b = n(6, 15); return { q: `${a} × ${b} = ?`, a: a * b }; }
    if (k < 0.5) { const p = n(2, 9), w = [200, 250, 300, 900][n(0, 3)]; return { q: `${p} × ${w} W = ? W`, a: p * w }; }
    if (k < 0.7) { const pc = [10, 20, 25, 50][n(0, 3)], x = n(2, 20) * 20; return { q: `${pc}% of ${x} = ?`, a: (pc * x) / 100 }; }
    if (k < 0.85) { const v = [12, 24, 230][n(0, 2)], i = n(2, 10); return { q: `P = ${v} V × ${i} A = ? W`, a: v * i }; }
    const b = n(3, 12), a = b * n(3, 12); return { q: `${a} ÷ ${b} = ?`, a: a / b };
  }
  // Scientist: percent change, unit conversions, squares, efficiency
  if (k < 0.25) { const a = n(11, 25); return { q: `${a}² = ?`, a: a * a }; }
  if (k < 0.45) { const kw = n(1, 9) / 2; return { q: `${kw} kW = ? W`, a: kw * 1000 }; }
  if (k < 0.65) { const e = [20, 25, 40, 50][n(0, 3)], inp = n(2, 10) * 100; return { q: `${e}% efficient, ${inp} J in → ? J out`, a: (e * inp) / 100 }; }
  if (k < 0.85) { const s = n(2, 12) * 5, t = n(2, 6); return { q: `${s} m/s for ${t} s = ? m`, a: s * t }; }
  const b = n(6, 19), a = b * n(6, 19); return { q: `${a} ÷ ${b} = ?`, a: a / b };
}

/** How a question is shown: "7 × 8 = ?" — but a question that already asks ("3 × 200 W = ? W") stays as it is. */
export const arcadeText = (q: string) => (q.includes('?') ? q : `${q} = ?`);

export function arcadeSet(level: Level, seed: number, count = ARCADE_QUESTIONS): ArcadeQ[] {
  const r = rng(seed), out: ArcadeQ[] = [];
  for (let i = 0; i < count; i++) {
    let q = arcadeQuestion(level, r);
    for (let t = 0; t < 5 && out.length && out[out.length - 1].q === q.q; t++) q = arcadeQuestion(level, r); // no twin in a row
    out.push(q);
  }
  return out;
}

/** How many Molly answers in 60 s: one more than your best (so you must beat yourself), between 6 and 30. */
export const mollyTarget = (best: number, level: Level) => Math.max([6, 5, 4][level], Math.min(30, (best || [7, 6, 5][level]) + 1));

/** "YYYY-MM-DD" in local server time — the daily star cap resets every day. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
