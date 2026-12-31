import { describe, expect, it } from 'vitest';
import { nextToLearn, STUDY_CALM, studyAwayBlocker } from '../../shared/learning/anywhere';
import { TECH, TECH_BY_ID, nodeForModule, researchBlocker } from '../../shared/learning/tech';
import { MODULES } from '../../shared/buildings';

describe('nextToLearn: the topic that opens for a locked building', () => {
  it('opens the building\'s own topic when nothing else is needed first', () => {
    expect(nextToLearn('oxygen', [])).toBe('oxygen');
    expect(nextToLearn('plants', ['oxygen'])).toBe('plants');
    expect(nextToLearn('fuel', ['oxygen', 'power', 'heat'])).toBe('fuel');
  });
  it('opens the first unresearched prerequisite', () => {
    expect(nextToLearn('plants', [])).toBe('oxygen');
    expect(nextToLearn('heat', [])).toBe('power');
    expect(nextToLearn('shields', [])).toBe('power'); // shields ← motion ← power
    expect(nextToLearn('shields', ['power'])).toBe('motion');
  });
  it('walks several levels and skips what is already researched', () => {
    expect(nextToLearn('fuel', [])).toBe('oxygen');       // fuel ← oxygen, heat ← power
    expect(nextToLearn('fuel', ['oxygen'])).toBe('power');
    expect(nextToLearn('fuel', ['oxygen', 'power'])).toBe('heat');
  });
  it('prefers the research that is already running, then one the player has the stars for', () => {
    // pad ← area (free), motion (8 ⭐, needs power), plants (6 ⭐, needs oxygen)
    expect(nextToLearn('pad', ['power', 'oxygen'], 0)).toBe('area');
    expect(nextToLearn('pad', ['power', 'oxygen', 'area'], 6)).toBe('plants'); // motion costs 8
    expect(nextToLearn('pad', ['power', 'oxygen', 'area'], 20)).toBe('motion');
    expect(nextToLearn('pad', ['power', 'oxygen', 'area'], 0)).toBe('motion'); // nothing affordable: the first one, it shows what is missing
    expect(nextToLearn('pad', ['power', 'oxygen'], 20, 'plants')).toBe('plants');
    expect(nextToLearn('pad', ['power', 'oxygen'], 20, 'triz')).toBe('area'); // a running research elsewhere does not matter
  });
  it('a researched topic opens itself (to practise), an unknown id gives null', () => {
    expect(nextToLearn('power', ['power'])).toBe('power');
    expect(nextToLearn('nope', [])).toBeNull();
    expect(nextToLearn('__proto__', [])).toBeNull();
  });
  it('for every building and every stage of the tree the chosen topic has no missing prerequisite', () => {
    const learned: string[] = [];
    for (let round = 0; round <= TECH.length; round++) {
      for (const m of MODULES) {
        const n = nodeForModule(m.id); if (!n) continue;
        const id = nextToLearn(n.id, learned, 0)!;
        const why = researchBlocker(TECH_BY_ID[id], learned, Infinity);
        expect(why === null || why === 'Already researched.', `${m.id} → ${id}: ${why}`).toBe(true);
        if (learned.includes(n.id)) expect(id).toBe(n.id);
      }
      const next = TECH.find(t => !learned.includes(t.id) && t.requires.every(r => learned.includes(r)));
      if (next) learned.push(next.id);
    }
    expect(learned.length).toBe(TECH.length);
  });
});

describe('studyAwayBlocker: study away from the Institute only when it is calm', () => {
  const calm = { riding: false, battle: false, sinceHit: 99, hostileDist: Infinity, onToyMoon: false };
  it('calm → allowed', () => { expect(studyAwayBlocker(calm)).toBeNull(); });
  it('refuses with one short sentence in every not-calm case', () => {
    const cases = [{ battle: true }, { riding: true }, { sinceHit: STUDY_CALM.hurtSeconds - 0.1 }, { hostileDist: STUDY_CALM.monsterRange - 0.1 }, { onToyMoon: true }];
    const seen = new Set<string>();
    for (const c of cases) {
      const why = studyAwayBlocker({ ...calm, ...c });
      expect(why, JSON.stringify(c)).toBeTruthy();
      expect(why!.length).toBeLessThan(70);
      seen.add(why!);
    }
    expect(seen.size).toBe(cases.length); // each reason has its own words
  });
  it('the limits themselves are calm', () => {
    expect(studyAwayBlocker({ ...calm, sinceHit: STUDY_CALM.hurtSeconds })).toBeNull();
    expect(studyAwayBlocker({ ...calm, hostileDist: STUDY_CALM.monsterRange })).toBeNull();
  });
});
