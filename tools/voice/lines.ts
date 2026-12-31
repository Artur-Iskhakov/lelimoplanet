// Every line Molly's recorded voice says, in English. The game plays a clip only when its text is exactly one of these;
// everything else is silent and written. tests/shared/voice.test.ts checks that each line has its clip.
// Changed a line in the game? Record it again (tools/voice/README.md): there is no fallback voice.
import { INTRO, TUTORIAL } from '../../client/src/ui/guide';
import { TOY_PRAISE } from '../../client/src/ui/toy';
import { FLY_LINES, brakeRowLine, dangerResultLine } from '../../client/src/neuro/flySchoolText';
import { LINES, resultLine } from '../../client/src/neuro/little';
import { TOY_GAMES, makeToyRound } from '../../shared/toymoon';

/** Toy Moon makes its lines from pictures: play many rounds and keep every different sentence. */
function toyLines(): string[] {
  const out = new Set<string>();
  for (const g of TOY_GAMES) for (const skill of [0, 20]) for (let seed = 1; seed < 400; seed++) out.add(makeToyRound(g.id, seed, skill).round.say);
  return [...out].sort();
}
const zeroTo6 = [0, 1, 2, 3, 4, 5, 6];

export const VOICE_LINES: Record<'story' | 'tutorial' | 'toy' | 'fly', string[]> = {
  story: INTRO.map(p => p.text),
  tutorial: TUTORIAL.map(t => t.text),
  toy: [...toyLines(), ...TOY_PRAISE],
  fly: [...new Set([
    ...Object.values(LINES).map(l => l.en),
    ...Object.values(FLY_LINES).filter(l => l.where === 'spoken' && !l.en.includes('{')).map(l => l.en),
    ...zeroTo6.flatMap(n => [resultLine('en', 'Blue', n), dangerResultLine('en', n), brakeRowLine('en', true, n), brakeRowLine('en', false, n)]),
  ])],
};
