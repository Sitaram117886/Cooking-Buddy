import { describe, expect, it, vi } from 'vitest';
import {
  readCurrentBrowserNotificationPermission,
  requestTimerBrowserNotificationPermission,
  showTimerExpiredBrowserNotification,
  type BrowserNotificationApiLike,
} from './browserNotifications';

describe('browserNotifications (§14.3 & D10 opt-in)', () => {
  it('returns unsupported and persists unsupported when Notification API is unavailable', async () => {
    const persist = vi.fn(async () => {});
    expect(readCurrentBrowserNotificationPermission(null)).toBe('unsupported');
    const perm = await requestTimerBrowserNotificationPermission({
      api: null,
      persistPermission: persist,
    });
    expect(perm).toBe('unsupported');
    expect(persist).toHaveBeenCalledWith('unsupported');
    expect(
      showTimerExpiredBrowserNotification({ title: 'Timer', body: 'Done', tag: 't1' }, null),
    ).toBe(false);
  });

  it('requests permission only when explicitly called, persists result, and fires notifications only when granted', async () => {
    let permission: 'default' | 'granted' | 'denied' = 'default';
    const createSpy = vi.fn();
    const api: BrowserNotificationApiLike = {
      get permission() {
        return permission;
      },
      requestPermission: vi.fn(async () => {
        permission = 'granted';
        return permission;
      }),
      create: createSpy,
    };
    const persist = vi.fn(async () => {});

    // Does not send before granted
    expect(showTimerExpiredBrowserNotification({ title: 'T', body: 'B', tag: 't1' }, api)).toBe(
      false,
    );

    const granted = await requestTimerBrowserNotificationPermission({
      api,
      persistPermission: persist,
    });
    expect(granted).toBe('granted');
    expect(persist).toHaveBeenCalledWith('granted');

    expect(
      showTimerExpiredBrowserNotification({ title: 'Timer done', body: 'Task 1', tag: 't1' }, api),
    ).toBe(true);
    expect(createSpy).toHaveBeenCalledWith('Timer done', { body: 'Task 1', tag: 't1' });
  });
});
