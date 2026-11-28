// VS-11 [VT]: the event -> emotion map (U21) and the rules around it.
import { describe, expect, it } from 'vitest';
import { EMOTE_SECS, EMOTION_MORPH, EMOTIONS, EVENT_EMOTION, GAME_EVENTS, emotionCell, emotionForEvent } from '../../shared/emotes';

describe('hero emotions on game events (VS-11)', () => {
  it('maps the five spec events', () => {
    expect(emotionForEvent('coin')).toBe('happy');
    expect(emotionForEvent('meteor')).toBe('surprised');
    expect(emotionForEvent('labTask')).toBe('thinking');
    expect(emotionForEvent('ko')).toBe('sad');
    expect(emotionForEvent('highFive')).toBe('laugh');
  });
  it('covers every event and never auto-shows angry', () => {
    for (const ev of GAME_EVENTS) expect(EVENT_EMOTION[ev]).toBeTruthy();
    expect(Object.values(EVENT_EMOTION)).not.toContain('angry');
  });
  it('has six distinct emotions, one sheet cell and one face morph each', () => {
    expect(new Set(EMOTIONS).size).toBe(6);
    expect(EMOTIONS.map(emotionCell)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(EMOTIONS.map(e => EMOTION_MORPH[e])).size).toBe(6);
  });
  it('shows the icon for 2-3 seconds', () => {
    expect(EMOTE_SECS).toBeGreaterThanOrEqual(2);
    expect(EMOTE_SECS).toBeLessThanOrEqual(3);
  });
});
