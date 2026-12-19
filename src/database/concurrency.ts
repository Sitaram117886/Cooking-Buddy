import { generateRecordId, nowIsoTimestamp } from './db';
import { RevisionConflictError } from './errors';
import type { DatabaseChangeEvent, DatabaseTableName } from './types';

export const DATABASE_BROADCAST_CHANNEL_NAME = 'cooking-buddy-db-changes';

export interface BroadcastChannelLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
  close(): void;
}

export type ChannelFactory = (name: string) => BroadcastChannelLike;

export type ChangeListener = (event: DatabaseChangeEvent) => void;

export function assertExpectedRevision(
  table: string,
  recordId: string,
  expectedRevision: number,
  actualRevision: number,
): void {
  if (expectedRevision !== actualRevision) {
    throw new RevisionConflictError(table, recordId, expectedRevision, actualRevision);
  }
}

export function nextRevision(currentRevision: number): number {
  return currentRevision + 1;
}

function defaultChannelFactory(name: string): BroadcastChannelLike | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  return new BroadcastChannel(name);
}

const VALID_DATABASE_TABLES = new Set<string>([
  'favourites',
  'collections',
  'collectionRecipes',
  'personalNotes',
  'personalRatings',
  'cookingSessions',
  'cookingHistory',
  'sessionNotes',
  'mealPlanEntries',
  'customMeals',
  'preferences',
  'allergyPreferences',
  'notificationSettings',
  'recentlyDeleted',
  'backupMetadata',
  'databaseMetadata',
  'shoppingLists',
  'shoppingListItems',
  'personalRecipes',
]);

const VALID_CHANGE_OPERATIONS = new Set<string>([
  'create',
  'update',
  'soft_delete',
  'restore',
  'purge',
]);

export function isDatabaseChangeEvent(value: unknown): value is DatabaseChangeEvent {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    obj.type === 'record_changed' &&
    typeof obj.table === 'string' &&
    VALID_DATABASE_TABLES.has(obj.table) &&
    typeof obj.recordId === 'string' &&
    obj.recordId.length > 0 &&
    typeof obj.operation === 'string' &&
    VALID_CHANGE_OPERATIONS.has(obj.operation) &&
    (obj.revision === null ||
      (typeof obj.revision === 'number' && Number.isInteger(obj.revision) && obj.revision >= 1)) &&
    typeof obj.senderTabId === 'string' &&
    obj.senderTabId.length > 0 &&
    typeof obj.timestamp === 'string' &&
    !Number.isNaN(Date.parse(obj.timestamp))
  );
}

/**
 * Lightweight BroadcastChannel cross-tab change awareness (D05).
 * Exclusive Cooking Studio session locks (D12) are deliberately deferred to Stage 7.
 */
export class CrossTabChangeNotifier {
  readonly tabId: string;
  private readonly channelName: string;
  private readonly channelFactory: ChannelFactory | null;
  private channel: BroadcastChannelLike | null = null;
  private readonly listeners = new Set<ChangeListener>();
  private readonly localListeners = new Set<ChangeListener>();
  private readonly boundOnMessage: (event: MessageEvent<unknown>) => void;

  constructor(options?: { channelName?: string; tabId?: string; channelFactory?: ChannelFactory }) {
    this.channelName = options?.channelName ?? DATABASE_BROADCAST_CHANNEL_NAME;
    this.tabId = options?.tabId ?? generateRecordId('tab');
    this.channelFactory = options?.channelFactory ?? null;
    this.boundOnMessage = (event: MessageEvent<unknown>) => {
      if (!isDatabaseChangeEvent(event.data) || event.data.senderTabId === this.tabId) {
        return;
      }
      for (const listener of this.listeners) {
        listener(event.data);
      }
    };
  }

  private ensureChannel(): BroadcastChannelLike | null {
    if (this.channel) {
      return this.channel;
    }
    const created = this.channelFactory
      ? this.channelFactory(this.channelName)
      : defaultChannelFactory(this.channelName);
    if (created) {
      this.channel = created;
      this.channel.addEventListener('message', this.boundOnMessage);
    }
    return this.channel;
  }

  notify(params: {
    table: DatabaseTableName;
    recordId: string;
    operation: DatabaseChangeEvent['operation'];
    revision: number | null;
  }): DatabaseChangeEvent {
    const event: DatabaseChangeEvent = {
      type: 'record_changed',
      table: params.table,
      recordId: params.recordId,
      operation: params.operation,
      revision: params.revision,
      senderTabId: this.tabId,
      timestamp: nowIsoTimestamp(),
    };

    for (const listener of this.localListeners) {
      try {
        listener(event);
      } catch {
        // Same-tab listener failure must never fail a committed local transaction.
      }
    }

    const ch = this.ensureChannel();
    if (ch) {
      try {
        ch.postMessage(event);
      } catch {
        // Cross-tab notification failure must never fail a committed local transaction.
      }
    }
    return event;
  }

  subscribe(listener: ChangeListener): () => void {
    this.ensureChannel();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Subscribes to committed mutations emitted within the same browser tab. */
  subscribeLocal(listener: ChangeListener): () => void {
    this.localListeners.add(listener);
    return () => {
      this.localListeners.delete(listener);
    };
  }

  close(): void {
    if (this.channel) {
      this.channel.removeEventListener('message', this.boundOnMessage);
      this.channel.close();
      this.channel = null;
    }
    this.listeners.clear();
    this.localListeners.clear();
  }
}

export const dbChangeNotifier = new CrossTabChangeNotifier();
