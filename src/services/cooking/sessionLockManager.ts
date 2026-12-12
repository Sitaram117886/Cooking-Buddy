import { generateRecordId, nowIsoTimestamp } from '@/database/db';
import {
  cookingSessionsRepository,
  DEFAULT_SESSION_LEASE_MS,
  type ClaimSessionOwnershipInput,
  type ClaimSessionOwnershipResult,
  type RenewSessionOwnershipResult,
} from '@/database/repositories/cookingSessionsRepository';
import type {
  CookingSessionOwnershipRecord,
  CookingSessionRecord,
  ExpectedSessionOwner,
  IsoTimestamp,
  SessionLockMode,
} from '@/database/types';

export const SESSION_LOCK_CHANNEL_NAME = 'cooking-buddy-session-locks';
export const SESSION_HEARTBEAT_INTERVAL_MS = 3_000;
export const DEFAULT_TAKEOVER_HANDOFF_TIMEOUT_MS = 2_000;

export type SessionLockChannelMessage =
  | {
      type: 'LOCK_ACQUIRED';
      sessionId: string;
      ownerTabId: string;
      fencingToken: number;
      revision: number;
    }
  | {
      type: 'LOCK_RELEASED';
      sessionId: string;
      ownerTabId: string;
      fencingToken: number;
    }
  | {
      type: 'SESSION_UPDATED';
      sessionId: string;
      ownerTabId: string;
      revision: number;
    }
  | {
      type: 'TAKEOVER_REQUEST';
      sessionId: string;
      requesterTabId: string;
    }
  | {
      type: 'TAKEOVER_ACK';
      sessionId: string;
      previousOwnerTabId: string;
      requesterTabId: string;
      finalRevision: number | null;
    };

export interface WebLocksApiLike {
  request<T>(
    name: string,
    options: { mode: 'exclusive'; ifAvailable: true },
    callback: (lock: unknown | null) => Promise<T> | T,
  ): Promise<T>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SessionOwnershipPersistenceAdapter {
  claimSessionOwnership(input: ClaimSessionOwnershipInput): Promise<ClaimSessionOwnershipResult>;
  renewSessionOwnership(params: {
    sessionId: string;
    ownerTabId: string;
    fencingToken: number;
    leaseDurationMs?: number;
    now?: IsoTimestamp;
  }): Promise<RenewSessionOwnershipResult>;
  releaseSessionOwnership(params: {
    sessionId: string;
    ownerTabId: string;
    fencingToken: number;
    now?: IsoTimestamp;
  }): Promise<boolean>;
  getById(sessionId: string): Promise<CookingSessionRecord | undefined>;
}

export type AcquireLockResult =
  | {
      readonly acquired: true;
      readonly ownership: CookingSessionOwnershipRecord;
      readonly session: CookingSessionRecord;
      readonly lockMode: SessionLockMode;
    }
  | {
      readonly acquired: false;
      readonly lockMode: SessionLockMode;
      readonly reason:
        | 'held_by_other_tab'
        | 'previous_owner_unresponsive'
        | 'lease_still_active'
        | 'storage_unavailable';
      readonly currentOwner?: CookingSessionOwnershipRecord | null;
      readonly session?: CookingSessionRecord | null;
      readonly retryAfterMs?: number;
    };

export interface SessionLockBroadcastChannelLike {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: unknown): void;
  close(): void;
}

export type SessionLockChannelFactory = (name: string) => SessionLockBroadcastChannelLike | null;

export interface SessionLockManagerOptions {
  tabId?: string;
  persistence?: SessionOwnershipPersistenceAdapter;
  webLocks?: WebLocksApiLike | null;
  storage?: StorageLike | null;
  channelFactory?: SessionLockChannelFactory;
  now?: () => IsoTimestamp;
  heartbeatIntervalMs?: number;
  leaseDurationMs?: number;
  takeoverTimeoutMs?: number;
}

function getDefaultWebLocks(): WebLocksApiLike | null {
  if (
    typeof navigator !== 'undefined' &&
    navigator.locks &&
    typeof navigator.locks.request === 'function'
  ) {
    return navigator.locks as unknown as WebLocksApiLike;
  }
  return null;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const testKey = '__cb_lock_probe__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

function getDefaultChannelFactory(): SessionLockChannelFactory {
  return (name: string) => {
    if (typeof BroadcastChannel === 'undefined') {
      return null;
    }
    try {
      return new BroadcastChannel(name) as unknown as SessionLockBroadcastChannelLike;
    } catch {
      return null;
    }
  };
}

function getAdvisoryStorageKey(sessionId: string): string {
  return `cb_session_lock_${sessionId}`;
}

function isLockChannelMessage(value: unknown): value is SessionLockChannelMessage {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const msg = value as { type?: unknown; sessionId?: unknown };
  return (
    typeof msg.sessionId === 'string' &&
    (msg.type === 'LOCK_ACQUIRED' ||
      msg.type === 'LOCK_RELEASED' ||
      msg.type === 'SESSION_UPDATED' ||
      msg.type === 'TAKEOVER_REQUEST' ||
      msg.type === 'TAKEOVER_ACK')
  );
}

/**
 * D12 Cross-Tab Session Ownership Manager.
 *
 * Guarantees & honest limitations:
 * - Primary mutual exclusion: Web Locks API (`ifAvailable: true`), kernel-enforced and
 *   released immediately by the browser on tab close or crash.
 * - Authoritative persistence boundary: IndexedDB `databaseMetadata` monotonic `fencingToken`
 *   claimed atomically inside a serializable `rw` transaction and verified alongside D05
 *   `expectedRevision` on every persistence write.
 * - Fallback when Web Locks unavailable: `localStorage` advisory hint + IndexedDB `rw` claim
 *   (or `indexeddb_only` when `localStorage` is also unavailable). `localStorage` itself is NOT
 *   atomic; IndexedDB claim serialization resolves initial races before editability, and
 *   persistence-boundary fencing prevents any stale/frozen tab from writing after takeover.
 * - Fail-closed when IndexedDB is unavailable: refuses to grant editable ownership.
 */
export class SessionLockManager {
  readonly tabId: string;
  private readonly persistence: SessionOwnershipPersistenceAdapter;
  private readonly webLocks: WebLocksApiLike | null;
  private readonly storage: StorageLike | null;
  private readonly now: () => IsoTimestamp;
  private readonly heartbeatIntervalMs: number;
  private readonly leaseDurationMs: number;
  private readonly takeoverTimeoutMs: number;

  private channel: SessionLockBroadcastChannelLike | null;
  private activeSessionId: string | null = null;
  private activeOwnership: CookingSessionOwnershipRecord | null = null;
  private releaseWebLockFn: (() => void) | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  private onTakeOverRequestedHandler: ((sessionId: string) => Promise<number | null>) | null = null;
  private onOwnershipLostHandler: ((sessionId: string, reason: string) => void) | null = null;
  private onPeerSessionUpdatedHandler: ((sessionId: string, revision: number) => void) | null =
    null;

  private pendingTakeoverWaiters = new Map<string, () => void>();

  constructor(options: SessionLockManagerOptions = {}) {
    this.tabId = options.tabId ?? generateRecordId('tab');
    this.persistence = options.persistence ?? cookingSessionsRepository;
    this.webLocks = 'webLocks' in options ? (options.webLocks ?? null) : getDefaultWebLocks();
    this.storage = 'storage' in options ? (options.storage ?? null) : getDefaultStorage();
    this.now = options.now ?? nowIsoTimestamp;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? SESSION_HEARTBEAT_INTERVAL_MS;
    this.leaseDurationMs = options.leaseDurationMs ?? DEFAULT_SESSION_LEASE_MS;
    this.takeoverTimeoutMs = options.takeoverTimeoutMs ?? DEFAULT_TAKEOVER_HANDOFF_TIMEOUT_MS;

    const factory = options.channelFactory ?? getDefaultChannelFactory();
    this.channel = factory(SESSION_LOCK_CHANNEL_NAME);
    if (this.channel) {
      this.channel.onmessage = (event) => {
        if (!isLockChannelMessage(event.data)) {
          return;
        }
        this.handleChannelMessage(event.data);
      };
    }
  }

  getLockMode(): SessionLockMode {
    if (this.webLocks) {
      return 'web_locks';
    }
    if (this.storage) {
      return 'storage_lease';
    }
    return 'indexeddb_only';
  }

  getExpectedOwner(): ExpectedSessionOwner | null {
    if (!this.activeOwnership || this.activeOwnership.releasedAt !== null) {
      return null;
    }
    return {
      ownerTabId: this.activeOwnership.ownerTabId,
      fencingToken: this.activeOwnership.fencingToken,
    };
  }

  getCurrentOwnership(): CookingSessionOwnershipRecord | null {
    return this.activeOwnership;
  }

  setHandlers(handlers: {
    onTakeOverRequested?: (sessionId: string) => Promise<number | null>;
    onOwnershipLost?: (sessionId: string, reason: string) => void;
    onPeerSessionUpdated?: (sessionId: string, revision: number) => void;
  }): void {
    this.onTakeOverRequestedHandler = handlers.onTakeOverRequested ?? null;
    this.onOwnershipLostHandler = handlers.onOwnershipLost ?? null;
    this.onPeerSessionUpdatedHandler = handlers.onPeerSessionUpdated ?? null;
  }

  private postMessage(msg: SessionLockChannelMessage): void {
    if (!this.channel) {
      return;
    }
    try {
      this.channel.postMessage(msg);
    } catch {
      // BroadcastChannel is best-effort coordination; IndexedDB fencing remains authoritative.
    }
  }

  private writeAdvisoryLease(ownership: CookingSessionOwnershipRecord): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(getAdvisoryStorageKey(ownership.sessionId), JSON.stringify(ownership));
    } catch {
      // Advisory hint failure never blocks authoritative IndexedDB ownership.
    }
  }

  private clearAdvisoryLease(sessionId: string, expectedToken: number): void {
    if (!this.storage) {
      return;
    }
    try {
      const raw = this.storage.getItem(getAdvisoryStorageKey(sessionId));
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as { ownerTabId?: string; fencingToken?: number };
      if (parsed.ownerTabId === this.tabId && parsed.fencingToken === expectedToken) {
        this.storage.removeItem(getAdvisoryStorageKey(sessionId));
      }
    } catch {
      // Ignore storage read errors.
    }
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(sessionId: string): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      void this.renewOnce(sessionId);
    }, this.heartbeatIntervalMs);
  }

  async renewOnce(sessionId: string): Promise<boolean> {
    if (
      !this.activeOwnership ||
      this.activeSessionId !== sessionId ||
      this.activeOwnership.releasedAt !== null
    ) {
      return false;
    }
    try {
      const result = await this.persistence.renewSessionOwnership({
        sessionId,
        ownerTabId: this.tabId,
        fencingToken: this.activeOwnership.fencingToken,
        leaseDurationMs: this.leaseDurationMs,
        now: this.now(),
      });
      if (!result.renewed) {
        this.handleLocalOwnershipLoss(sessionId, 'ownership_superseded_on_heartbeat');
        return false;
      }
      this.activeOwnership = result.ownership;
      this.writeAdvisoryLease(result.ownership);
      return true;
    } catch {
      // Transient IndexedDB error during heartbeat does not immediately discard ownership;
      // persistence-boundary checks remain enforced on every write.
      return false;
    }
  }

  private handleLocalOwnershipLoss(sessionId: string, reason: string): void {
    const previous = this.activeOwnership;
    this.stopHeartbeat();
    this.releaseWebLockInternal();
    this.activeOwnership = null;
    this.activeSessionId = null;
    if (previous) {
      this.clearAdvisoryLease(sessionId, previous.fencingToken);
    }
    this.onOwnershipLostHandler?.(sessionId, reason);
  }

  private releaseWebLockInternal(): void {
    const fn = this.releaseWebLockFn;
    this.releaseWebLockFn = null;
    if (fn) {
      fn();
    }
  }

  private acquireWebLockIfAvailable(sessionId: string): Promise<boolean> {
    if (!this.webLocks) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (val: boolean) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };

      void this.webLocks!.request(
        `cb-cooking-session-${sessionId}`,
        { mode: 'exclusive', ifAvailable: true },
        (lock) => {
          if (!lock) {
            finish(false);
            return Promise.resolve();
          }
          return new Promise<void>((releaseLock) => {
            this.releaseWebLockFn = releaseLock;
            finish(true);
          });
        },
      ).catch(() => {
        finish(false);
      });
    });
  }

  /**
   * Acquires exclusive ownership for `sessionId`, returning the freshly read latest session
   * record from IndexedDB upon success. Never allows unguarded editing if storage fails.
   */
  async acquire(sessionId: string): Promise<AcquireLockResult> {
    if (this.activeSessionId && this.activeSessionId !== sessionId) {
      await this.release();
    }

    const lockMode = this.getLockMode();
    let webLocksExclusiveConfirmed = false;

    if (lockMode === 'web_locks') {
      const gotWebLock = await this.acquireWebLockIfAvailable(sessionId);
      if (!gotWebLock) {
        try {
          const latestSession = await this.persistence.getById(sessionId);
          return {
            acquired: false,
            lockMode,
            reason: 'held_by_other_tab',
            session: latestSession ?? null,
          };
        } catch {
          return {
            acquired: false,
            lockMode,
            reason: 'storage_unavailable',
          };
        }
      }
      webLocksExclusiveConfirmed = true;
    }

    try {
      const claim = await this.persistence.claimSessionOwnership({
        sessionId,
        ownerTabId: this.tabId,
        lockMode,
        webLocksExclusiveConfirmed,
        leaseDurationMs: this.leaseDurationMs,
        now: this.now(),
      });

      if (!claim.acquired) {
        this.releaseWebLockInternal();
        const nowMs = Date.parse(this.now());
        const retryAfterMs = Math.max(0, Date.parse(claim.currentOwner.leaseExpiresAt) - nowMs);
        return {
          acquired: false,
          lockMode,
          reason: lockMode === 'web_locks' ? 'held_by_other_tab' : 'lease_still_active',
          currentOwner: claim.currentOwner,
          session: claim.session,
          retryAfterMs,
        };
      }

      this.activeSessionId = sessionId;
      this.activeOwnership = claim.ownership;
      this.writeAdvisoryLease(claim.ownership);
      this.startHeartbeat(sessionId);

      this.postMessage({
        type: 'LOCK_ACQUIRED',
        sessionId,
        ownerTabId: this.tabId,
        fencingToken: claim.ownership.fencingToken,
        revision: claim.session.revision,
      });

      return {
        acquired: true,
        ownership: claim.ownership,
        session: claim.session,
        lockMode,
      };
    } catch {
      this.releaseWebLockInternal();
      return {
        acquired: false,
        lockMode,
        reason: 'storage_unavailable',
      };
    }
  }

  /**
   * S7-D5 explicit cooperative Take Over:
   * 1. Sends TAKEOVER_REQUEST so a responsive previous owner pauses timers, saves, and releases.
   * 2. Waits up to `takeoverTimeoutMs` for acknowledgement or release.
   * 3. Re-runs `acquire(sessionId)` so the new owner gets fencingToken + 1 and reloads the
   *    latest persisted session from IndexedDB before becoming editable.
   * 4. If previous owner is alive and unresponsive, refuses to silently permit two writers.
   */
  async requestTakeOver(sessionId: string): Promise<AcquireLockResult> {
    const waiterKey = `${sessionId}:${this.tabId}`;
    const ackPromise = new Promise<boolean>((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          this.pendingTakeoverWaiters.delete(waiterKey);
          resolve(false);
        }
      }, this.takeoverTimeoutMs);

      this.pendingTakeoverWaiters.set(waiterKey, () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          this.pendingTakeoverWaiters.delete(waiterKey);
          resolve(true);
        }
      });
    });

    this.postMessage({
      type: 'TAKEOVER_REQUEST',
      sessionId,
      requesterTabId: this.tabId,
    });

    const receivedAck = await ackPromise;
    const result = await this.acquire(sessionId);
    if (!result.acquired && !receivedAck && result.reason === 'held_by_other_tab') {
      return {
        ...result,
        reason: 'previous_owner_unresponsive',
      };
    }
    return result;
  }

  broadcastSessionUpdated(sessionId: string, revision: number): void {
    this.postMessage({
      type: 'SESSION_UPDATED',
      sessionId,
      ownerTabId: this.tabId,
      revision,
    });
  }

  async release(): Promise<void> {
    const sessionId = this.activeSessionId;
    const ownership = this.activeOwnership;

    this.stopHeartbeat();
    this.activeSessionId = null;
    this.activeOwnership = null;

    if (sessionId && ownership) {
      this.clearAdvisoryLease(sessionId, ownership.fencingToken);
      try {
        await this.persistence.releaseSessionOwnership({
          sessionId,
          ownerTabId: this.tabId,
          fencingToken: ownership.fencingToken,
          now: this.now(),
        });
      } catch {
        // Ignore release errors during unload.
      }
      this.releaseWebLockInternal();
      this.postMessage({
        type: 'LOCK_RELEASED',
        sessionId,
        ownerTabId: this.tabId,
        fencingToken: ownership.fencingToken,
      });
    } else {
      this.releaseWebLockInternal();
    }
  }

  /** Synchronous best-effort cleanup for pagehide / unmount without blocking navigation. */
  releaseBestEffortSync(): void {
    const sessionId = this.activeSessionId;
    const ownership = this.activeOwnership;
    this.stopHeartbeat();
    this.activeSessionId = null;
    this.activeOwnership = null;
    if (sessionId && ownership) {
      this.clearAdvisoryLease(sessionId, ownership.fencingToken);
      void this.persistence
        .releaseSessionOwnership({
          sessionId,
          ownerTabId: this.tabId,
          fencingToken: ownership.fencingToken,
          now: this.now(),
        })
        .catch(() => {});
      this.releaseWebLockInternal();
      this.postMessage({
        type: 'LOCK_RELEASED',
        sessionId,
        ownerTabId: this.tabId,
        fencingToken: ownership.fencingToken,
      });
    } else {
      this.releaseWebLockInternal();
    }
  }

  private handleChannelMessage(msg: SessionLockChannelMessage): void {
    if (msg.type === 'TAKEOVER_REQUEST') {
      if (
        msg.requesterTabId === this.tabId ||
        this.activeSessionId !== msg.sessionId ||
        !this.activeOwnership
      ) {
        return;
      }
      void this.handleIncomingTakeOverRequest(msg.sessionId, msg.requesterTabId);
      return;
    }

    if (msg.type === 'TAKEOVER_ACK') {
      if (msg.requesterTabId === this.tabId) {
        const waiter = this.pendingTakeoverWaiters.get(`${msg.sessionId}:${this.tabId}`);
        waiter?.();
      }
      return;
    }

    if (msg.type === 'LOCK_RELEASED') {
      const waiter = this.pendingTakeoverWaiters.get(`${msg.sessionId}:${this.tabId}`);
      waiter?.();
      return;
    }

    if (msg.type === 'LOCK_ACQUIRED') {
      if (
        msg.ownerTabId !== this.tabId &&
        this.activeSessionId === msg.sessionId &&
        this.activeOwnership &&
        msg.fencingToken > this.activeOwnership.fencingToken
      ) {
        this.handleLocalOwnershipLoss(msg.sessionId, 'taken_over_by_peer');
      } else if (msg.ownerTabId !== this.tabId) {
        this.onPeerSessionUpdatedHandler?.(msg.sessionId, msg.revision);
      }
      return;
    }

    if (msg.type === 'SESSION_UPDATED' && msg.ownerTabId !== this.tabId) {
      this.onPeerSessionUpdatedHandler?.(msg.sessionId, msg.revision);
    }
  }

  private async handleIncomingTakeOverRequest(
    sessionId: string,
    requesterTabId: string,
  ): Promise<void> {
    let finalRevision: number | null = null;
    try {
      if (this.onTakeOverRequestedHandler) {
        finalRevision = await this.onTakeOverRequestedHandler(sessionId);
      }
    } catch {
      // Proceed to release even if final save failed so handoff does not deadlock.
    }

    await this.release();
    this.postMessage({
      type: 'TAKEOVER_ACK',
      sessionId,
      previousOwnerTabId: this.tabId,
      requesterTabId,
      finalRevision,
    });
    this.onOwnershipLostHandler?.(sessionId, 'cooperative_takeover');
  }

  dispose(): void {
    this.releaseBestEffortSync();
    for (const resolveWaiter of this.pendingTakeoverWaiters.values()) {
      resolveWaiter();
    }
    this.pendingTakeoverWaiters.clear();
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore close errors.
      }
      this.channel = null;
    }
  }
}
