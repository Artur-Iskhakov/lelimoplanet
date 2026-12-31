// Molly's recorded voice: every line she should say has its clip, and no clip is left without a line.
import { readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import clips from '../../client/src/ui/voiceClips.json';
import { VOICE_LINES } from '../../tools/voice/lines';

const CLIPS: Record<string, string> = clips;
const all = Object.values(VOICE_LINES).flat();
/** Not recorded yet (silent, but written): the results with a count. Empty this when they are recorded. */
const pending = (l: string) => /times out of 6\.$/.test(l);

describe("Molly's recorded voice", () => {
  it('every line has a clip (record a changed line again: tools/voice/README.md)', () => {
    expect(all.filter(l => !(l in CLIPS) && !pending(l))).toEqual([]);
  });
  it('no clip says an old line, and each clip is a real file', () => {
    expect(Object.keys(CLIPS).filter(l => !all.includes(l))).toEqual([]);
    const dir = 'client/public/assets/voice';
    expect(readdirSync(dir).sort()).toEqual(Object.values(CLIPS).map(f => `${f}.mp3`).sort());
    for (const f of Object.values(CLIPS)) expect(statSync(`${dir}/${f}.mp3`).size, f).toBeGreaterThan(2000);
  });
});
