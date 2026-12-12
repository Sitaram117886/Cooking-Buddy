import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getLiveBrowserNotificationPermission,
  playTimerSoundPreview,
  requestBrowserNotificationPermissionExplicitly,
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
});
