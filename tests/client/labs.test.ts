// Race and Toy Moon wording rules (first-hour C3, C4), without a browser.
import { expect, it } from 'vitest';
import { mollyNext, raceQuestion } from '../../client/src/ui/arcade';
import { bookFull } from '../../client/src/ui/toy';
import { arcadeSet, mollyTarget } from '../../shared/arcade';
import { STICKERS } from '../../shared/toymoon';

it('the race question is printed as the server sends it: never "= ?" twice', () => {
  expect(raceQuestion('3 panels × 100 W = ? W')).toBe('3 panels × 100 W = ? W');
  expect(raceQuestion('7 × 8 = ?')).toBe('7 × 8 = ?');
  expect(raceQuestion('7 × 8')).toBe('7 × 8 = ?'); // a server from before the change
  expect(raceQuestion('20% efficient, 600 J in → ? J out')).toBe('20% efficient, 600 J in → ? J out'); // it used to end with a second "= ?"
  for (const level of [0, 1, 2] as const) for (let seed = 1; seed <= 20; seed++) for (const q of arcadeSet(level, seed)) expect(raceQuestion(q.q).match(/\?/g)?.length, q.q).toBe(1); // one question mark, whoever wrote it
});
it('"Next time Molly answers N" is the number the server gives her', () => {
  for (const level of [0, 1, 2] as const) for (let best = 0; best <= 40; best++) expect(mollyNext(best, level)).toBe(mollyTarget(best, level));
  expect(mollyNext(3, 0)).toBe(6); // a low best: she never answers fewer than 6 (the card used to say 4)
  expect(mollyNext(12, -1)).toBe(13); // level not chosen yet = the first level
  expect(mollyNext(40, 2)).toBe(30);
});
it('only the last sticker fills the book', () => {
  expect(bookFull(STICKERS[STICKERS.length - 1])).toBe(true);
  expect(bookFull(STICKERS[0])).toBe(false); expect(bookFull(undefined)).toBe(false);
});
