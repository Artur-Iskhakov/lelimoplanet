import { describe, expect, it } from 'vitest';
import { buildingCard } from '../../shared/buildingInfo';
import type { Placed } from '../../shared/buildings';

const P = (id: number, type: Placed['type'], x: number, z: number, extra: Partial<Placed> = {}): Placed => ({ id, type, x, z, rot: 0, owner: 'lev', ...extra });
const txt = (c: ReturnType<typeof buildingCard>) => c.lines.map(l => l.text).join('\n');

describe('🏗️ building card', () => {
  it('a running machine shows its watts; a starving one says how much is missing', () => {
    const team = [P(1, 'solar', 0, 0), P(2, 'oxygen', 4, 0), P(3, 'oxygen', 0, 4), P(4, 'oxygen', 4, 4), P(5, 'oxygen', -4, 0), P(6, 'oxygen', -4, -4)];
    const ok = buildingCard(team[1], team, false, true);
    expect(txt(ok)).toMatch(/Needs 200 W — ✔ running/);
    const bigTeam = [...team, P(7, 'pump', 2, -4), P(8, 'pump', -2, 6)];
    const starving = buildingCard(bigTeam[7], bigTeam, false, true);
    expect(txt(starving)).toMatch(/only .* spare .*Add a Solar Panel/);
    expect(starving.lines.find(l => /spare/.test(l.text))!.tone).toBe('bad');
  });
  it('no source in range, night without batteries, battery without a panel', () => {
    expect(txt(buildingCard(P(1, 'oxygen', 50, 50), [P(1, 'oxygen', 50, 50), P(2, 'solar', 0, 0)], false, true))).toMatch(/no Solar Panel within 14 m/);
    const s = [P(1, 'solar', 0, 0), P(2, 'oxygen', 3, 0)];
    expect(txt(buildingCard(s[0], s, true, true))).toMatch(/No Battery within 14 m/);
    expect(txt(buildingCard(P(3, 'battery', 60, 0), [...s, P(3, 'battery', 60, 0)], true, true))).toMatch(/can't charge/);
  });
  it('the grid numbers of a panel, tuning and the next Mk', () => {
    const team = [P(1, 'solar', 0, 0), P(2, 'oxygen', 4, 0)];
    const c = txt(buildingCard(team[0], team, false, true));
    expect(c).toMatch(/Makes 900 W now/);
    expect(c).toMatch(/900 W made, 200 W used by 1 machine → 700 W spare/);
    expect(c).toMatch(/E: tune it/);
    expect(c).toMatch(/Mk II in the Molly Institute \(12 ⭐, 50% mastery\): Solar Panels 1100 W/);
    const tuned = txt(buildingCard({ ...team[0], tunedUntil: Date.now() + 60_000, mk: 3 }, team, false, true));
    expect(tuned).toMatch(/Makes 1\.63 kW now/); // 1300 × 1.25
    expect(tuned).toMatch(/Tuned/); expect(tuned).toMatch(/Mk III — the best/);
  });
  it('broken / damaged buildings and other teams', () => {
    expect(txt(buildingCard(P(1, 'wall', 0, 0, { hp: 0 }), [], false, true))).toMatch(/BROKEN/);
    const d = buildingCard(P(1, 'turret', 0, 0, { hp: 30 }), [], false, false);
    expect(d.hp).toBe(30); expect(txt(d)).toMatch(/Damaged: 30\//); expect(txt(d)).toMatch(/up to 16 m/);
    expect(txt(d)).not.toMatch(/Mk II|tune/); // not mine: no learning hints
  });
});

it('🪱 the Worm Terrarium card says how to play, that real pets are not tapped, and that the worms are safe when it breaks', () => {
  const d = P(1, 'terrarium', 0, 0);
  expect(txt(buildingCard(d, [d], false, true))).toMatch(/tap the glass[\s\S]*real pets: just look[\s\S]*bigger than real/);
  const broken = txt(buildingCard({ ...d, hp: 0 }, [], false, true));
  expect(broken).toMatch(/worms are safe/); expect(broken).not.toMatch(/tap the glass/);
});
