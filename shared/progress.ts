// 📈 Progress: the week in numbers, the weekly "Molly Week" streak and goals (set by the child or a linked parent).
// They play on weekends, so the streak is WEEKLY: 5 right Lab answers in a week keep it going.
export const WEEK_TASKS = 5;
/** Monday-based week key, e.g. "2026-W45". */
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(), w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
/** The week before a week key. */
export function prevWeek(k: string) { const [y, w] = k.split('-W').map(Number); const d = new Date(Date.UTC(y, 0, 4 + (w - 1) * 7 - 7)); return weekKey(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
/** Start (local midnight Monday) of the current week. */
export function weekStart(d = new Date()) { const s = new Date(d.getFullYear(), d.getMonth(), d.getDate()); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); return s; }

export interface Goal { tasks: number; reward: string; by: string; week: string; done?: boolean }
export interface WeekStats { min: number; tasks: number; tries: number; stars: number; gearCoins: number; toyOk: number; tunes: number; calls: number; /** 🪰 Neuro Lab experiments that succeeded */ neuro?: number }
export interface ProgressView {
  name: string; week: WeekStats; mastery: Record<string, number>;
  streak: number; freezes: number; weekCount: number; goal?: Goal; mistakes: [string, number][]; parent?: string;
}
/** The streak as it stands: it counts while this week or last week was a Molly Week (or a freeze can still save it). */
export function effectiveStreak(W: { last?: string; streak: number; freezes: number } | undefined, wk = weekKey()) {
  if (!W?.last) return 0;
  if (W.last === wk || W.last === prevWeek(wk)) return W.streak;
  if (W.freezes > 0 && W.last === prevWeek(prevWeek(wk))) return W.streak;
  return 0;
}
/** Milestones of the weekly streak: a badge, and a freeze (skip one week without losing the streak). */
export const STREAK_BADGES: [number, string][] = [[2, '🥉'], [4, '🥈'], [8, '🥇'], [16, '🏆']];
export const badgeOf = (streak: number) => [...STREAK_BADGES].reverse().find(([n]) => streak >= n)?.[1] ?? '';
