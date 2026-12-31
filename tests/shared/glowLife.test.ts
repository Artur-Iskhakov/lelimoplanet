// 🌗 The life of Glowside (docs/specs/glowside.md, slice 3b): places, rules of the server, science texts.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.LEO_GLOWSIDE = '1'; });

import { BURROWS, CALL_FLOWERS, CREATURES, FLOCKS, FLOWERS, PAIRS, callStep, callView, canFind, pairAt } from '../../shared/glowLife';
import { FLIP_STONES } from '../../shared/glowside';
import { PLACES } from '../../shared/glowFinds';
import { parseClientMsg } from '../../shared/schema';
import { heightAt, slopeAt } from '../../shared/terrain';
import { resolveCollision } from '../../shared/world';

describe('where they live', () => {
  it('on dry, flat, free ground near a stone, apart from each other and from the six places', () => {
    const all = [...FLOWERS, ...BURROWS, ...FLOCKS];
    for (const [n, p] of all.entries()) {
      const at = `${n}: ${p.x},${p.z}`, c = resolveCollision(p.x, p.z, 0.6);
      expect(heightAt(p.x, p.z), at).toBeGreaterThan(0.8); expect(slopeAt(p.x, p.z), at).toBeLessThan(0.35); expect(Math.hypot(c.x - p.x, c.z - p.z), at).toBeLessThan(0.01);
      const d = Math.min(...FLIP_STONES.map(s => Math.hypot(s.x - p.x, s.z - p.z))); expect(d, at).toBeGreaterThan(8); expect(d, at).toBeLessThan(40);
      for (const [m, q] of all.entries()) if (m !== n) expect(Math.hypot(q.x - p.x, q.z - p.z), at).toBeGreaterThan(7);
      for (const q of Object.values(PLACES)) expect(Math.hypot(q.x - p.x, q.z - p.z), at).toBeGreaterThan(20);
    }
    expect([FLOWERS.length, BURROWS.length, FLOCKS.length, PAIRS.length, CREATURES]).toEqual([12, 4, 3, 4, 7]);
  });
  it('a sign stands at the same spot as its twin, one near every stone', () => {
    expect(new Set(PAIRS.map(p => { const a = pairAt(p); return FLIP_STONES.findIndex(s => Math.hypot(s.x - a.x, s.z - a.z) < 40); })).size).toBe(4);
  });
});

describe('the rules', () => {
  it('a find needs to be near; the groups are met beside a flower', () => {
    const f = FLOWERS[3], b = BURROWS[1];
    expect(canFind('flower', 3, f.x + 5, f.z)).toBe(true); expect(canFind('flower', 3, f.x + 7, f.z)).toBe(false); expect(canFind('flower', 99, 0, 0)).toBe(false);
    expect(canFind('life', 1, b.x + 9, b.z)).toBe(true); expect(canFind('life', 1, b.x + 15, b.z)).toBe(false);
    expect(canFind('life', 5, f.x + 10, f.z)).toBe(true); expect(canFind('life', 5, 200, 200)).toBe(false); expect(canFind('life', 7, f.x, f.z)).toBe(false);
  });
  it('the call: after the first flower, "no" rests until the next day, three different flowers, then never again', () => {
    const [a, b, c] = FLOWERS;
    expect(callView(undefined, 0, 'd1')).toBeNull(); expect(callView(undefined, 1, 'd1')).toMatchObject({ s: 'offer' });
    const no = callStep(undefined, 1, 'd1', 'no', -1, 0, 0)!; expect(callView(no, 1, 'd1')).toBeNull(); expect(callStep(no, 1, 'd1', 'yes', -1, 0, 0)).toBeNull(); expect(callView(no, 1, 'd2')).toMatchObject({ s: 'offer' });
    expect(callStep(undefined, 1, 'd1', 'led', 0, a.x, a.z)).toBeNull(); // nobody said yes
    let s = callStep(undefined, 1, 'd1', 'yes', -1, 0, 0)!;
    expect(callStep(s, 1, 'd1', 'led', 0, a.x + 30, a.z)).toBeNull(); // too far
    s = callStep(s, 1, 'd1', 'led', 0, a.x, a.z)!; expect(callStep(s, 1, 'd1', 'led', 0, a.x, a.z)).toBeNull(); // the same flower twice
    expect(callStep(s, 1, 'd1', 'no', -1, 0, 0)).toEqual({ s: 'no', day: 'd1', led: [0] }); // it can be left…
    expect(callStep({ s: 'no', day: 'd1', led: [0] }, 1, 'd2', 'yes', -1, 0, 0)).toEqual({ s: 'on', led: [0] }); // …and goes on where it was
    s = callStep(s, 1, 'd1', 'led', 1, b.x, b.z)!; expect(s.s).toBe('on'); s = callStep(s, 1, 'd9', 'led', 2, c.x, c.z)!; expect(s).toEqual({ s: 'done', led: [0, 1, 2] });
    expect(s.led!.length).toBe(CALL_FLOWERS);
    for (const act of ['yes', 'no', 'led'] as const) expect(callStep(s, 12, 'd30', act, 3, FLOWERS[3].x, FLOWERS[3].z)).toBeNull();
  });
  it('messages: only known kinds and numbers', () => {
    expect(parseClientMsg('{"t":"glowFind","k":"flower","i":11}')).toBeTruthy(); expect(parseClientMsg('{"t":"glowFind","k":"life","i":6}')).toBeTruthy(); expect(parseClientMsg('{"t":"glowCall","act":"led","i":2}')).toBeTruthy(); expect(parseClientMsg('{"t":"glowCall","act":"no"}')).toBeTruthy();
    for (const bad of ['{"t":"glowFind","k":"life","i":7}', '{"t":"glowFind","k":"pearl","i":1}', '{"t":"glowFind","k":"flower","i":12}', '{"t":"glowFind","k":"flower","i":1,"x":2}', '{"t":"glowCall","act":"pay"}', '{"t":"glowCall","act":"led","i":-1}']) expect(parseClientMsg(bad), bad).toBeNull();
  });
});

describe('science claims of this slice', () => {
  const reg: Record<string, any>[] = JSON.parse(readFileSync('science/claims.json', 'utf8'));
  const ui = readFileSync('client/src/ui/glowFinds.tsx', 'utf8') + readFileSync('client/src/ui/glowside.tsx', 'utf8'), spec = readFileSync('docs/specs/glowside.md', 'utf8');
  const LABEL = { 'glow-bee-uv': 'REAL', 'glow-flower-guides': 'REAL', 'glow-flies-uv': 'REAL', 'glow-snake-warm': 'REAL', 'glow-flower-light': 'MODEL', 'glow-warm-light': 'MODEL' };
  it('the same sentence in the game, the spec and the registry, with its label and an outside source', () => {
    for (const [id, label] of Object.entries(LABEL)) {
      const c = reg.find(x => x.id === id)!; expect(c, id).toBeTruthy(); expect(c.label).toBe(label); expect(c.source_url).toMatch(/^https:\/\/(www\.fs\.usda\.gov|pmc\.ncbi\.nlm\.nih\.gov|pubmed\.ncbi\.nlm\.nih\.gov)\//);
      expect(ui.includes(`{ claim: '${id}', line: '${c.claim}' }`), id).toBe(true); expect(spec.includes(`"${c.claim}"`), id).toBe(true);
    }
    const f = reg.find(x => x.id === 'glow-life-local')!; expect(f.label).toBe('FICTION'); expect(ui.includes(f.claim.replace('Made up: t', 'T'))).toBe(true); expect(spec.includes(`"${f.claim}"`)).toBe(true);
  });
  it('sentences that must not appear', () => { for (const bad of [/this is how a bee sees/i, /all flowers have/i, /through walls/i, /bee vision/i, /snake vision/i, /ultraviolet light \(9\)/i]) expect(ui, String(bad)).not.toMatch(bad); });
});
