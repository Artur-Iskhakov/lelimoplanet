// 🪰 Neuro Lab: offline text -> goal parser (English + Russian). No network, no LLM: keywords with light typo tolerance.
// Returns null for text it does not understand; then show goalHint() (it lists the goal cards).

import type { GoalKind } from './experiments';
import { type OdorId, odorById } from './odors';

export interface ParsedGoal {
  kind: GoalKind;
  odor?: OdorId;
  /** which dopamine the goal uses: 'pam' reward, 'ppl1' punishment (conditioning goals only) */
  reinforce?: 'pam' | 'ppl1';
  /** 0..1 */
  confidence: number;
  /**
   * 'innateSwapped': the child asked to condition a smell the fly already has an innate opinion about (vinegar, banana,
   * mould, CO₂). The goal uses the made-up pair instead (odor = blue for a treat, orange for danger) and `requested`
   * keeps what was asked, so the UI can explain why.
   */
  note?: 'innateSwapped';
  requested?: OdorId;
}

/**
 * Honesty of the Performance Index: a T-maze PI only measures LEARNING when the two odours start neutral. With an odour
 * that has innate valence the naive fly is already biased (vinegar/banana attract, mould/CO₂ repel; the lateral horn,
 * see odors.ts), so "teach vinegar = treat" would show a positive PI with no learning at all, and "fear mould" could
 * never show learning above the innate aversion. So such requests are mapped to the neutral made-up pair. (Keeping the
 * odour and only warning would still show a PI the child reads as "my fly learned", which is not true.)
 */
function conditioned(kind: 'conditionOdor' | 'avoidOdor', odor: OdorId | undefined, confidence: number): ParsedGoal {
  const fallback: OdorId = kind === 'avoidOdor' ? 'orange' : 'blue';
  const reinforce = kind === 'avoidOdor' ? 'ppl1' : 'pam';
  if (odor && (odorById(odor)?.innate ?? 0) !== 0) return { kind, odor: fallback, reinforce, confidence, note: 'innateSwapped', requested: odor };
  return { kind, odor: odor ?? fallback, reinforce, confidence };
}

/** lowercase, ё -> е, punctuation to spaces (keeps = and digits), split to tokens */
export function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/[^a-z0-9а-я=]+/g, ' ').replace(/=/g, ' = ').split(' ').filter(Boolean);
}

function lev(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  let prev2: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1); // swapped neighbours count as one typo
    }
    prev2 = prev; prev = cur;
  }
  return prev[n];
}

/** stem matching: a stem ending with $ must match the whole word; otherwise a prefix match, plus one typo for stems of 5+ letters */
function match(tok: string, stem: string): boolean {
  if (stem.endsWith('$')) return tok === stem.slice(0, -1);
  if (tok.startsWith(stem)) return true;
  return stem.length >= 5 && tok.length >= stem.length - 1 && lev(tok.slice(0, stem.length), stem) <= 1;
}
const hits = (toks: string[], stems: string[]) => toks.filter(t => stems.some(s => match(t, s))).length;

const ESCAPE = ['shadow', 'bird', 'hawk', 'predator', 'loom', 'flee', 'escape', 'jump', 'run$', 'fly$', 'тен', 'птиц', 'птах', 'убеж', 'убег', 'сбеж', 'спаса', 'беги', 'бежи', 'хищник', 'ястреб', 'сокол'];
const GROOM = ['clean', 'groom', 'wash', 'brush', 'antenna', 'чист', 'почист', 'умо', 'помо', 'умыв', 'грумин', 'усик', 'антенн', 'вычист'];
const AVOID = ['afraid', 'scare', 'avoid', 'fear', 'danger', 'hate', 'dislike', 'punish', 'shock', 'zap$', 'bad$', 'бойс', 'боят', 'бояться', 'боис', 'избег', 'страх', 'страш', 'опасн', 'плох', 'наказ', 'пуга', 'против', 'ненавид'];
const LEARN = ['learn', 'teach', 'remember', 'associat', 'means', 'mean$', 'treat', 'reward', 'memor', 'train', 'like$', 'love', 'научи', 'запомн', 'учи', 'обуч', 'значит', 'означа', '=', 'наград', 'вкусн', 'любит', 'люби'];
const FOOD = ['sugar', 'sweet', 'food', 'eat', 'hungry', 'feed', 'honey', 'candy', 'снек', 'сахар', 'сладк', 'еда', 'еду', 'еды', 'ешь', 'есть', 'корм', 'покорм', 'голод', 'мед$', 'меда'];
const FIND = ['find', 'search', 'look', 'seek', 'go$', 'найд', 'ищи', 'искат', 'поищ', 'отыщ', 'иди', 'найти'];
const FREE = ['explore', 'free', 'wander', 'play', 'walk', 'свобод', 'исследу', 'гуля', 'играй', 'бродит', 'побродит'];

const ODORS: [OdorId, string[]][] = [
  ['blue', ['blue', 'син', 'голуб']],
  ['teal', ['teal', 'turquoise', 'бирюз']],
  ['orange', ['orange', 'оранж']],
  ['vinegar', ['vinegar', 'уксус', 'уксу']],
  ['banana', ['banana', 'банан']],
  ['geosmin', ['geosmin', 'mould', 'mold', 'плесен', 'геосмин']],
  ['co2', ['co2', 'carbon', 'углекисл', 'угарн']],
];

/** Parse a child's goal. Examples: "find sugar", "научи: синий = еда", "be afraid of orange", "бойся оранжевого". */
export function parseGoal(text: string): ParsedGoal | null {
  const toks = tokenize((text || '').slice(0, 300));
  if (!toks.length) return null;
  let odor: OdorId | undefined, odorN = 0;
  for (const [id, stems] of ODORS) { const n = hits(toks, stems); if (n > odorN) { odor = id; odorN = n; } }
  const esc = hits(toks, ESCAPE), groom = hits(toks, GROOM), avoid = hits(toks, AVOID), learn = hits(toks, LEARN), food = hits(toks, FOOD), find = hits(toks, FIND), free = hits(toks, FREE);
  const conf = (...clues: number[]) => Math.min(0.95, 0.5 + 0.15 * clues.filter(c => c > 0).length);

  // a shadow / bird / jumping is the escape reflex (unless a smell is named: "avoid orange")
  if (esc > 0 && (!odor || hits(toks, ['shadow', 'bird', 'тен', 'птиц']) > 0)) return { kind: 'escape', confidence: conf(esc, avoid, find) };
  if (groom > 0) return { kind: 'groom', confidence: conf(groom, find) };
  if (avoid > 0) return conditioned('avoidOdor', odor, odor ? conf(avoid, odorN, learn) : 0.5);
  if (learn > 0 && (odor || food > 0)) return conditioned('conditionOdor', odor, conf(learn, odorN, food));
  if (food > 0 || find > 0) return { kind: 'findFood', confidence: conf(food, find) };
  if (learn > 0) return conditioned('conditionOdor', undefined, 0.5);
  if (odor) return conditioned('conditionOdor', odor, 0.4);
  if (free > 0) return { kind: 'free', confidence: conf(free) };
  return null;
}

/** Friendly hint when the text is not understood (lists the goal cards). */
export function goalHint(lang: 'en' | 'ru' = 'en'): string {
  return lang === 'ru'
    ? 'Не поняла. Попробуй: «найди сахар», «научи: синий = еда», «бойся оранжевого», «убеги от тени», «почисти усики» или «исследуй».'
    : 'I did not get that. Try: "find sugar", "learn that blue means food", "be afraid of orange", "run from the shadow", "clean your antennae" or "explore".';
}
