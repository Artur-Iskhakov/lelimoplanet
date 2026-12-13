// "Read aloud" with the browser's built-in voice (no downloads). Optional — silently does nothing if not supported.
let voice: SpeechSynthesisVoice | null = null;
function pickVoice() {
  const vs = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : [];
  voice = vs.find(v => /en-GB/i.test(v.lang) && /female|samantha|serena|kate|martha|libby|sonia/i.test(v.name))
    ?? vs.find(v => /en-GB/i.test(v.lang)) ?? vs.find(v => /^en/i.test(v.lang)) ?? null;
}
if (typeof speechSynthesis !== 'undefined') { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

/** Turn formula-ish text into something a voice can read. */
function plain(s: string) {
  return s.replace(/[₀-₉]/g, c => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).replace(/×/g, ' times ').replace(/÷/g, ' divided by ')
    .replace(/−/g, ' minus ').replace(/°C/g, ' degrees Celsius').replace(/°/g, ' degrees').replace(/m²/g, ' square metres').replace(/m³/g, ' cubic metres')
    .replace(/→/g, ' gives ').replace(/≈/g, ' about ');
}

/** Other code (a mute toggle, Calm mode) can veto speech; also honours a stored `leo.mute = 1` if some build sets it. */
let gate: () => boolean = () => true;
export function setSpeechGate(fn: () => boolean) { gate = fn; }
function allowed() { try { if (localStorage.getItem('leo.mute') === '1') return false; } catch { /* */ } return gate(); }

export function speak(text: string) {
  if (typeof speechSynthesis === 'undefined' || !allowed()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(plain(text));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? 'en-GB'; u.rate = 0.95; u.pitch = 1.05;
  speechSynthesis.speak(u);
}
export function stopSpeaking() { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
