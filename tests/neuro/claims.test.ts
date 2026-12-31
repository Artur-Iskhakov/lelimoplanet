// VS-15: every Neuro Lab science string carries a claim id, and every id is in science/claims.json.
// A new string in i18n.ts without a line in claims.ts is also a typecheck error (Record<Key, ...>).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACT_CLAIMS, KEY_CLAIMS, NARR_CLAIMS, NARR_NOT_SCIENCE } from '../../client/src/neuro/claims';
import { NARRATION_EN } from '../../client/src/neuro/experiments';
import { FACTS, NARR, tr, type Key } from '../../client/src/neuro/i18n';
import { WORLD_CARDS, labelFor } from '../../client/src/whySo';

interface Claim { id: string; label: string; source_title: string | null; where?: string[] }
const claims: Claim[] = JSON.parse(readFileSync('science/claims.json', 'utf8'));
const ids = new Set(claims.map(c => c.id));
const LABELS = ['REAL', 'MODEL', 'FICTION', 'GAME_RULE'];
const keys = Object.keys(KEY_CLAIMS) as Key[];

describe('claim ids on Neuro Lab strings', () => {
  it('registry entries have a label and a source', () => {
    for (const c of claims) {
      expect(LABELS, c.id).toContain(c.label);
      // a game rule or a made-up thing may have no paper; a real or model claim must name its source
      if (c.label === 'REAL' || c.label === 'MODEL') expect(c.source_title?.length ?? 0, `${c.id} has no source`).toBeGreaterThan(5);
    }
  });
  it('every i18n key is classified, in EN and RU', () => {
    for (const k of keys) { expect(tr('en', k).length, k).toBeGreaterThan(0); expect(tr('ru', k).length, `ru ${k}`).toBeGreaterThan(0); }
    expect(keys.length).toBeGreaterThan(100);
  });
  it('every science key has at least one id, and every id is in science/claims.json', () => {
    let science = 0;
    for (const k of keys) {
      const r = KEY_CLAIMS[k];
      if (r === 'ui') continue;
      science++;
      expect(r.length, `${k} has no claim id`).toBeGreaterThan(0);
      for (const id of r) expect(ids.has(id), `${k}: unknown claim id ${id}`).toBe(true);
    }
    expect(science).toBeGreaterThan(60);
  });
  it('a key the registry lists under "where" is never marked as plain UI', () => {
    for (const c of claims) for (const w of c.where ?? []) {
      const m = w.match(/^client\/src\/neuro\/i18n\.ts#([A-Za-z0-9]+)(?: \(RU\))?$/);
      if (m && m[1] in KEY_CLAIMS) expect(KEY_CLAIMS[m[1] as Key], `${m[1]} is listed under ${c.id}`).toContain(c.id);
    }
  });
  it('every "Did you know?" fact has an id, EN and RU', () => {
    expect(FACTS.en.length).toBe(FACTS.ru.length);
    expect(FACT_CLAIMS.length).toBe(FACTS.en.length);
    for (const r of FACT_CLAIMS) { expect(r.length).toBeGreaterThan(0); for (const id of r) expect(ids.has(id), id).toBe(true); }
  });
  it('every narration line is a science line with an id, or listed as plain UI', () => {
    const all = new Set([...Object.keys(NARR.en), ...Object.keys(NARR.ru), ...Object.keys(NARRATION_EN)]);
    for (const k of all) {
      if (NARR_NOT_SCIENCE.includes(k)) { expect(NARR_CLAIMS[k], `${k} is both`).toBeUndefined(); continue; }
      expect(NARR_CLAIMS[k], `narration "${k}" has no claim id (add it to NARR_CLAIMS or NARR_NOT_SCIENCE)`).toBeDefined();
    }
    for (const [k, r] of Object.entries(NARR_CLAIMS)) { expect(all.has(k), `NARR_CLAIMS has unknown key ${k}`).toBe(true); for (const id of r) expect(ids.has(id), `${k}: ${id}`).toBe(true); }
  });
});

describe('world "Why so?" cards', () => {
  it('five cards (S11, S13, S14, S17, living land) with ids in the registry, EN and RU lines of at most 12 words', () => {
    expect(Object.keys(WORLD_CARDS).sort()).toEqual(['why-barbara-limbs', 'why-giant-fixed', 'why-land-asleep', 'why-saved-fly-paused', 'why-suit-uv']);
    for (const c of Object.values(WORLD_CARDS)) {
      expect(LABELS).toContain(c.label);
      for (const id of c.claims) expect(ids.has(id), `${c.id}: ${id}`).toBe(true);
      for (const l of ['en', 'ru'] as const) { expect(c.kid[l].split(/\s+/).length, `${c.id} ${l}`).toBeLessThanOrEqual(12); expect(c.more[l].length).toBeGreaterThan(20); }
    }
  });
});

describe('registry "where" keys', () => {
  // listed in the registry but no longer in the code (stale; to fix in the registry by science-card owner)
  const STALE = ['sourceLine', 'inspSource', 'whyFramingGrownups'];
  it('every file exists and every i18n.ts key exists', () => {
    for (const c of claims) for (const w of c.where ?? []) {
      const [file, key] = w.split('#');
      expect(existsSync(file), `${c.id}: missing file ${file}`).toBe(true);
      const m = key?.match(/^([A-Za-z0-9]+)(?: \(RU\))?$/);
      if (file === 'client/src/neuro/i18n.ts' && m && !STALE.includes(m[1])) expect(keys, `${c.id}: i18n.ts has no key ${m[1]}`).toContain(m[1]);
    }
  });
});

describe('model output is never shown as REAL', () => {
  const first = (r: readonly string[] | undefined) => claims.find(c => c.id === r?.[0])?.label;
  it('simulated-fly lines lead with a MODEL id', () => {
    for (const k of ['train.missed', 'test.pi', 'result.pi']) expect(first(NARR_CLAIMS[k]), k).toBe('MODEL');
    for (const k of ['aplOff', 'aplExplainOff'] as const) expect(first(KEY_CLAIMS[k] as readonly string[]), k).toBe('MODEL');
  });
  it('an unknown label is neutral, not REAL', () => {
    expect(labelFor(undefined).icon).toBe('?');
    expect(labelFor('REAL').en).toBe('real');
  });
});

describe('scheduled text fixes (registry 1, 2, 4, E1, E6)', () => {
  it('are applied in EN and RU', () => {
    expect(NARR.en['viz.aplOff']).toContain('about 3 times');
    expect(NARR.ru['viz.aplOff']).toContain('в 3 раза');
    expect(NARR.en['viz.place.odor']).toContain('about 50');
    expect(NARR.ru['viz.place.odor']).toContain('примерно 50');
    expect(FACTS.en[6]).toContain('one of the thickest, fastest');
    expect(FACTS.ru[6]).toContain('один из самых толстых');
    expect(tr('ru', 'creditsIntro')).not.toContain('живой');
    expect(tr('en', 'inspNT')).toContain('(predicted)');
    expect(tr('ru', 'inspNT')).toContain('(предсказан)');
  });
});
