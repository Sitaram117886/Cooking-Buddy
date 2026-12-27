// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  assertExpectedRevision,
  CrossTabChangeNotifier,
  isDatabaseChangeEvent,
  nextRevision,
  type BroadcastChannelLike,
} from './concurrency';
import { RevisionConflictError } from './errors';

function createInMemoryChannelBus() {
  const subscribers = new Map<string, Set<(event: MessageEvent<unknown>) => void>>();

  return (name: string): BroadcastChannelLike => {
    const localListeners = new Set<(event: MessageEvent<unknown>) => void>();
    if (!subscribers.has(name)) {
      subscribers.set(name, new Set());
    }
    const bus = subscribers.get(name)!;

    return {
      postMessage(message: unknown) {
        const evt = { data: structuredClone(message) } as MessageEvent<unknown>;
        for (const listener of bus) {
          if (!localListeners.has(listener)) {
            listener(evt);
          }
        }
      },
      addEventListener(_type, listener) {
        localListeners.add(listener);
        bus.add(listener);
      },
      removeEventListener(_type, listener) {
        localListeners.delete(listener);
        bus.delete(listener);
      },
      close() {
        for (const listener of localListeners) {
          bus.delete(listener);
        }
        localListeners.clear();
      },
    };
  };
}

describe('revision checks and CrossTabChangeNotifier (D05)', () => {
  it('increments revisions and rejects stale writes with RevisionConflictError', () => {
    expect(nextRevision(1)).toBe(2);
    expect(() => assertExpectedRevision('personalNotes', 'pnote_1', 2, 2)).not.toThrow();
    expect(() => assertExpectedRevision('personalNotes', 'pnote_1', 1, 2)).toThrow(
      RevisionConflictError,
    );
  });

  it('delivers change notifications to remote tabs and ignores self-echoes', () => {
    const channelFactory = createInMemoryChannelBus();
    const tabA = new CrossTabChangeNotifier({ tabId: 'tab_a', channelFactory });
    const tabB = new CrossTabChangeNotifier({ tabId: 'tab_b', channelFactory });

    const listenerA = vi.fn();
    const listenerB = vi.fn();
    const unsubA = tabA.subscribe(listenerA);
    const unsubB = tabB.subscribe(listenerB);

    tabA.notify({
      table: 'personalNotes',
      recordId: 'pnote_42',
      operation: 'update',
      revision: 3,
    });

    expect(listenerA).not.toHaveBeenCalled();
    expect(listenerB).toHaveBeenCalledTimes(1);
    expect(listenerB).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'record_changed',
        table: 'personalNotes',
        recordId: 'pnote_42',
        operation: 'update',
        revision: 3,
        senderTabId: 'tab_a',
      }),
    );

    // Same-tab subscribeLocal receives local commits without altering remote-only subscribe
    const localListenerA = vi.fn();
    const unsubLocalA = tabA.subscribeLocal(localListenerA);
    tabA.notify({
      table: 'cookingSessions',
      recordId: 'sess_99',
      operation: 'create',
      revision: 1,
    });
    expect(localListenerA).toHaveBeenCalledTimes(1);
    expect(localListenerA).toHaveBeenCalledWith(
      expect.objectContaining({
        table: 'cookingSessions',
        recordId: 'sess_99',
        operation: 'create',
      }),
    );
    expect(listenerA).not.toHaveBeenCalled();
    expect(listenerB).toHaveBeenCalledTimes(2);

    unsubLocalA();
    unsubA();
    unsubB();
    tabA.close();
    tabB.close();
  });

  it('gracefully no-ops when BroadcastChannel is unavailable and ignores malformed incoming payloads', () => {
    const originalBC = globalThis.BroadcastChannel;
    // Simulate environment without BroadcastChannel
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      const offlineNotifier = new CrossTabChangeNotifier({ tabId: 'tab_offline' });
      const listener = vi.fn();
      const unsub = offlineNotifier.subscribe(listener);
      const evt = offlineNotifier.notify({
        table: 'favourites',
        recordId: 'cb-in-00001',
        operation: 'create',
        revision: 1,
      });
      expect(evt.recordId).toBe('cb-in-00001');
      expect(listener).not.toHaveBeenCalled();
      unsub();
      offlineNotifier.close();
    } finally {
      Object.defineProperty(globalThis, 'BroadcastChannel', {
        value: originalBC,
        configurable: true,
        writable: true,
      });
    }

    // Structural guard rejects malformed payloads over BroadcastChannel
    expect(isDatabaseChangeEvent(null)).toBe(false);
    expect(isDatabaseChangeEvent({ type: 'record_changed', table: 'unknownTable' })).toBe(false);

    const channelFactory = createInMemoryChannelBus();
    const receiver = new CrossTabChangeNotifier({ tabId: 'tab_recv', channelFactory });
    const rawSender = channelFactory('cooking-buddy-db-changes');
    const listener = vi.fn();
    receiver.subscribe(listener);

    rawSender.postMessage({ type: 'record_changed', table: 'not_a_table', senderTabId: 'x' });
    rawSender.postMessage('malformed-string');
    expect(listener).not.toHaveBeenCalled();

    rawSender.close();
    receiver.close();
  });
});
