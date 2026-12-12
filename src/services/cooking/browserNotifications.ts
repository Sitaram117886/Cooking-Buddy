import { settingsRepository } from '@/database/repositories/settingsRepository';
import type { BrowserNotificationPermission } from '@/database/types';

export interface BrowserNotificationApiLike {
  readonly permission: 'default' | 'granted' | 'denied';
  requestPermission(): Promise<'default' | 'granted' | 'denied'>;
  create(title: string, options?: { body?: string; tag?: string }): void;
}

function getDefaultBrowserNotificationApi(): BrowserNotificationApiLike | null {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return null;
  }
  const NativeNotification = window.Notification;
  return {
    get permission() {
      return NativeNotification.permission;
    },
    requestPermission: () => NativeNotification.requestPermission(),
    create: (title, options) => {
      new NativeNotification(title, options);
    },
  };
}

export function readCurrentBrowserNotificationPermission(
  api: BrowserNotificationApiLike | null = getDefaultBrowserNotificationApi(),
): BrowserNotificationPermission {
  if (!api) {
    return 'unsupported';
  }
  return api.permission;
}

/**
 * Blueprint §14.3 / D10: MUST ONLY be invoked from an explicit user click opt-in.
 * Records the resulting permission state separately in `databaseMetadata`.
 */
export async function requestTimerBrowserNotificationPermission(options?: {
  api?: BrowserNotificationApiLike | null;
  persistPermission?: (perm: BrowserNotificationPermission) => Promise<void>;
}): Promise<BrowserNotificationPermission> {
  const api = options && 'api' in options ? options.api : getDefaultBrowserNotificationApi();
  const persist =
    options?.persistPermission ??
    ((perm: BrowserNotificationPermission) =>
      settingsRepository.setBrowserNotificationPermission(perm));

  if (!api) {
    await persist('unsupported').catch(() => {});
    return 'unsupported';
  }

  try {
    const result = await api.requestPermission();
    await persist(result).catch(() => {});
    return result;
  } catch {
    const fallback = api.permission;
    await persist(fallback).catch(() => {});
    return fallback;
  }
}

/** Fires an optional browser notification strictly when permission is already `granted`. */
export function showTimerExpiredBrowserNotification(
  params: { title: string; body: string; tag: string },
  api: BrowserNotificationApiLike | null = getDefaultBrowserNotificationApi(),
): boolean {
  if (!api || api.permission !== 'granted') {
    return false;
  }
  try {
    api.create(params.title, { body: params.body, tag: params.tag });
    return true;
  } catch {
    return false;
  }
}
