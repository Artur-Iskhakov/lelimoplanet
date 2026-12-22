// VS-13: the little path logic (U9-U13, U20): cards and shapes, the 8 s untimed-style NOW! window, the nudge, the
// 6-picture result and its spoken count, and that every line stands on a claim in science/claims.json.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ExperimentRunner } from '../../client/src/neuro/experiments';
import { LINES, LITTLE_CARDS, RESULT_CLAIMS, LITTLE_CHOICES, LITTLE_WINDOW_MS, SMELL_SHAPE, choiceOf, filledCount, isLittlePath, lineForNarration, nudgeFor, resultLine, resultPictures, smellShape } from '../../client/src/neuro/little';
import { World } from '../../client/src/neuro/world';
import { FLY_LINES, PLANNED_CLAIMS } from '../../client/src/neuro/flySchoolText';

const ids = new Set((JSON.parse(readFileSync('science/claims.json', 'utf8')) as { id: string }[]).map(c => c.id));

function motorOf(w: World) {
  const s = w.sense(), d = w.drives();
  return { mn9: s.spiking.sugar * 0.6, gf: Math.max(s.spiking.loomL, s.spiking.loomR) > 60 ? 60 : 0, groom: 0, walkL: d.walkL, walkR: d.walkR, turnL: d.steerL, turnR: d.steerR, back: 0 };
}

describe('little path: cards and shapes (U10)', () => {
  it('three cards: shadow -> jump, sugar -> eat, teach Blue', () => {
    expect(LITTLE_CARDS.map(c => c.goal)).toEqual(['escape', 'findFood', 'conditionOdor']);
    expect(LITTLE_CARDS[2].odor).toBe('blue');
    expect(LITTLE_CARDS[2].trials).toBe(LITTLE_CHOICES);
  });
  it('Blue = circle, Orange = triangle, Teal = square: three different shapes', () => {
    expect(smellShape('blue')).toBe('circle'); expect(smellShape('orange')).toBe('triangle'); expect(smellShape('teal')).toBe('square');
    expect(new Set(Object.values(SMELL_SHAPE)).size).toBe(3);
  });
});

describe('little path: who is little (U9, R7)', () => {
  it('?path=little or a little profile opens it; the grown-ups fold turns it off', () => {
    expect(isLittlePath({ query: 'little', linkLittle: false, grown: false })).toBe(true);
    expect(isLittlePath({ query: null, linkLittle: true, grown: false })).toBe(true);
    expect(isLittlePath({ query: null, linkLittle: false, grown: false })).toBe(false);
    expect(isLittlePath({ query: 'full', linkLittle: false, grown: false })).toBe(false);
    expect(isLittlePath({ query: 'little', linkLittle: true, grown: true })).toBe(false);
  });
});

describe('little path: the result is 6 pictures (U13)', () => {
  it('always 6 pictures; filled = the trained smell, outline = the other or no choice', () => {
    const c = ['cs', 'cs', 'other', 'cs', 'none', 'cs'] as const;
    const p = resultPictures(c);
    expect(p).toHaveLength(6);
    expect(p.filter(x => x === 'filled')).toHaveLength(filledCount(c));
    expect(filledCount(c)).toBe(4);
    expect(resultPictures([])).toEqual(Array(6).fill('outline'));
    expect(resultPictures(['cs', 'cs', 'cs', 'cs', 'cs', 'cs', 'cs'])).toHaveLength(6);
  });
  it('the spoken count equals the filled count, and has no % or PI', () => {
    for (let n = 0; n <= 6; n++) {
      const choices = Array.from({ length: 6 }, (_, i) => (i < n ? 'cs' : 'other')) as ('cs' | 'other')[];
      const en = resultLine('en', 'Blue', filledCount(choices));
      expect(en).toBe(`Our model fly went to Blue ${n} times out of 6.`);
      for (const lang of ['en', 'ru'] as const) { const t = resultLine(lang, 'Blue', n); expect(t).not.toMatch(/%|\bPI\b|perfect|learned/i); expect(t).toContain(String(n)); }
    }
  });
  it('a choice maps to cs / other / none', () => {
    expect(choiceOf('blue', 'blue')).toBe('cs'); expect(choiceOf('orange', 'blue')).toBe('other');
    expect(choiceOf('none', 'blue')).toBe('none'); expect(choiceOf(undefined, 'blue')).toBe('none');
  });
});

describe('little path: untimed NOW! and the nudge (U11)', () => {
  it('nudge: 0 misses nothing, 1 pulse, 2 or more Molly helps', () => {
    expect([0, 1, 2, 3].map(nudgeFor)).toEqual(['none', 'pulse', 'help', 'help']);
  });
  it('the window is at least 8 s in the little path and 2.5 s by default', () => {
    expect(LITTLE_WINDOW_MS).toBeGreaterThanOrEqual(8000);
    const win = (windowMs?: number) => {
      const w = new World({ seed: 4 }); const r = new ExperimentRunner(); r.start('conditionOdor', { baseline: false, windowMs });
      let ms = 0;
      for (let i = 0; i < 70 * 90 && r.state().phase !== 'test'; i++) { w.update(33, motorOf(w)); if (r.state().dopamineWindow?.active) ms += 33; r.tick(33, w, null, { pam: 0, ppl1: 0 }); }
      return ms / 3; // 3 rounds
    };
    expect(win()).toBeLessThan(2700);
    expect(win(LITTLE_WINDOW_MS)).toBeGreaterThan(7800);
  });
  it('a child who never presses: no input at all still reaches the T-maze; miss 1 -> nudge line, miss 2 -> Molly helps', () => {
    const w = new World({ seed: 1 }); const r = new ExperimentRunner();
    r.start('conditionOdor', { odor: 'blue', control: 'orange', baseline: false, trials: 6, windowMs: LITTLE_WINDOW_MS });
    const keys: string[] = []; let gave = 0;
    for (let i = 0; i < 70 * 90 && r.state().phase !== 'test'; i++) {
      w.update(33, motorOf(w));
      const out = r.tick(33, w, null, { pam: 0, ppl1: 0 });
      if (out.pam > 0) gave++;
      keys.push(...r.drainNarration().map(n => n.key));
    }
    expect(r.state().phase).toBe('test');
    const lines = keys.map(lineForNarration);
    expect(lines.filter(l => l === 'nudge')).toHaveLength(1);
    expect(lines.filter(l => l === 'help')).toHaveLength(2);
    expect(gave).toBeGreaterThan(50); // Molly gave the dopamine in rounds 2 and 3
    expect(r.state().missedTotal).toBe(3);
  });
  it('no line shows "missed", "wrong", "fail" or a number of seconds', () => {
    for (const l of Object.values(LINES)) for (const lang of ['en', 'ru'] as const) expect(l[lang]).not.toMatch(/miss|wrong|fail|\d+\s*(s|sec)\b|ошиб|промах/i);
  });
});

describe('little path: lines stand on registry claims (spec §4)', () => {
  it('every claim id exists; every line has EN and RU; no line is long', () => {
    for (const [k, l] of Object.entries(LINES)) {
      expect(l.en.length, k).toBeGreaterThan(0); expect(l.ru.length, k).toBeGreaterThan(0);
      for (const c of l.claims) expect(ids.has(c), `${k}: ${c}`).toBe(true);
      expect(l.en.split(/\s+/).length, k).toBeLessThanOrEqual(14);
    }
  });
  it('the result line is "our model fly" and stands on the model and T-maze claims', () => {
    expect(resultLine('ru', 'Синий', 5)).toBe('Наша модель мушки пошла к запаху «Синий» 5 из 6 раз.');
    for (const c of RESULT_CLAIMS) expect(ids.has(c)).toBe(true);
    expect(RESULT_CLAIMS).toContain('neuro-learning-rule-model');
  });
  it('the child never hears "dopamine" or "T-maze" (those words stay in the grown-ups text)', () => {
    for (const l of Object.values(LINES)) for (const lang of ['en', 'ru'] as const) expect(l[lang]).not.toMatch(/dopamine|t-maze|дофамин|т-лабиринт/i);
  });
  it('registry lists each little line under its claims', () => {
    const reg = JSON.parse(readFileSync('science/claims.json', 'utf8')) as { id: string; where?: string[] }[];
    for (const [k, l] of Object.entries(LINES)) for (const c of l.claims) expect(reg.find(e => e.id === c)?.where, `${k}`).toContain(`client/src/neuro/little.ts#LINES.${k}`);
  });
  it('the made-up smell and the reflex sentence are said', () => {
    expect(LINES.teach.en).toContain('made-up'); expect(LINES.teach.claims).toContain('neuro-made-up-smells');
    expect(LINES.jump.en).toContain('That was a reflex: no learning needed'); expect(LINES.jump.claims).toContain('neuro-giant-fiber-escape-reflex');
  });
});

describe('Fly School: every science line stands on registry claims (FP-15)', () => {
  it('each claim id exists in science/claims.json; a planned id is one of the spec §10 NEW ids (or already in the registry)', () => {
    for (const [k, l] of Object.entries(FLY_LINES) as [string, { claims: readonly string[]; planned?: readonly string[]; labels: readonly string[]; where: string }][]) {
      for (const c of l.claims) expect(ids.has(c), `${k}: ${c}`).toBe(true);
      for (const c of l.planned ?? []) expect(ids.has(c) || (PLANNED_CLAIMS as readonly string[]).includes(c), `${k}: ${c}`).toBe(true);
      expect(l.labels.length, k).toBeGreaterThan(0);
      // a line that says something about the real world or the model must name a claim (now or planned)
      if (l.labels.some(x => x === 'REAL' || x === 'MODEL' || x === 'FICTION')) expect(l.claims.length + (l.planned?.length ?? 0), k).toBeGreaterThan(0);
    }
  });
  it('FS-07: every stage 4-7 line names the claims of spec §15.5; the new id flypet-bitter-ppl1 is in the registry', () => {
    const want: Record<string, string[]> = {
      sugarStart: [], sugarSmell: ['neuro-vinegar-attraction-dm5'], sugarTaste: ['neuro-fact-taste-feet-proboscis', 'neuro-sugar-taste-mn9-feeding'],
      sugarModel: ['neuro-navigation-is-model'], dangerStart: ['neuro-made-up-smells'], dangerHit: ['flypet-bitter-ppl1'],
      dangerCells: ['neuro-pam-reward-ppl1-punish', 'neuro-ppl1-model-note'], dangerResult: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'],
      dangerFold: ['neuro-tmaze-performance-index', 'flypet-bitter-ppl1'], groomStart: [], groomReal: ['neuro-johnston-organ-puff', 'neuro-antennal-grooming-innate'],
      brakeStart: ['neuro-apl-sparse-code'], brakeReal: ['neuro-apl-sparse-code'], brakeOff: ['neuro-apl-off-similar-smells', 'neuro-apl-off-thousands-kc'],
      brakeRow: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'], brakeSame: ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'],
      lvl3: ['flypet-levels'], lvl4: ['flypet-levels'], sniffWhy: ['flypet-field-rules', 'neuro-vinegar-attraction-dm5'], carefulWhy: ['flypet-field-rules'],
    };
    const T = FLY_LINES as Record<string, { claims: readonly string[]; planned?: readonly string[] }>;
    for (const [k, c] of Object.entries(want)) {
      expect([...T[k].claims, ...(T[k].planned ?? [])], k).toEqual(c);
      for (const id of T[k].claims) expect(ids.has(id), `${k}: ${id}`).toBe(true); // in the registry today
      for (const id of T[k].planned ?? []) expect(id, k).toBe('flypet-bitter-ppl1'); // the only id not in the registry yet
    }
    expect(PLANNED_CLAIMS).not.toContain('flypet-bitter-ppl1'); // added to the registry by the producer (science-gate 2026-12-21)
    // the result lines of the two new mazes stand on the same claims as the Blue one
    expect([...FLY_LINES.dangerResult.claims]).toEqual([...RESULT_CLAIMS]); expect([...FLY_LINES.brakeRow.claims]).toEqual([...RESULT_CLAIMS]);
  });
  it('lines reused from the little path keep the little path claims', () => {
    for (const k of ['jump', 'teach', 'hit', 'help', 'test'] as const) {
      expect(FLY_LINES[k].en).toBe(LINES[k].en); expect(FLY_LINES[k].ru).toBe(LINES[k].ru);
      for (const c of LINES[k].claims) expect(FLY_LINES[k].claims).toContain(c);
    }
    expect(FLY_LINES.driveDone.en).toBe(LINES.eat.en);
  });
  it('the child never hears "dopamine" or "optogenetics"; cell names appear only on the wire lines', () => {
    for (const [k, l] of Object.entries(FLY_LINES)) if (l.where === 'spoken') for (const lang of ['en', 'ru'] as const) {
      expect(l[lang], k).not.toMatch(/dopamine|optogenetic|дофамин|оптогенет/i);
      if (!k.startsWith('wire')) expect(l[lang], k).not.toMatch(/P9|DNa02|MDN/);
    }
  });
});
