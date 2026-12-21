// 🪰 Neuro Lab little path (VS-13, spec U8-U15, U19, U20): the pure parts. No DOM, no three.js.
// Three picture cards, an untimed NOW! with a nudge, a 6-picture result. Every science sentence below is built from a
// claim in science/claims.json (the ids are listed per line and checked by tests/neuro/little.test.ts); we invent none.
import type { GoalKind } from './experiments';
import { odorById, type OdorId } from './odors';

export type Lang = 'en' | 'ru';

/** U11: the dopamine window in the little path is 8 s (the full lab keeps 2.5 s). */
export const LITTLE_WINDOW_MS = 8000;
/** U13: one picture per T-maze choice. */
export const LITTLE_CHOICES = 6;
/** U9: no pong from a game tab within this long = the page may belong to a little one with no linked tab. */
export const LITTLE_PONG_MS = 3000;
/** U20: no loading progress for this long → "Still loading…" is spoken and captioned. */
export const STILL_LOADING_MS = 10_000;

// ------------------------------------------------------------------ cards (U10): a still picture of the RESULT
export interface LittleCard { id: 'jump' | 'eat' | 'teach'; goal: GoalKind; odor?: OdorId; control?: OdorId; trials: number; name: { en: string; ru: string } }
export const LITTLE_CARDS: readonly LittleCard[] = [
  { id: 'jump', goal: 'escape', trials: 1, name: { en: 'The fly jumps', ru: 'Мушка прыгает' } },
  { id: 'eat', goal: 'findFood', trials: 1, name: { en: 'The fly eats sugar', ru: 'Мушка ест сахар' } },
  { id: 'teach', goal: 'conditionOdor', odor: 'blue', control: 'orange', trials: LITTLE_CHOICES, name: { en: 'Teach the fly Blue', ru: 'Научи мушку Синему' } },
];

/** U10: three distinct smell shapes, readable in grayscale: Blue = circle, Orange = triangle, Teal = square. */
export type SmellShape = 'circle' | 'triangle' | 'square';
export const SMELL_SHAPE: Partial<Record<OdorId, SmellShape>> = { blue: 'circle', orange: 'triangle', teal: 'square' };
export const smellShape = (o: OdorId): SmellShape => SMELL_SHAPE[o] ?? 'circle';

// ------------------------------------------------------------------ lines: show first, then name (U12)
export interface LittleLine { en: string; ru: string; claims: readonly string[] }
export const LINES = {
  pick: { en: 'Tap a picture!', ru: 'Нажми на картинку!', claims: [] },
  jump: { en: 'The shadow grew and the fly jumped! That was a reflex: no learning needed.', ru: 'Тень выросла, и мушка прыгнула! Это рефлекс: учиться не нужно.', claims: ['neuro-giant-fiber-escape-reflex'] },
  eat: { en: 'The fly found sugar. Its tongue touched the sugar, so it eats!', ru: 'Мушка нашла сахар. Язычок коснулся сахара, и она ест!', claims: ['neuro-sugar-taste-mn9-feeding'] },
  teach: { en: 'Blue is a made-up smell. Tap NOW to give a treat!', ru: 'Синий запах выдуманный. Нажми СЕЙЧАС, чтобы дать угощение!', claims: ['neuro-made-up-smells', 'neuro-dopamine-buttons-coach'] },
  now: { en: 'NOW!', ru: 'СЕЙЧАС!', claims: [] },
  nudge: { en: 'Next time, tap the NOW button!', ru: 'В следующий раз нажми кнопку СЕЙЧАС!', claims: [] },
  hit: { en: 'A treat right now tells the fly: remember this!', ru: 'Угощение сейчас говорит мушке: запомни это!', claims: ['neuro-dopamine-teacher-signal', 'neuro-dopamine-buttons-coach'] },
  help: { en: 'Molly helps. She gives the treat!', ru: 'Молли помогает. Она даёт угощение!', claims: ['neuro-dopamine-buttons-coach'] },
  test: { en: 'Now the maze: Blue in one arm, the other smell in the other.', ru: 'Теперь лабиринт: Синий в одном рукаве, другой запах в другом.', claims: ['neuro-tmaze-performance-index'] },
  again: { en: 'Let us try again!', ru: 'Давай ещё раз!', claims: [] },
  more: { en: 'Pick another picture, or go back to the plaza.', ru: 'Выбери другую картинку или вернись на площадь.', claims: [] },
  still: { en: 'Still loading…', ru: 'Ещё загружается…', claims: [] },
  blocked: { en: 'Go back to the game!', ru: 'Вернись в игру!', claims: [] },
} as const satisfies Record<string, LittleLine>;
export type LineId = keyof typeof LINES;

/** U13: Molly's spoken count. n = the number of filled pictures, so what is said always matches what is drawn. */
/** claims behind the result line (it says "our model fly": the T-maze count is from our model) */
export const RESULT_CLAIMS = ['neuro-learning-rule-model', 'neuro-tmaze-performance-index'] as const;
export function resultLine(lang: Lang, smell: string, n: number, total = LITTLE_CHOICES): string {
  return lang === 'ru' ? `Наша модель мушки пошла к запаху «${smell}» ${n} из ${total} раз.` : `Our model fly went to ${smell} ${n} times out of ${total}.`;
}

/** Which line a runner narration key triggers in the little path (null = say nothing). The full lab's text never shows here. */
export function lineForNarration(key: string): LineId | null {
  switch (key) {
    case 'escape.jump': return 'jump';
    case 'trial.success': return 'eat';
    case 'train.now.reward': return 'now';
    case 'train.hit': return 'hit';
    case 'train.missed': return 'nudge';
    case 'coach.helps': return 'help';
    case 'phase.test': return 'test';
    case 'escape.miss': case 'trial.timeout': return 'again';
    default: return null;
  }
}

// ------------------------------------------------------------------ the nudge (U11)
/** 0 misses: nothing. 1 miss: NOW! pulses and Molly nudges. 2 or more: Molly gives the dopamine herself (and says so). */
export type Nudge = 'none' | 'pulse' | 'help';
export const nudgeFor = (missed: number): Nudge => (missed >= 2 ? 'help' : missed === 1 ? 'pulse' : 'none');

// ------------------------------------------------------------------ the result (U13)
const SMELL_NAME: Partial<Record<OdorId, { en: string; ru: string }>> = { blue: { en: 'Blue', ru: 'Синий' }, orange: { en: 'Orange', ru: 'Оранжевый' }, teal: { en: 'Teal', ru: 'Бирюзовый' } };
/** the short name a child hears ("Blue"), not the tooltip name ("Blue scent") */
export const smellName = (o: OdorId, lang: Lang) => SMELL_NAME[o]?.[lang] ?? odorById(o)?.name[lang] ?? o;
export type Choice = 'cs' | 'other' | 'none';
export function choiceOf(chosen: unknown, cs: OdorId): Choice {
  if (typeof chosen !== 'string' || chosen === 'none') return 'none';
  return chosen === cs ? 'cs' : 'other';
}
/**
 * Always exactly `total` pictures: filled = chose the trained smell, outline = the other smell or no choice.
 * Fly School stage `danger` counts the other way round (`fill = 'other'`): filled = walked into the other arm.
 */
export function resultPictures(choices: readonly Choice[], total = LITTLE_CHOICES, fill: Choice = 'cs'): ('filled' | 'outline')[] {
  return Array.from({ length: total }, (_, i) => (choices[i] === fill ? 'filled' : 'outline'));
}
export const filledCount = (choices: readonly Choice[], total = LITTLE_CHOICES) => resultPictures(choices, total).filter(p => p === 'filled').length;

// ------------------------------------------------------------------ who is little (U9)
/** The little path opens for `?path=little`, or when the game tab says the profile is little; the grown-ups fold overrides. */
export function isLittlePath(o: { query: string | null; linkLittle: boolean; grown: boolean }): boolean {
  return !o.grown && (o.query === 'little' || o.linkLittle);
}
