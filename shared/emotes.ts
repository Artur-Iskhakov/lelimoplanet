// VS-11 / U21: which game event makes a hero show which emotion.
// Two channels agree: the face morph on the model (primary) and a shape icon in a bubble above the head (2-3 s),
// because faces do not read at play distance (about 64 px). Each icon is a different SHAPE, never colour only.
export const EMOTIONS = ['happy', 'laugh', 'surprised', 'thinking', 'sad', 'angry'] as const;
export type Emotion = (typeof EMOTIONS)[number];

/** Things that happen in the game and make the hero react. */
export const GAME_EVENTS = ['coin', 'meteor', 'labTask', 'ko', 'highFive'] as const;
export type GameEvent = (typeof GAME_EVENTS)[number];

/** Automatic reactions. "angry" is NOT here: it is only shown on demand (risk 7). */
export const EVENT_EMOTION: Readonly<Record<GameEvent, Emotion>> = {
  coin: 'happy',
  meteor: 'surprised',
  labTask: 'thinking',
  ko: 'sad',
  highFive: 'laugh',
};

export const emotionForEvent = (ev: GameEvent): Emotion => EVENT_EMOTION[ev];

/** How long the icon stays (spec: 2-3 s). */
export const EMOTE_SECS = 2.5;

/** The face morph on the hero models for each emotion ("angry" uses the "determined" face). */
export const EMOTION_MORPH: Readonly<Record<Emotion, string>> = {
  happy: 'happy', laugh: 'laugh', surprised: 'surprised', thinking: 'thinking', sad: 'sad', angry: 'determined',
};

/** Cell of the shared 3 x 2 sheet (the rim-glyph atlas on the models uses the same order). */
export const emotionCell = (e: Emotion) => EMOTIONS.indexOf(e);
