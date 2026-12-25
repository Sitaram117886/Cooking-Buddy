import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getLiveBrowserNotificationPermission,
  isWebAudioSupported,
  playTimerSoundPreview,
  playTimerSoundPreviewWithStatus,
  requestBrowserNotificationPermissionExplicitly,
  requestBrowserNotificationPermissionWithStatus,
  subscribeToBrowserNotificationPermission,
  TIMER_SOUND_OPTIONS,
} from './timerSoundPreview';

describe('Timer sound preview and explicit notification permission helper (D03, D10)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('exposes the 3 approved sounds with classic_bell first and handles muted/unavailable AudioContext safely', () => {
    expect(TIMER_SOUND_OPTIONS.map((o) => o.id)).toEqual([
      'classic_bell',
      'gentle_chime',
      'kitchen_buzzer',
    ]);
    expect(playTimerSoundPreview('classic_bell', 0)).toBe(false);

    const startSpy = vi.fn();
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    class MockAudioContext {
      currentTime = 0;
      destination = {};
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: startSpy,
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      close = closeSpy;
    }

    vi.stubGlobal('AudioContext', MockAudioContext);
    expect(playTimerSoundPreview('classic_bell', 80)).toBe(true);
    expect(playTimerSoundPreview('gentle_chime', 60)).toBe(true);
    expect(playTimerSoundPreview('kitchen_buzzer', 100)).toBe(true);
    expect(startSpy).toHaveBeenCalled();
  });

  it('reads browser Notification permission without prompting and only requests on explicit invocation', async () => {
    const reqSpy = vi.fn().mockResolvedValue('granted');
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: reqSpy,
    });

    expect(getLiveBrowserNotificationPermission()).toBe('default');
    expect(reqSpy).not.toHaveBeenCalled();

    const granted = await requestBrowserNotificationPermissionExplicitly();
    expect(reqSpy).toHaveBeenCalledTimes(1);
    expect(granted).toBe('granted');
  });

  it('distinguishes muted, unsupported, suspended/temporarily_unavailable, failed, and resumed Web Audio preview states', async () => {
    // 1. Muted in-app preference
    expect(await playTimerSoundPreviewWithStatus('classic_bell', 0)).toEqual({
      ok: false,
      status: 'muted',
    });

    // 2. Unsupported browser API
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(isWebAudioSupported()).toBe(false);
    expect(await playTimerSoundPreviewWithStatus('classic_bell', 80)).toEqual({
      ok: false,
      status: 'unsupported',
    });

    // 3. Suspended AudioContext that cannot resume -> temporarily_unavailable
    class SuspendedBlockedAudioContext {
      state = 'suspended';
      resume = vi.fn().mockRejectedValue(new Error('Autoplay blocked'));
      close = vi.fn().mockResolvedValue(undefined);
    }
    vi.stubGlobal('AudioContext', SuspendedBlockedAudioContext);
    expect(isWebAudioSupported()).toBe(true);
    expect(await playTimerSoundPreviewWithStatus('classic_bell', 80)).toEqual({
      ok: false,
      status: 'temporarily_unavailable',
    });

    // 4. Suspended AudioContext that resumes cleanly -> played
    class ResumableAudioContext {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      resume = vi.fn(async () => {
        this.state = 'running';
      });
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      close = vi.fn().mockResolvedValue(undefined);
    }
    vi.stubGlobal('AudioContext', ResumableAudioContext);
    expect(await playTimerSoundPreviewWithStatus('gentle_chime', 70)).toEqual({
      ok: true,
      status: 'played',
    });

    // 5. Runtime error -> failed
    class BrokenAudioContext {
      constructor() {
        throw new Error('Hardware audio device unavailable');
      }
    }
    vi.stubGlobal('AudioContext', BrokenAudioContext);
    expect(await playTimerSoundPreviewWithStatus('kitchen_buzzer', 70)).toEqual({
      ok: false,
      status: 'failed',
    });
  });

  it('distinguishes notification permission request failures and syncs live permission changes on focus/visibility', async () => {
    const mockNotif = {
      permission: 'denied' as 'default' | 'granted' | 'denied',
      requestPermission: vi.fn().mockRejectedValue(new Error('Prompt failed')),
    };
    vi.stubGlobal('Notification', mockNotif);

    expect(await requestBrowserNotificationPermissionWithStatus()).toEqual({
      status: 'failed',
      permission: 'denied',
    });

    const onChange = vi.fn();
    const unsub = subscribeToBrowserNotificationPermission(onChange);
    mockNotif.permission = 'granted';
    window.dispatchEvent(new Event('focus'));
    expect(onChange).toHaveBeenCalledWith('granted');

    onChange.mockClear();
    unsub();
    mockNotif.permission = 'denied';
    window.dispatchEvent(new Event('focus'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
