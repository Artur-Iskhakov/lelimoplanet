// 🖼️ Picture-first entry (VS-12, spec U3 / U4 / U6 / U7): small rules that are easy to test, used by the login, the E prompt and the Institute hub.

/** The two heroes shown as big portraits on the login screen (index into SPECIES). */
export const PORTRAIT_HEROES = [
  { species: 1, key: 'finn', img: '/assets/hero/finn.jpg', say: 'Finn the Frog' },
  { species: 3, key: 'barbara', img: '/assets/hero/barbara.jpg', say: 'Barbara the Bee' },
] as const;

/** Hint for grown-ups under the callsign box (spec U3). */
export const REAL_NAME_HINT = "Don't use your real name.";
/** Portrait buttons are at least this big (px); the spec asks 64 for the little path. */
export const PORTRAIT_MIN_PX = 88;
/** The E key picture is at least this big (px, U4). */
export const KEY_PICTURE_MIN_PX = 64;

// ---- E prompt at the Institute door (U4): the key picture pulses softly, and harder after 10 s without E.
export const E_HARD_AFTER_S = 10;
export interface EPromptState { inRange: boolean; secs: number }
export const newEPrompt = (): EPromptState => ({ inRange: false, secs: 0 });
/** Advance by `dt` seconds: 'soft' at first, 'hard' after 10 s in range, null outside. Leaving the range starts a new visit. */
export function stepEPrompt(s: EPromptState, inRange: boolean, dt: number): 'soft' | 'hard' | null {
  if (!inRange) { s.inRange = false; s.secs = 0; return null; }
  if (!s.inRange) { s.inRange = true; s.secs = 0; }
  else s.secs += dt;
  return s.secs >= E_HARD_AFTER_S ? 'hard' : 'soft';
}

// ---- Institute first visit / little (U6)
/** Picture-first hub: a truly new player on a first visit, or a little profile. Everyone else keeps the full hub (and a returning player without a level keeps the picker). */
export const pictureFirst = (newPlayer: boolean, little: boolean): boolean => little || newPlayer;
/** The level applied silently on a first visit (Cadet). */
export const SILENT_LEVEL = 0;
