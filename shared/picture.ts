// 🖼️ Picture-first entry (VS-12, spec U3 / U4 / U6 / U7): small rules that are easy to test, used by the login, the E prompt and the Institute hub.
import { SPECIES } from './species';

/** The two heroes shown as big portraits on the login screen (index into SPECIES). */
export const PORTRAIT_HEROES = [
  { species: 1, key: 'finn', img: '/assets/hero/finn.jpg', say: 'Finn the Frog' },
  { species: 3, key: 'barbara', img: '/assets/hero/barbara.jpg', say: 'Barbara the Bee' },
] as const;

/** Hint for grown-ups under the callsign box (spec U3). */
export const REAL_NAME_HINT = "Don't use your real name.";
/** Spoken when the callsign box gets focus: a non-reader asks a grown-up to type (caption: the "grown-up helps" picture above the fields). */
export const GROWNUP_LINE = 'Ask a grown-up to help type your name.';
/** Portrait buttons are at least this big (px); the spec asks 64 for the little path. */
export const PORTRAIT_MIN_PX = 88;
/** The E key picture is at least this big (px, U4). */
export const KEY_PICTURE_MIN_PX = 64;

/** What the voice says for a hero (the name is also the caption). */
export const heroSpeech = (species: number): string => PORTRAIT_HEROES.find(h => h.species === species)?.say ?? SPECIES[species]?.name ?? '';

// ---- E prompt at the Institute door (U4): spoken once on entering range, once more after 10 s without E, never more than 2 per visit.
export const E_REPEAT_AFTER_S = 10;
export const E_MAX_SPOKEN = 2;
export const E_VOICE = 'Press E to go into Molly Institute.';
export interface EPromptState { inRange: boolean; secs: number; spoken: number }
export const newEPrompt = (): EPromptState => ({ inRange: false, secs: 0, spoken: 0 });
/** Advance by `dt` seconds. `pulse` = 'soft' at first, 'hard' after 10 s in range; `speak` = say the line now. Leaving the range starts a new visit. */
export function stepEPrompt(s: EPromptState, inRange: boolean, dt: number): { pulse: 'soft' | 'hard' | null; speak: boolean } {
  if (!inRange) { s.inRange = false; s.secs = 0; s.spoken = 0; return { pulse: null, speak: false }; }
  let speak = false;
  if (!s.inRange) { s.inRange = true; s.secs = 0; s.spoken = 0; }
  else s.secs += dt;
  if (s.spoken === 0) { s.spoken = 1; speak = true; }
  else if (s.spoken === 1 && s.secs >= E_REPEAT_AFTER_S) { s.spoken = 2; speak = true; }
  return { pulse: s.secs >= E_REPEAT_AFTER_S ? 'hard' : 'soft', speak: speak && s.spoken <= E_MAX_SPOKEN };
}

// ---- Institute first visit / little (U6)
/** Picture-first hub: a truly new player on a first visit, or a little profile. Everyone else keeps the full hub (and a returning player without a level keeps the picker). */
export const pictureFirst = (newPlayer: boolean, little: boolean): boolean => little || newPlayer;
/** The level applied silently on a first visit (Cadet). */
export const SILENT_LEVEL = 0;

// ---- Lab cards (U7)
export const HOVER_DWELL_MS = 600;
export const LAB_VOICE: Record<string, string> = { neuro: 'Brain lab' };
/** What the voice says for a lab card: "Brain lab" for Neuroscience, else the lab name. */
export const labSpeech = (id: string, name: string): string => LAB_VOICE[id] ?? name;
/** Hover dwell: returns a cancel function; `fn` runs once if the pointer stays for HOVER_DWELL_MS. */
export function hoverDwell(fn: () => void, setT: (f: () => void, ms: number) => unknown = setTimeout, clearT: (h: any) => void = clearTimeout as any): () => void {
  const h = setT(fn, HOVER_DWELL_MS);
  return () => clearT(h);
}
