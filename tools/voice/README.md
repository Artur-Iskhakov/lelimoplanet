# Molly's voice

The game plays ready recordings only (`client/src/ui/voice.ts`). A line without a recording is silent; the browser's own speech is never used.

- `lines.ts`: every line the voice says. `client/src/ui/voiceClips.json`: line → file in `client/public/assets/voice/`.
- Voice: ElevenLabs "Alice" (`Xb7hH8MSUJpSbSDYk0k2`), model `eleven_multilingual_v2`. Licence: `docs/art/concepts/PROVENANCE.md`.

To record new or changed lines (it spends Artur's ElevenLabs credits, about half a credit per character; ask first for a big batch):
1. Write `lines.json`: `[{"text": "exact line in the game", "say": "how to say it"}]`. Spell short names out: `P9` → `P nine`, `DNa02` → `D N A oh two`, `HQ` → `H Q`, capitals → small letters.
2. Make ONE recording of all `say` lines with an empty line between them.
3. `python3 tools/voice/cut.py lines.json recording.mp3` cuts it and updates `voiceClips.json`. Check the printed speed: about 10 to 17 characters a second is normal.
4. Delete the clips of lines that are gone, and listen to the new ones.
