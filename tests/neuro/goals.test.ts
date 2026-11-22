import { describe, expect, it } from 'vitest';
import { goalHint, parseGoal } from '../../client/src/neuro/goals';

describe('parseGoal', () => {
  const cases: [string, string, string | undefined][] = [
    ['find sugar', 'findFood', undefined],
    ['Find the SUGAR!', 'findFood', undefined],
    ['найди сахар', 'findFood', undefined],
    ['хочу сладкое', 'findFood', undefined],
    ['learn that blue means food', 'conditionOdor', 'blue'],
    ['teach the fly orange = sugar', 'conditionOdor', 'orange'],
    ['научи: синий = еда', 'conditionOdor', 'blue'],
    ['запомни голубой', 'conditionOdor', 'blue'],
    ['be afraid of orange', 'avoidOdor', 'orange'],
    ['avoid the blue smell', 'avoidOdor', 'blue'],
    ['бойся оранжевого', 'avoidOdor', 'orange'],
    ['избегай синего', 'avoidOdor', 'blue'],
    ['run from the shadow', 'escape', undefined],
    ['be afraid of the bird', 'escape', undefined],
    ['убеги от тени', 'escape', undefined],
    ['птица!', 'escape', undefined],
    ['clean yourself', 'groom', undefined],
    ['почисти усики', 'groom', undefined],
    ['explore', 'free', undefined],
    ['исследуй', 'free', undefined],
  ];
  for (const [text, kind, odor] of cases) {
    it(`"${text}" -> ${kind}${odor ? ' ' + odor : ''}`, () => {
      const g = parseGoal(text);
      expect(g?.kind).toBe(kind);
      if (odor) expect(g?.odor).toBe(odor);
      expect(g!.confidence).toBeGreaterThan(0.3);
      expect(g!.confidence).toBeLessThanOrEqual(1);
    });
  }
  it('teal / turquoise / бирюзовый → teal; голубой stays blue', () => {
    expect(parseGoal('learn that teal means food')?.odor).toBe('teal');
    expect(parseGoal('teach: turquoise = treat')?.odor).toBe('teal');
    expect(parseGoal('научи: бирюзовый = еда')?.odor).toBe('teal');
    expect(parseGoal('бойся бирюзового')).toMatchObject({ kind: 'avoidOdor', odor: 'teal' });
    expect(parseGoal('запомни голубой')?.odor).toBe('blue');
    expect(parseGoal('learn that teal means food')?.note).toBeUndefined();
  });
  it('odours with innate valence are swapped to the made-up pair (honest PI) and say so', () => {
    expect(parseGoal('learn that vinegar means food')).toMatchObject({ kind: 'conditionOdor', odor: 'blue', note: 'innateSwapped', requested: 'vinegar', reinforce: 'pam' });
    expect(parseGoal('научи: банан = вкусно')).toMatchObject({ kind: 'conditionOdor', odor: 'blue', note: 'innateSwapped', requested: 'banana' });
    expect(parseGoal('be afraid of mould')).toMatchObject({ kind: 'avoidOdor', odor: 'orange', note: 'innateSwapped', requested: 'geosmin', reinforce: 'ppl1' });
    expect(parseGoal('избегай углекислого газа')).toMatchObject({ kind: 'avoidOdor', odor: 'orange', note: 'innateSwapped', requested: 'co2' });
    expect(parseGoal('be afraid of orange')?.note).toBeUndefined();
  });
  it('tolerates light typos', () => {
    expect(parseGoal('fnd sugr')?.kind).toBe('findFood');
    expect(parseGoal('be afriad of orange')?.kind).toBe('avoidOdor');
    expect(parseGoal('learn blu means sweet')?.odor).toBe('blue');
  });
  it('reports reinforcement type', () => {
    expect(parseGoal('learn that blue means food')?.reinforce).toBe('pam');
    expect(parseGoal('be afraid of orange')?.reinforce).toBe('ppl1');
  });
  it('returns null for unknown text and the hint lists the goals', () => {
    expect(parseGoal('')).toBeNull();
    expect(parseGoal('qwerty zxcv')).toBeNull();
    expect(parseGoal('what is the capital of France')).toBeNull();
    expect(goalHint('en')).toContain('find sugar');
    expect(goalHint('ru')).toContain('найди сахар');
  });
});
