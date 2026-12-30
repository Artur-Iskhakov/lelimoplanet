// 💬 Quick chat (BACKLOG E9): players talk with ready phrases only. A message carries a phrase id from this list, never typed text,
// so chat cannot carry a player's own words, a link or an address. The words live here, on both sides; the server passes the id on.
export const SAY = [
  { id: 'hi', icon: '👋', text: 'Hi!' },
  { id: 'follow', icon: '🚶', text: 'Follow me!' },
  { id: 'wait', icon: '✋', text: 'Wait for me!' },
  { id: 'coming', icon: '🏃', text: "I'm coming!" },
  { id: 'help', icon: '🆘', text: 'Help me, please!' },
  { id: 'danger', icon: '👾', text: 'Watch out, monsters!' },
  { id: 'build', icon: '🏗️', text: "Let's build!" },
  { id: 'learn', icon: '🔬', text: "Let's go to the Institute!" },
  { id: 'yes', icon: '👍', text: 'Yes!' },
  { id: 'no', icon: '👎', text: 'No, thank you.' },
  { id: 'great', icon: '⭐', text: 'Great job, thank you!' },
  { id: 'bye', icon: '🌙', text: 'I have to go. Bye!' },
] as const;
export type SayId = (typeof SAY)[number]['id'];
export const SAY_IDS = SAY.map(s => s.id) as [SayId, ...SayId[]];
export const SAY_BY_ID = Object.fromEntries(SAY.map(s => [s.id, s])) as Record<SayId, (typeof SAY)[number]>;

/** The key of each phrase, in the order of SAY (the same row of keys as the build palette). */
export const SAY_KEYS = [
  ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'],
  ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'], ['Minus', '-'], ['Equal', '='],
] as const;
export const sayForKey = (code: string): SayId | undefined => SAY[SAY_KEYS.findIndex(k => k[0] === code)]?.id;
