// Time in Warsaw without dependencies: Intl gives the wall clock, so DST is handled by the runtime.

export const TZ = 'Europe/Warsaw';

export interface WallClock { year: number; month: number; day: number; hour: number; minute: number; weekday: number } // weekday: 1 = Monday … 7 = Sunday

const WD: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function wall(d: Date, tz = TZ): WallClock {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(d);
  const p = (t: string) => parts.find(x => x.type === t)!.value;
  return { year: +p('year'), month: +p('month'), day: +p('day'), hour: +p('hour'), minute: +p('minute'), weekday: WD[p('weekday')] };
}

/** The Saturday this run belongs to, as YYYY-MM-DD (Warsaw). From Saturday 00:00 to Friday 23:59 the "issue" is the coming/current Saturday. */
export function issueDate(d: Date): string {
  const w = wall(d);
  const add = (6 - w.weekday + 7) % 7; // days until Saturday (0 on Saturday)
  const base = Date.UTC(w.year, w.month - 1, w.day + add);
  return new Date(base).toISOString().slice(0, 10);
}

export interface Plan { draftWeekday: number; draftHour: number; publishWeekday: number; publishHour: number; publishMinute: number }
export const DEFAULT_PLAN: Plan = { draftWeekday: 5, draftHour: 20, publishWeekday: 6, publishHour: 9, publishMinute: 0 };

const mins = (weekday: number, hour: number, minute: number) => (weekday - 1) * 1440 + hour * 60 + minute;

/** Is it time to prepare the draft for this week's issue? (Friday from 20:00 until the publish time.) */
export function draftDue(d: Date, p = DEFAULT_PLAN): boolean {
  const w = wall(d);
  const now = mins(w.weekday, w.hour, w.minute);
  return now >= mins(p.draftWeekday, p.draftHour, 0) && now < mins(p.publishWeekday, p.publishHour, p.publishMinute);
}

/** Is it time to publish? Saturday from the publish time until 14:00 (a late start still publishes the same day, never on Sunday). */
export function publishDue(d: Date, p = DEFAULT_PLAN): boolean {
  const w = wall(d);
  const now = mins(w.weekday, w.hour, w.minute);
  return now >= mins(p.publishWeekday, p.publishHour, p.publishMinute) && now < mins(p.publishWeekday, 14, 0);
}
