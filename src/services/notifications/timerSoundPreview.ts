import type { BrowserNotificationPermission, NotificationSound } from '@/database';

export interface TimerSoundOption {
  readonly id: NotificationSound;
  readonly label: string;
  readonly description: string;
}

export const TIMER_SOUND_OPTIONS: readonly TimerSoundOption[] = [
  {
    id: 'classic_bell',
    label: 'Classic Bell',
    description: 'Clear resonant kitchen bell chime (default).',
  },
  {
    id: 'gentle_chime',
    label: 'Gentle Chime',
    description: 'Soft two-note harmonic tone.',
  },
  {
    id: 'kitchen_buzzer',
    label: 'Kitchen Buzzer',
    description: 'Distinct pulsed kitchen timer alert.',
  },
] as const;

type AudioContextCtor = new () => AudioContext;

function resolveAudioContextConstructor(): AudioContextCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Synthesizes a brief Web Audio preview for Cooking Studio timer sounds (D03, D10).
 * Located outside `src/features/cooking-studio/` to maintain strict Stage 7 isolation.
 * Returns `false` gracefully when muted (`volumePercent <= 0`) or Web Audio is unavailable.
 */
export function playTimerSoundPreview(sound: NotificationSound, volumePercent: number): boolean {
  const clampedVolume = Math.max(0, Math.min(100, volumePercent));
  if (clampedVolume === 0) {
    return false;
  }

  const Ctor = resolveAudioContextConstructor();
  if (!Ctor) {
    return false;
  }

  try {
    const ctx = new Ctor();
    const now = ctx.currentTime;
    const gainLevel = (clampedVolume / 100) * 0.25;

    const scheduleTone = (
      frequency: number,
      startOffset: number,
      duration: number,
      type: OscillatorType,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainLevel), now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (sound === 'classic_bell') {
      scheduleTone(880, 0, 0.55, 'sine');
      scheduleTone(1760, 0, 0.35, 'triangle');
    } else if (sound === 'gentle_chime') {
      scheduleTone(523.25, 0, 0.32, 'sine');
      scheduleTone(659.25, 0.18, 0.42, 'sine');
    } else {
      scheduleTone(660, 0, 0.16, 'square');
      scheduleTone(660, 0.22, 0.16, 'square');
      scheduleTone(660, 0.44, 0.16, 'square');
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {
        // Ignore close errors if browser already closed context.
      });
    }, 800);

    return true;
  } catch {
    return false;
  }
}

/** Reads current browser Notification permission status without prompting (Blueprint §14.3, D10). */
export function getLiveBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof Notification === 'undefined') {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'default' || perm === 'granted' || perm === 'denied') {
    return perm;
  }
  return 'unsupported';
}

/**
 * Requests browser notification permission ONLY after an explicit user click (Blueprint §14.3).
 * Never called automatically on page load.
 */
export async function requestBrowserNotificationPermissionExplicitly(): Promise<BrowserNotificationPermission> {
  if (typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function') {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'default' || result === 'granted' || result === 'denied') {
      return result;
    }
    return 'unsupported';
  } catch {
    return getLiveBrowserNotificationPermission();
  }
}
