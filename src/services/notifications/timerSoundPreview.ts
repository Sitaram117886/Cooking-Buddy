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

export type TimerSoundPreviewStatus =
  'played' | 'muted' | 'unsupported' | 'temporarily_unavailable' | 'failed';

export interface TimerSoundPreviewResult {
  readonly ok: boolean;
  readonly status: TimerSoundPreviewStatus;
}

export interface BrowserNotificationRequestResult {
  readonly status: BrowserNotificationPermission | 'failed';
  readonly permission: BrowserNotificationPermission;
}

export function isWebAudioSupported(): boolean {
  return resolveAudioContextConstructor() !== null;
}

function scheduleTimerPreviewTones(
  ctx: AudioContext,
  sound: NotificationSound,
  clampedVolume: number,
): void {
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
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {});
    }
    scheduleTimerPreviewTones(ctx, sound, clampedVolume);
    return true;
  } catch {
    return false;
  }
}

/**
 * Async Web Audio preview that distinguishes in-app mute, unsupported browser API,
 * suspended/autoplay-blocked audio context, and runtime playback failures cleanly.
 */
export async function playTimerSoundPreviewWithStatus(
  sound: NotificationSound,
  volumePercent: number,
): Promise<TimerSoundPreviewResult> {
  const clampedVolume = Math.max(0, Math.min(100, volumePercent));
  if (clampedVolume === 0) {
    return { ok: false, status: 'muted' };
  }

  const Ctor = resolveAudioContextConstructor();
  if (!Ctor) {
    return { ok: false, status: 'unsupported' };
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctor();
    if (ctx.state === 'suspended') {
      if (typeof ctx.resume === 'function') {
        try {
          await ctx.resume();
        } catch {
          void ctx.close?.().catch(() => {});
          return { ok: false, status: 'temporarily_unavailable' };
        }
      }
      if (ctx.state === 'suspended') {
        void ctx.close?.().catch(() => {});
        return { ok: false, status: 'temporarily_unavailable' };
      }
    }

    scheduleTimerPreviewTones(ctx, sound, clampedVolume);
    return { ok: true, status: 'played' };
  } catch {
    void ctx?.close?.().catch(() => {});
    return { ok: false, status: 'failed' };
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
  const res = await requestBrowserNotificationPermissionWithStatus();
  return res.permission;
}

/**
 * Explicit user-triggered browser notification permission request that distinguishes
 * runtime request failures from user denials or unsupported browsers.
 */
export async function requestBrowserNotificationPermissionWithStatus(): Promise<BrowserNotificationRequestResult> {
  if (typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function') {
    return { status: 'unsupported', permission: 'unsupported' };
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'default' || result === 'granted' || result === 'denied') {
      return { status: result, permission: result };
    }
    return { status: 'unsupported', permission: 'unsupported' };
  } catch {
    return { status: 'failed', permission: getLiveBrowserNotificationPermission() };
  }
}

/**
 * Subscribes to live browser Notification permission changes via the Permissions API
 * (where supported) as well as tab focus / visibility return so settings stay in sync
 * after the user changes permissions in browser or OS settings.
 */
export function subscribeToBrowserNotificationPermission(
  onChange: (permission: BrowserNotificationPermission) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let active = true;
  let permissionStatus: PermissionStatus | null = null;

  const emitCurrent = () => {
    if (!active) return;
    onChange(getLiveBrowserNotificationPermission());
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      emitCurrent();
    }
  };

  window.addEventListener('focus', emitCurrent);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  const permissionsApi =
    typeof navigator !== 'undefined' &&
    navigator.permissions &&
    typeof navigator.permissions.query === 'function'
      ? navigator.permissions
      : null;

  if (permissionsApi) {
    void permissionsApi
      .query({ name: 'notifications' })
      .then((status) => {
        if (!active) return;
        permissionStatus = status;
        status.addEventListener('change', emitCurrent);
      })
      .catch(() => {
        // Safari or restricted contexts may reject permissions.query; focus/visibility fallback still applies.
      });
  }

  return () => {
    active = false;
    window.removeEventListener('focus', emitCurrent);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    permissionStatus?.removeEventListener('change', emitCurrent);
  };
}
