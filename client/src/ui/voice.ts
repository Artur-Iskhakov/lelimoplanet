// Molly's voice: recordings only (ElevenLabs voice "Alice", see tools/voice/README.md). A line without a recording is silent:
// the browser's own speech is never used (Artur, 2026-12-31). Every line is also written on the screen.
import { isMuted, onCalmChange } from '../calm';
import clips from './voiceClips.json';

const CLIPS: Record<string, string> = clips;
let now: HTMLAudioElement | null = null;

export const hasVoice = (text: string) => text in CLIPS;
export function stopVoice() { if (now) { now.onended = null; now.pause(); now = null; } }
/** Play the recordings of these lines one after another (a new call stops the old one). Silent when muted or not recorded. */
export function voice(...lines: string[]) {
  stopVoice();
  const line = lines[0];
  if (line === undefined || isMuted()) return;
  if (!hasVoice(line)) { voice(...lines.slice(1)); return; }
  const a = new Audio(`/assets/voice/${CLIPS[line]}.mp3`);
  now = a;
  a.onended = () => { if (now === a) voice(...lines.slice(1)); };
  a.play().catch(() => { /* the browser wants a tap first, or no sound device: the text is on the screen */ });
}
onCalmChange(() => { if (isMuted()) stopVoice(); });
