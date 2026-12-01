import { useSyncExternalStore } from 'react';
import { currentSkin, type Skin } from './skin';

export const SOUND_STORAGE_KEY = 'bitatlas.ui.sound';
export type UiSoundKind = 'tap' | 'flip' | 'stamp' | 'ignite' | 'complete' | 'wrong';

const listeners = new Set<() => void>();
let enabledState: boolean | null = null;
let sharedAudioContext: AudioContext | null = null;

function readStoredSound(): boolean {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function storedSoundEnabled(): boolean {
  return readStoredSound();
}

export function isSoundEnabled(): boolean {
  if (enabledState === null) {
    enabledState = readStoredSound();
  }
  return enabledState;
}

export function applySoundEnabled(enabled: boolean): void {
  enabledState = enabled;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage may be blocked; keep the in-memory toggle working for this tab.
  }
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeSound(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SOUND_STORAGE_KEY || event.key === null) {
      enabledState = readStoredSound();
      onChange();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(onChange);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(subscribeSound, isSoundEnabled);
}

/** Reset cached module state between unit tests. */
export function resetSoundStateForTest(): void {
  enabledState = null;
  sharedAudioContext = null;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedAudioContext) {
      sharedAudioContext = new Ctor();
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume().catch(() => {});
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  startAt: number,
  duration: number,
  type: OscillatorType,
  fromHz: number,
  toHz: number,
  peakGain: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, startAt);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), startAt + duration);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.01);
}

/**
 * Plays a short, subtle synthesized micro-sound matching the active skin.
 * Strictly opt-in (silent by default) and safe in non-audio/jsdom environments.
 */
export function playSkinSound(kind: UiSoundKind, skin: Skin = currentSkin()): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    if (skin === 'splitflap') {
      // Crisp mechanical split-flap clack / ET66 latch.
      if (kind === 'complete' || kind === 'flip') {
        scheduleTone(ctx, now, 0.042, 'triangle', 340, 88, 0.075);
        scheduleTone(ctx, now + 0.048, 0.052, 'triangle', 460, 130, 0.06);
      } else if (kind === 'ignite') {
        scheduleTone(ctx, now, 0.036, 'triangle', 290, 120, 0.06);
        scheduleTone(ctx, now + 0.04, 0.07, 'sine', 580, 740, 0.045);
      } else if (kind === 'wrong') {
        scheduleTone(ctx, now, 0.065, 'sawtooth', 190, 115, 0.04);
      } else {
        scheduleTone(ctx, now, 0.038, 'triangle', 260, 82, 0.06);
      }
      return;
    }

    if (skin === 'observatory') {
      // Soft celestial brass astrolabe chime harmonics.
      if (kind === 'complete' || kind === 'ignite') {
        scheduleTone(ctx, now, 0.16, 'sine', 528, 660, 0.045);
        scheduleTone(ctx, now + 0.065, 0.2, 'sine', 792, 880, 0.036);
      } else if (kind === 'flip') {
        scheduleTone(ctx, now, 0.11, 'sine', 660, 740, 0.04);
      } else if (kind === 'wrong') {
        scheduleTone(ctx, now, 0.095, 'triangle', 240, 175, 0.04);
      } else {
        scheduleTone(ctx, now, 0.075, 'sine', 587, 528, 0.038);
      }
      return;
    }

    if (skin === 'oscilloscope') {
      // Tektronix rotary detent click, phosphor trigger chirp, and PLL lock pips.
      if (kind === 'flip') {
        scheduleTone(ctx, now, 0.026, 'square', 480, 160, 0.042);
        scheduleTone(ctx, now + 0.018, 0.034, 'triangle', 720, 540, 0.036);
      } else if (kind === 'ignite') {
        scheduleTone(ctx, now, 0.048, 'sawtooth', 380, 880, 0.032);
        scheduleTone(ctx, now + 0.036, 0.072, 'sine', 960, 1040, 0.042);
      } else if (kind === 'complete') {
        scheduleTone(ctx, now, 0.046, 'sine', 660, 680, 0.044);
        scheduleTone(ctx, now + 0.052, 0.088, 'sine', 990, 1020, 0.046);
      } else if (kind === 'stamp') {
        scheduleTone(ctx, now, 0.038, 'square', 360, 150, 0.042);
      } else if (kind === 'wrong') {
        scheduleTone(ctx, now, 0.085, 'sawtooth', 175, 118, 0.042);
      } else {
        scheduleTone(ctx, now, 0.032, 'triangle', 580, 420, 0.04);
      }
      return;
    }

    if (skin === 'lithograph') {
      // Quartz crystal oscillator pure sine overtones for EUV silicon lithography.
      if (kind === 'complete') {
        scheduleTone(ctx, now, 0.09, 'sine', 1046, 1052, 0.044);
        scheduleTone(ctx, now + 0.046, 0.1, 'sine', 1318, 1324, 0.04);
        scheduleTone(ctx, now + 0.095, 0.14, 'sine', 1568, 1574, 0.036);
      } else if (kind === 'ignite') {
        scheduleTone(ctx, now, 0.075, 'sine', 1046, 1174, 0.046);
        scheduleTone(ctx, now + 0.04, 0.105, 'sine', 1568, 1580, 0.028);
      } else if (kind === 'flip') {
        scheduleTone(ctx, now, 0.055, 'sine', 880, 886, 0.04);
        scheduleTone(ctx, now + 0.028, 0.08, 'sine', 1318, 1324, 0.032);
      } else if (kind === 'stamp') {
        scheduleTone(ctx, now, 0.078, 'sine', 1174, 988, 0.044);
      } else if (kind === 'wrong') {
        scheduleTone(ctx, now, 0.085, 'triangle', 330, 260, 0.042);
      } else {
        scheduleTone(ctx, now, 0.085, 'sine', 1046, 1052, 0.044);
        scheduleTone(ctx, now + 0.008, 0.055, 'sine', 2093, 2088, 0.016);
      }
      return;
    }

    if (skin === 'almanac') {
      // Warm muffled woodblock / cinnabar seal press.
      if (kind === 'complete' || kind === 'stamp') {
        scheduleTone(ctx, now, 0.065, 'sine', 210, 95, 0.07);
      } else if (kind === 'ignite') {
        scheduleTone(ctx, now, 0.14, 'sine', 528, 660, 0.045);
      } else if (kind === 'wrong') {
        scheduleTone(ctx, now, 0.07, 'triangle', 180, 125, 0.045);
      } else {
        scheduleTone(ctx, now, 0.045, 'sine', 280, 150, 0.05);
      }
      return;
    }

    // Classic: quiet mechanical keycap tap.
    if (kind === 'complete' || kind === 'ignite') {
      scheduleTone(ctx, now, 0.045, 'triangle', 420, 620, 0.045);
    } else if (kind === 'wrong') {
      scheduleTone(ctx, now, 0.055, 'triangle', 220, 150, 0.04);
    } else {
      scheduleTone(ctx, now, 0.03, 'triangle', 320, 140, 0.045);
    }
  } catch {
    // Audio errors must never interrupt studying.
  }
}
