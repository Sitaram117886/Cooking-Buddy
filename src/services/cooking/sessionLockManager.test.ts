import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCookingSessionsRepository,
  createDatabase,
  CrossTabChangeNotifier,
  type CookingBuddyDatabase,
} from '@/database';
import { buildLegacyV1Snapshot } from '../../../tests/fixtures/cookingStudioFixtures';
import {
  SessionLockManager,
  type SessionLockBroadcastChannelLike,
  type StorageLike,
  type WebLocksApiLike,
} from './sessionLockManager';

function createInMemoryBroadcastHub() {
  const peers = new Set<SessionLockBroadcastChannelLike>();
  const factory = (): SessionLockBroadcastChannelLike => {
    const channel: SessionLockBroadcastChannelLike = {
      onmessage: null,
      postMessage(message: unknown) {
        for (const peer of peers) {
          if (peer !== channel && peer.onmessage) {
            peer.onmessage({ data: structuredClone(message) });
          }
        }
      },
      close() {
        peers.delete(channel);
      },
    };
    peers.add(channel);
    return channel;
  };
  return { factory };
}

function createInMemoryWebLocks(): WebLocksApiLike {
  const held = new Set<string>();
  return {
    async request(name, _options, callback) {
      if (held.has(name)) {
        return await callback(null);
      }
      held.add(name);
      try {
        return await callback({ name });
      } finally {
        held.delete(name);
      }
    },
  };
}

function createInMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('SessionLockManager (D12 ownership, fencing tokens & fallbacks)', () => {
  let db: CookingBuddyDatabase;
  let sessionsRepo: ReturnType<typeof createCookingSessionsRepository>;
  let currentNowMs: number;
  const nowIso = () => new Date(currentNowMs).toISOString();

  beforeEach(async () => {
    currentNowMs = Date.parse('2026-12-12T10:00:00.000Z');
    db = createDatabase(`cb_lock_test_${Math.random().toString(36).slice(2)}`);
    await db.open();
    sessionsRepo = createCookingSessionsRepository(db, new CrossTabChangeNotifier());
  });

  afterEach(async () => {
    await db.delete();
  });

  it('enforces Web Locks primary exclusion, cooperative Take Over, and fencing token increment', async () => {
    const session = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: nowIso() },
    );

    const webLocks = createInMemoryWebLocks();
    const hub = createInMemoryBroadcastHub();
    const tab1 = new SessionLockManager({
      tabId: 'tab-1',
      persistence: sessionsRepo,
      webLocks,
      storage: null,
      channelFactory: hub.factory,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
    });
    const tab2 = new SessionLockManager({
      tabId: 'tab-2',
      persistence: sessionsRepo,
      webLocks,
      storage: null,
      channelFactory: hub.factory,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
    });

    const tab1Lost = vi.fn();
    tab1.setHandlers({
      onTakeOverRequested: async (sid) => {
        // Tab 1 flushes a final save before releasing control (S7-D5)
        const owner = tab1.getExpectedOwner()!;
        const saved = await sessionsRepo.autosaveSession(
          sid,
          1,
          { servings: 6 },
          { now: nowIso(), expectedOwner: owner },
        );
        return saved.revision;
      },
      onOwnershipLost: tab1Lost,
    });

    const acq1 = await tab1.acquire(session.sessionId);
    expect(acq1.acquired).toBe(true);
    if (!acq1.acquired) throw new Error('expected tab1 acquire');
    expect(acq1.ownership.fencingToken).toBe(1);
    expect(acq1.lockMode).toBe('web_locks');

    // Tab 2 cannot acquire while Tab 1 holds the Web Lock
    const acq2 = await tab2.acquire(session.sessionId);
    expect(acq2.acquired).toBe(false);
    if (acq2.acquired) throw new Error('expected tab2 blocked');
    expect(acq2.reason).toBe('held_by_other_tab');

    // Explicit cooperative Take Over: Tab 1 saves servings=6 & releases; Tab 2 reloads latest state & gets fencingToken=2
    const takeover = await tab2.requestTakeOver(session.sessionId);
    expect(takeover.acquired).toBe(true);
    if (!takeover.acquired) throw new Error('expected takeover success');
    expect(takeover.ownership.fencingToken).toBe(2);
    expect(takeover.session.servings).toBe(6);
    expect(takeover.session.revision).toBe(2);
    expect(tab1Lost).toHaveBeenCalledWith(session.sessionId, 'cooperative_takeover');

    tab1.dispose();
    tab2.dispose();
  });

  it('refuses to silently bypass an unresponsive Web Lock holder during Take Over', async () => {
    const session = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: nowIso() },
    );

    const webLocks = createInMemoryWebLocks();
    // Separate broadcast channels simulate a frozen/unresponsive Tab 1
    const tab1 = new SessionLockManager({
      tabId: 'tab-frozen',
      persistence: sessionsRepo,
      webLocks,
      storage: null,
      channelFactory: () => null,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
    });
    const tab2 = new SessionLockManager({
      tabId: 'tab-requester',
      persistence: sessionsRepo,
      webLocks,
      storage: null,
      channelFactory: () => null,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
      takeoverTimeoutMs: 40,
    });

    await tab1.acquire(session.sessionId);
    const result = await tab2.requestTakeOver(session.sessionId);
    expect(result.acquired).toBe(false);
    if (!result.acquired) {
      expect(result.reason).toBe('previous_owner_unresponsive');
    }

    tab1.dispose();
    tab2.dispose();
  });

  it('serializes concurrent localStorage-fallback acquisitions via IndexedDB claim and supports 12s stale-lease recovery + heartbeat demotion', async () => {
    const session = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: nowIso() },
    );

    const sharedStorage = createInMemoryStorage();
    const tab1 = new SessionLockManager({
      tabId: 'tab-fallback-1',
      persistence: sessionsRepo,
      webLocks: null,
      storage: sharedStorage,
      channelFactory: () => null,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
      leaseDurationMs: 12_000,
    });
    const tab2 = new SessionLockManager({
      tabId: 'tab-fallback-2',
      persistence: sessionsRepo,
      webLocks: null,
      storage: sharedStorage,
      channelFactory: () => null,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
      leaseDurationMs: 12_000,
      takeoverTimeoutMs: 30,
    });

    const tab1Lost = vi.fn();
    tab1.setHandlers({ onOwnershipLost: tab1Lost });

    // Race both tabs simultaneously without Web Locks: IndexedDB serializes and grants exactly one winner
    const [r1, r2] = await Promise.all([
      tab1.acquire(session.sessionId),
      tab2.acquire(session.sessionId),
    ]);
    const winners = [r1, r2].filter((r) => r.acquired);
    const losers = [r1, r2].filter((r) => !r.acquired);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);

    const loserTab = r1.acquired ? tab2 : tab1;
    const winnerTab = r1.acquired ? tab1 : tab2;

    // While lease is fresh (5s), loser cannot steal ownership
    currentNowMs += 5_000;
    const earlyTakeover = await loserTab.requestTakeOver(session.sessionId);
    expect(earlyTakeover.acquired).toBe(false);
    if (!earlyTakeover.acquired) {
      expect(earlyTakeover.reason).toBe('lease_still_active');
    }

    // After 12s lease expiry without heartbeat, loser claims fencingToken = 2
    currentNowMs += 10_000;
    const staleTakeover = await loserTab.requestTakeOver(session.sessionId);
    expect(staleTakeover.acquired).toBe(true);
    if (staleTakeover.acquired) {
      expect(staleTakeover.ownership.fencingToken).toBe(2);
    }

    // When frozen winner later attempts heartbeat renewal, it immediately detects loss and demotes
    const renewed = await winnerTab.renewOnce(session.sessionId);
    expect(renewed).toBe(false);
    if (winnerTab === tab1) {
      expect(tab1Lost).toHaveBeenCalledWith(session.sessionId, 'ownership_superseded_on_heartbeat');
    }

    tab1.dispose();
    tab2.dispose();
  });

  it('degrades to indexeddb_only when both Web Locks and localStorage are unavailable, and fails closed when IndexedDB fails', async () => {
    const session = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 2,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: nowIso() },
    );

    const idbOnly = new SessionLockManager({
      tabId: 'tab-idb-only',
      persistence: sessionsRepo,
      webLocks: null,
      storage: null,
      channelFactory: () => null,
      now: nowIso,
      heartbeatIntervalMs: 60_000,
    });
    expect(idbOnly.getLockMode()).toBe('indexeddb_only');
    const res = await idbOnly.acquire(session.sessionId);
    expect(res.acquired).toBe(true);
    idbOnly.dispose();

    // Fail-closed when IndexedDB is unavailable
    const brokenManager = new SessionLockManager({
      tabId: 'tab-broken',
      persistence: {
        ...sessionsRepo,
        claimSessionOwnership: async () => {
          throw new Error('IndexedDB unavailable');
        },
      },
      webLocks: null,
      storage: null,
      channelFactory: () => null,
      now: nowIso,
    });
    const failed = await brokenManager.acquire(session.sessionId);
    expect(failed.acquired).toBe(false);
    if (!failed.acquired) {
      expect(failed.reason).toBe('storage_unavailable');
    }
    brokenManager.dispose();
  });
});
