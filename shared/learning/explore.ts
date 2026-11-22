// 🔭 Molly's challenge in the lesson's Explore tab (Synthesis-style): not just "play with the slider",
// but "put the simulation into THIS state" — the child finds the answer with their hands before the formula.
import type { SimId } from './types';

export interface ExploreGoal {
  /** what Molly asks */
  ask: string;
  /** is the slider value a solution? */
  ok: (v: number) => boolean;
  /** what Molly says when it is solved (the idea behind it) */
  done: (v: number) => string;
}

const NAMES: Record<string, string> = { light: 'light ☀️', water: 'water 💧', co2: 'CO₂ 🌫' };

export function exploreGoal(sim: SimId, p: Record<string, number>): ExploreGoal | null {
  switch (sim) {
    case 'circuit': {
      const total = p.machines * p.need, n = Math.ceil(total / p.perPanel);
      return {
        ask: 'Find the SMALLEST number of panels that runs every machine.',
        ok: v => v === n,
        done: () => `Yes! ${n} × ${p.perPanel} = ${n * p.perPanel}, that is enough for ${total}. With ${n - 1} panels you would have only ${(n - 1) * p.perPanel}.`,
      };
    }
    case 'molecules': {
      const o2 = (p.water ?? 2) / 2 + 1;
      return {
        ask: `Make exactly ${o2} oxygen molecules (O₂).`,
        ok: v => v / 2 === o2,
        done: v => `Yes! ${v} water molecules → ${v} H₂ + ${o2} O₂. Every 2 waters give 1 O₂ — no atom is lost.`,
      };
    }
    case 'growth': {
      const others = (['light', 'co2'] as const).filter(k => p[k] !== undefined);
      const lim = Math.min(...others.map(k => p[k]));
      const who = others.find(k => p[k] === lim) ?? 'light';
      return {
        ask: 'Give the plant JUST enough water so water is not the slowest factor any more — not one drop more.',
        ok: v => v === lim,
        done: () => `Yes! Now ${NAMES[who]} (${lim}) is the limiting factor. More water would not make the plant grow faster.`,
      };
    }
    case 'thermo': {
      const need = -p.start;
      if (need < 0 || need > 30) return null;
      return {
        ask: 'Warm the ice to EXACTLY its melting point.',
        ok: v => v === need,
        done: () => `Yes! ${p.start} °C + ${need} °C = 0 °C. Ice melts at 0 °C.`,
      };
    }
    case 'area': {
      if (p.dome) return null;
      const w = p.width ?? 3, len = Math.min(12, (p.length ?? 4) + 2), A = w * len;
      return {
        ask: `Make a floor with an area of exactly ${A} squares.`,
        ok: v => v * w === A,
        done: () => `Yes! ${len} × ${w} = ${A}. Area = length × width.`,
      };
    }
    case 'turret': {
      const t = p.target ?? 90;
      return {
        ask: 'Turn the turret so it faces the bot.',
        ok: v => ((v - t) % 360 + 360) % 360 === 0,
        done: () => `Yes! ${t}° clockwise. A quarter turn is 90°, a half turn 180°, a full turn 360°.`,
      };
    }
    case 'bolt': {
      const d = p.distance, T = [2, 4, 5, 8, 1].find(t => d % t === 0 && d / t <= 40 && d / t !== p.speed);
      if (!T) return null;
      return {
        ask: `Make the bolt hit the target in exactly ${T} seconds.`,
        ok: v => Math.abs(d / v - T) < 0.05,
        done: v => `Yes! ${d} m ÷ ${v} m/s = ${T} s. Time = distance ÷ speed.`,
      };
    }
    case 'cannon': {
      const v = p.speed, g = p.g, target = p.target;
      const hit = (a: number) => Math.abs((v * v * Math.sin((2 * a * Math.PI) / 180)) / g - target) <= Math.max(1.5, target * 0.03);
      return {
        ask: `Hit the flag at ${target} m.`,
        ok: hit,
        done: a => `HIT at ${a}°! Secret: there is ANOTHER angle that hits too — try ${90 - a}°.`,
      };
    }
    case 'neuro': {
      if (p.mode === 0) {
        const want = p.target ?? 5;
        return {
          ask: `Turn the APL brake so each smell lights up only ${want} of every 100 Kenyon cells — like a real fly.`,
          ok: v => v === want,
          done: () => `Yes! ${want} of every 100 — about ${Math.round((want / 100) * 5177)} of the fly's 5,177 Kenyon cells. Look how few cells the two smells share now: the fly can tell them apart.`,
        };
      }
      if (p.mode === 1) return {
        ask: 'Make the "go away" synapse weaker than one tenth (0.1) with the FEWEST pairings.',
        ok: v => v === 4,
        done: () => 'Yes! 1 → 0.5 → 0.25 → 0.125 → 0.0625: four pairings. Three give 0.125 — not below 0.1 yet.',
      };
      if (p.mode === 2) return {
        ask: 'Find the LONGEST delay that still leaves at least 25% of the smell\'s trace for the dopamine.',
        ok: v => v === 2,
        done: () => 'Yes! e^(−2/1.5) ≈ 26% is left after 2 s. At 2.5 s only 19% is left: the memory would be much weaker.',
      };
      return null;
    }
    case 'payoff': {
      const N = Math.round(p.players), others = p.others * (N - 1);
      if (p.target) {
        const need = p.target - others;
        if (need < 0 || need > p.budget) return null;
        return { ask: `Put in exactly what the shield still needs (it needs ${p.target}).`, ok: v => v === need, done: () => `Yes! ${others} from the others + your ${need} = ${p.target}.` };
      }
      return {
        ask: 'Find how much YOU should put in so the WHOLE TEAM ends with the most coins.',
        ok: v => v === p.budget,
        done: () => `Yes — when everyone puts everything in, the team gets the most (×${p.mult}). But look: YOU alone would keep more by giving 0. That is the puzzle of teamwork!`,
      };
    }
  }
  return null;
}
