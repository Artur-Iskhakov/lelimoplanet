// Checks for "design" tasks: there are several right answers, so we check rules instead of one number.
import type { DesignCheck } from './types';

export interface DesignResult { ok: boolean; notes: string[] }

export function checkDesign(check: DesignCheck, p: Record<string, number>, v: number[]): DesignResult {
  const notes: string[] = [];
  const need = (cond: boolean, msg: string) => { if (!cond) notes.push(msg); };
  switch (check) {
    case 'powerPlan': { // v = [panels, batteries]
      const [pan, bat] = v;
      need(pan * p.perPanel >= p.dayNeed, `Daytime: ${pan} × ${p.perPanel} W = ${pan * p.perPanel} W, but the base needs ${p.dayNeed} W.`);
      need(bat * p.perBattery >= p.nightNeed, `Night: ${bat} × ${p.perBattery} W = ${bat * p.perBattery} W, but the base needs ${p.nightNeed} W.`);
      need(bat === 0 || pan >= 1, 'A battery needs a Solar Panel near it to charge in the day.');
      need(pan * p.costPanel + bat * p.costBattery <= p.budget, `Cost ${pan * p.costPanel + bat * p.costBattery} coins — more than your budget of ${p.budget}.`);
      break;
    }
    case 'floorPlan': { // v = [length, width]
      const [l, w] = v;
      need(l * w === p.area, `${l} × ${w} = ${l * w} m², but the floor must be exactly ${p.area} m².`);
      need(l >= p.minSide && w >= p.minSide, `Both sides must be at least ${p.minSide} m (a corridor is too narrow to live in).`);
      need(l <= p.maxSide && w <= p.maxSide, `The plot is only ${p.maxSide} m × ${p.maxSide} m.`);
      break;
    }
    case 'aimPair': { // v = [angle1, angle2]
      const range = (th: number) => (p.speed ** 2 * Math.sin((2 * th * Math.PI) / 180)) / p.g;
      const hit = (th: number) => Math.abs(range(th) - p.target) <= Math.max(0.6, p.target * 0.012);
      need(hit(v[0]), `Angle ${v[0]}° lands at ${Math.round(range(v[0]) * 10) / 10} m — not on the target (${p.target} m).`);
      need(hit(v[1]), `Angle ${v[1]}° lands at ${Math.round(range(v[1]) * 10) / 10} m — not on the target (${p.target} m).`);
      need((v[0] - 45) * (v[1] - 45) < 0, 'Find two DIFFERENT angles: one low shot (below 45°) and one high shot (above 45°).');
      break;
    }
    case 'fairShare': { // v = contributions of the scouts
      const sum = v.reduce((a, b) => a + b, 0), spread = Math.max(...v) - Math.min(...v);
      need(sum === p.target, `Together ${v.join(' + ')} = ${sum}, but the shield needs exactly ${p.target}.`);
      need(spread <= p.spread, `Not fair: ${Math.max(...v)} − ${Math.min(...v)} = ${spread}, more than ${p.spread}.`);
      break;
    }
    case 'trainProtocol': { // v = [clean-air gap after the control smell, dopamine start after the CS begins], seconds
      const [gap, da] = v, tr = (t: number) => Math.exp(-t / p.tau), pct = (x: number) => Math.round(x * 1000) / 10;
      const blue = 1 - tr(da), orange = tr(gap + da);
      need(blue * 100 >= p.build, `Blue's trace is only ${pct(blue)}% when the dopamine starts — it needs ${p.build}%. Start the dopamine later.`);
      need(orange * 100 < p.leak, `Orange's trace is still ${pct(orange)}% when the dopamine starts — it must be below ${p.leak}%. More clean air!`);
      need(da + p.pulse <= p.cs, `The dopamine pulse ends at ${da + p.pulse} s, but blue stops at ${p.cs} s. Start it earlier.`);
      need(gap <= p.maxGap, `A ${gap} s gap is longer than ${p.maxGap} s — the round takes too long.`);
      break;
    }
    case 'greenhouseMix': { // v = [light, water, co2]
      const g = Math.min(v[0], v[1], v[2]), total = v[0] + v[1] + v[2];
      need(g >= p.target, `Growth is the smallest of the three = ${g}. It must be at least ${p.target}.`);
      need(total <= p.budget, `You used ${total} units, but you only have ${p.budget}.`);
      break;
    }
  }
  return { ok: notes.length === 0, notes };
}
