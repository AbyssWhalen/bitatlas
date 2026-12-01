import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applySoundEnabled,
  isSoundEnabled,
  playSkinSound,
  resetSoundStateForTest,
  SOUND_STORAGE_KEY,
  storedSoundEnabled,
} from './ui-sound';

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem(SOUND_STORAGE_KEY);
  resetSoundStateForTest();
});

describe('ui sound preference', () => {
  it('defaults to off and persists explicit toggles', () => {
    expect(storedSoundEnabled()).toBe(false);
    expect(isSoundEnabled()).toBe(false);

    applySoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
    expect(storedSoundEnabled()).toBe(true);
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('on');

    applySoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('off');
  });

  it('keeps working in memory when storage throws and stays safe without AudioContext', () => {
    const blocked = () => { throw new DOMException('Blocked', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

    applySoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
    expect(() => playSkinSound('flip', 'splitflap')).not.toThrow();
    expect(() => playSkinSound('ignite', 'observatory')).not.toThrow();
    expect(() => playSkinSound('flip', 'oscilloscope')).not.toThrow();
    expect(() => playSkinSound('ignite', 'oscilloscope')).not.toThrow();
    expect(() => playSkinSound('complete', 'oscilloscope')).not.toThrow();
    expect(() => playSkinSound('stamp', 'oscilloscope')).not.toThrow();
    expect(() => playSkinSound('wrong', 'oscilloscope')).not.toThrow();
    expect(() => playSkinSound('tap', 'oscilloscope')).not.toThrow();
    expect(() => playSkinSound('flip', 'lithograph')).not.toThrow();
    expect(() => playSkinSound('ignite', 'lithograph')).not.toThrow();
    expect(() => playSkinSound('complete', 'lithograph')).not.toThrow();
    expect(() => playSkinSound('stamp', 'lithograph')).not.toThrow();
    expect(() => playSkinSound('wrong', 'lithograph')).not.toThrow();
    expect(() => playSkinSound('tap', 'lithograph')).not.toThrow();
    expect(() => playSkinSound('stamp', 'almanac')).not.toThrow();
    expect(() => playSkinSound('tap', 'classic')).not.toThrow();
  });
});
