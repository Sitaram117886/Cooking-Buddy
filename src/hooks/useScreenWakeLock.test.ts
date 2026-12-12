import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useScreenWakeLock, type ScreenWakeLockApiLike } from './useScreenWakeLock';

describe('useScreenWakeLock (§8.3)', () => {
  it('degrades silently when Screen Wake Lock API is unsupported', () => {
    const { result } = renderHook(() => useScreenWakeLock(true, null));
    expect(result.current.isSupported).toBe(false);
    expect(result.current.isActive).toBe(false);
  });

  it('acquires when enabled, releases when disabled, and degrades silently if request rejects', async () => {
    const releaseSpy = vi.fn(async () => {});
    const requestSpy = vi.fn(async () => ({
      released: false,
      release: releaseSpy,
    }));
    const api: ScreenWakeLockApiLike = { request: requestSpy };

    const { result, rerender } = renderHook(({ enabled }) => useScreenWakeLock(enabled, api), {
      initialProps: { enabled: true },
    });

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    });
    expect(requestSpy).toHaveBeenCalledWith('screen');

    rerender({ enabled: false });
    await waitFor(() => {
      expect(result.current.isActive).toBe(false);
    });
    expect(releaseSpy).toHaveBeenCalledTimes(1);

    // Rejection degrades silently
    const failingApi: ScreenWakeLockApiLike = {
      request: vi.fn(async () => {
        throw new Error('Low battery');
      }),
    };
    const { result: failResult } = renderHook(() => useScreenWakeLock(true, failingApi));
    await act(async () => {
      await Promise.resolve();
    });
    expect(failResult.current.isSupported).toBe(true);
    expect(failResult.current.isActive).toBe(false);
  });
});
