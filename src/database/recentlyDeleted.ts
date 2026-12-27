import { z } from 'zod';
import { clearRecentSearches } from '@/utils/recentSearchesStorage';
import { clearSearchScrollSnapshots } from '@/utils/searchScrollStorage';
import { clearWelcomeInfoSeen } from '@/utils/welcomeStorage';
import { dbChangeNotifier, nextRevision, type CrossTabChangeNotifier } from './concurrency';
import {
  createDefaultNotificationSettings,
  createDefaultPreferences,
  generateRecordId,
  nowIsoTimestamp,
  type CookingBuddyDatabase,
} from './db';
import { normalizeDatabaseError, RecordNotFoundError } from './errors';
import {
  browserNotificationPermissionSchema,
  nonEmptyIdSchema,
  notificationSettingsRecordSchema,
  preferencesRecordSchema,
  recentlyDeletedRecordSchema,
  validateOrThrow,
} from './schemas';
import {
  BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
  DATABASE_SCHEMA_VERSION,
  MAX_ACTIVE_SHOPPING_LISTS,
  RECENTLY_DELETED_RETENTION_DAYS,
  type BrowserNotificationPermission,
  type ExpiryCleanupResult,
  type IsoTimestamp,
  type RecentlyDeletedRecord,
  type RestoreOperationResult,
  type SkippedDependentReport,
  type SoftDeletableTableName,
} from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const positiveBatchSizeSchema = z.number().int().min(1);

export function computeExpiryTimestamp(
  deletedAt: IsoTimestamp,
  retentionDays: number = RECENTLY_DELETED_RETENTION_DAYS,
): IsoTimestamp {
  const deletedMs = Date.parse(deletedAt);
  return new Date(deletedMs + retentionDays * MS_PER_DAY).toISOString();
}

export function buildRecentlyDeletedRecord(params: {
  groupId: string;
  parentDeletedRecordId: string | null;
  originalTable: SoftDeletableTableName;
  originalRecordId: string;
  recordSnapshot: Record<string, unknown>;
  deletedAt: IsoTimestamp;
  retentionDays?: number;
}): RecentlyDeletedRecord {
  const record: RecentlyDeletedRecord = {
    deletedRecordId: generateRecordId('del'),
    groupId: params.groupId,
    parentDeletedRecordId: params.parentDeletedRecordId,
    originalTable: params.originalTable,
    originalRecordId: params.originalRecordId,
    recordSnapshot: params.recordSnapshot,
    deletedAt: params.deletedAt,
    expiresAt: computeExpiryTimestamp(params.deletedAt, params.retentionDays),
  };
  return validateOrThrow(recentlyDeletedRecordSchema, record, 'recentlyDeleted');
}

function getRecoveryTransactionTables(database: CookingBuddyDatabase) {
  return [
    database.recentlyDeleted,
    database.favourites,
    database.collections,
    database.collectionRecipes,
    database.personalNotes,
    database.personalRatings,
    database.cookingSessions,
    database.cookingHistory,
    database.sessionNotes,
    database.mealPlanEntries,
    database.customMeals,
    database.allergyPreferences,
    database.shoppingLists,
    database.shoppingListItems,
    database.personalRecipes,
  ];
}

function assertExhaustiveTable(tableName: never): never {
  throw new Error(`Unsupported soft-deletable table: ${String(tableName)}`);
}

async function restoreTypedTableRow(
  database: CookingBuddyDatabase,
  tableName: SoftDeletableTableName,
  recordId: string,
  now: IsoTimestamp,
): Promise<number | null> {
  switch (tableName) {
    case 'favourites': {
      const row = await database.favourites.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.favourites.put({ ...row, deletedAt: null, updatedAt: now, revision: rev });
      return rev;
    }
    case 'collections': {
      const row = await database.collections.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.collections.put({ ...row, deletedAt: null, updatedAt: now, revision: rev });
      return rev;
    }
    case 'collectionRecipes': {
      const row = await database.collectionRecipes.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.collectionRecipes.put({ ...row, deletedAt: null, revision: rev });
      return rev;
    }
    case 'personalNotes': {
      const row = await database.personalNotes.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.personalNotes.put({ ...row, deletedAt: null, updatedAt: now, revision: rev });
      return rev;
    }
    case 'personalRatings': {
      const row = await database.personalRatings.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.personalRatings.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      return rev;
    }
    case 'cookingSessions': {
      const row = await database.cookingSessions.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.cookingSessions.put({
        ...row,
        deletedAt: null,
        lastUpdatedAt: now,
        revision: rev,
      });
      return rev;
    }
    case 'cookingHistory': {
      const row = await database.cookingHistory.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.cookingHistory.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      return rev;
    }
    case 'sessionNotes': {
      const row = await database.sessionNotes.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.sessionNotes.put({ ...row, deletedAt: null, updatedAt: now, revision: rev });
      return rev;
    }
    case 'mealPlanEntries': {
      const row = await database.mealPlanEntries.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.mealPlanEntries.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      return rev;
    }
    case 'customMeals': {
      const row = await database.customMeals.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.customMeals.put({ ...row, deletedAt: null, updatedAt: now, revision: rev });
      return rev;
    }
    case 'allergyPreferences': {
      const row = await database.allergyPreferences.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.allergyPreferences.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      return rev;
    }
    case 'shoppingLists': {
      const row = await database.shoppingLists.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.shoppingLists.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      return rev;
    }
    case 'shoppingListItems': {
      const row = await database.shoppingListItems.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.shoppingListItems.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      const parentList = await database.shoppingLists.get(row.listId);
      if (parentList && parentList.deletedAt === null) {
        await database.shoppingLists.put({
          ...parentList,
          updatedAt: now,
          revision: nextRevision(parentList.revision),
        });
      }
      return rev;
    }
    case 'personalRecipes': {
      const row = await database.personalRecipes.get(recordId);
      if (!row) return null;
      const rev = nextRevision(row.revision);
      await database.personalRecipes.put({
        ...row,
        deletedAt: null,
        updatedAt: now,
        revision: rev,
      });
      return rev;
    }
    default:
      return assertExhaustiveTable(tableName);
  }
}

async function purgeTypedTableRowIfSoftDeleted(
  database: CookingBuddyDatabase,
  tableName: SoftDeletableTableName,
  recordId: string,
): Promise<boolean> {
  switch (tableName) {
    case 'favourites': {
      const row = await database.favourites.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.favourites.delete(recordId);
      return true;
    }
    case 'collections': {
      const row = await database.collections.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.collections.delete(recordId);
      return true;
    }
    case 'collectionRecipes': {
      const row = await database.collectionRecipes.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.collectionRecipes.delete(recordId);
      return true;
    }
    case 'personalNotes': {
      const row = await database.personalNotes.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.personalNotes.delete(recordId);
      return true;
    }
    case 'personalRatings': {
      const row = await database.personalRatings.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.personalRatings.delete(recordId);
      return true;
    }
    case 'cookingSessions': {
      const row = await database.cookingSessions.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.cookingSessions.delete(recordId);
      return true;
    }
    case 'cookingHistory': {
      const row = await database.cookingHistory.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.cookingHistory.delete(recordId);
      return true;
    }
    case 'sessionNotes': {
      const row = await database.sessionNotes.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.sessionNotes.delete(recordId);
      return true;
    }
    case 'mealPlanEntries': {
      const row = await database.mealPlanEntries.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.mealPlanEntries.delete(recordId);
      return true;
    }
    case 'customMeals': {
      const row = await database.customMeals.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.customMeals.delete(recordId);
      return true;
    }
    case 'allergyPreferences': {
      const row = await database.allergyPreferences.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.allergyPreferences.delete(recordId);
      return true;
    }
    case 'shoppingLists': {
      const row = await database.shoppingLists.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.shoppingLists.delete(recordId);
      return true;
    }
    case 'shoppingListItems': {
      const row = await database.shoppingListItems.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.shoppingListItems.delete(recordId);
      return true;
    }
    case 'personalRecipes': {
      const row = await database.personalRecipes.get(recordId);
      if (!row || row.deletedAt === null) return false;
      await database.personalRecipes.delete(recordId);
      return true;
    }
    default:
      return assertExhaustiveTable(tableName);
  }
}

async function checkRestoreConflict(
  database: CookingBuddyDatabase,
  entry: RecentlyDeletedRecord,
): Promise<string | null> {
  switch (entry.originalTable) {
    case 'favourites': {
      const row = await database.favourites.get(entry.originalRecordId);
      if (!row) return 'Original favourite record no longer exists.';
      return null;
    }
    case 'collections': {
      const row = await database.collections.get(entry.originalRecordId);
      if (!row) return 'Original collection record no longer exists.';
      return null;
    }
    case 'collectionRecipes': {
      const row = await database.collectionRecipes.get(entry.originalRecordId);
      if (!row) {
        return 'Original collection-recipe record no longer exists.';
      }
      const parentCol = await database.collections.get(row.collectionId);
      if (!parentCol || parentCol.deletedAt !== null) {
        return `Parent collection (${row.collectionId}) is deleted or missing.`;
      }
      const siblings = await database.collectionRecipes
        .where('[collectionId+recipeId]')
        .equals([row.collectionId, row.recipeId])
        .toArray();
      const activeConflict = siblings.find((s) => s.id !== row.id && s.deletedAt === null);
      if (activeConflict) {
        return `An active collection-recipe association already exists for collection ${row.collectionId} and recipe ${row.recipeId}.`;
      }
      return null;
    }
    case 'personalNotes': {
      const row = await database.personalNotes.get(entry.originalRecordId);
      if (!row) return 'Original personal note no longer exists.';
      return null;
    }
    case 'personalRatings': {
      const row = await database.personalRatings.get(entry.originalRecordId);
      if (!row) {
        return 'Original personal rating no longer exists.';
      }
      const siblings = await database.personalRatings
        .where('recipeId')
        .equals(row.recipeId)
        .toArray();
      if (siblings.some((s) => s.ratingId !== row.ratingId && s.deletedAt === null)) {
        return `An active personal rating already exists for recipe ${row.recipeId}.`;
      }
      return null;
    }
    case 'cookingSessions': {
      const row = await database.cookingSessions.get(entry.originalRecordId);
      if (!row) {
        return 'Original cooking session no longer exists.';
      }
      if (row.status === 'Active') {
        const siblings = await database.cookingSessions
          .where('recipeId')
          .equals(row.recipeId)
          .toArray();
        if (
          siblings.some(
            (s) => s.sessionId !== row.sessionId && s.status === 'Active' && s.deletedAt === null,
          )
        ) {
          return `Another active cooking session already exists for recipe ${row.recipeId}.`;
        }
      }
      return null;
    }
    case 'cookingHistory': {
      const row = await database.cookingHistory.get(entry.originalRecordId);
      if (!row) {
        return 'Original cooking history record no longer exists.';
      }
      const siblings = await database.cookingHistory
        .where('sessionId')
        .equals(row.sessionId)
        .toArray();
      if (siblings.some((s) => s.historyId !== row.historyId && s.deletedAt === null)) {
        return `An active cooking history entry already exists for session ${row.sessionId}.`;
      }
      return null;
    }
    case 'sessionNotes': {
      const row = await database.sessionNotes.get(entry.originalRecordId);
      if (!row) {
        return 'Original session note no longer exists.';
      }
      const parentSession = await database.cookingSessions.get(row.sessionId);
      if (!parentSession || parentSession.deletedAt !== null) {
        return `Parent cooking session (${row.sessionId}) is deleted or missing.`;
      }
      if (row.historyId !== null) {
        const parentHistory = await database.cookingHistory.get(row.historyId);
        if (!parentHistory || parentHistory.deletedAt !== null) {
          return `Parent cooking history (${row.historyId}) is deleted or missing.`;
        }
      }
      return null;
    }
    case 'mealPlanEntries': {
      const row = await database.mealPlanEntries.get(entry.originalRecordId);
      if (!row) {
        return 'Original meal plan entry no longer exists.';
      }
      if (row.customMealId !== null) {
        const customMeal = await database.customMeals.get(row.customMealId);
        if (!customMeal || customMeal.deletedAt !== null) {
          return `Parent custom meal (${row.customMealId}) is deleted or missing.`;
        }
      }
      const slotEntries = await database.mealPlanEntries
        .where('[day+mealSlot]')
        .equals([row.day, row.mealSlot])
        .toArray();
      const activeDuplicate = slotEntries.find((s) => {
        if (s.entryId === row.entryId || s.deletedAt !== null) {
          return false;
        }
        if (row.recipeId !== null && s.recipeId === row.recipeId) {
          return true;
        }
        if (row.customMealId !== null && s.customMealId === row.customMealId) {
          return true;
        }
        return false;
      });
      if (activeDuplicate) {
        return `Duplicate meal plan entry already exists in ${row.day} ${row.mealSlot}.`;
      }
      return null;
    }
    case 'customMeals': {
      const row = await database.customMeals.get(entry.originalRecordId);
      if (!row) return 'Original custom meal record no longer exists.';
      return null;
    }
    case 'allergyPreferences': {
      const row = await database.allergyPreferences.get(entry.originalRecordId);
      if (!row) {
        return 'Original allergy preference no longer exists.';
      }
      const siblings = await database.allergyPreferences
        .where('allergenId')
        .equals(row.allergenId)
        .toArray();
      if (siblings.some((s) => s.allergyId !== row.allergyId && s.deletedAt === null)) {
        return `An active allergy preference already exists for allergen ${row.allergenId}.`;
      }
      return null;
    }
    case 'shoppingLists': {
      const row = await database.shoppingLists.get(entry.originalRecordId);
      if (!row) {
        return 'Original shopping list record no longer exists.';
      }
      const allLists = await database.shoppingLists.toArray();
      const activeCount = allLists.filter(
        (list) => list.listId !== row.listId && list.deletedAt === null,
      ).length;
      if (activeCount >= MAX_ACTIVE_SHOPPING_LISTS) {
        return `Maximum of ${MAX_ACTIVE_SHOPPING_LISTS} active shopping lists reached. Delete an existing list before restoring this one.`;
      }
      return null;
    }
    case 'shoppingListItems': {
      const row = await database.shoppingListItems.get(entry.originalRecordId);
      if (!row) {
        return 'Original shopping list item no longer exists.';
      }
      const parentList = await database.shoppingLists.get(row.listId);
      if (!parentList || parentList.deletedAt !== null) {
        return `Parent shopping list (${row.listId}) is deleted or missing.`;
      }
      return null;
    }
    case 'personalRecipes': {
      const row = await database.personalRecipes.get(entry.originalRecordId);
      if (!row) {
        return 'Original personal recipe record no longer exists.';
      }
      return null;
    }
    default:
      return assertExhaustiveTable(entry.originalTable);
  }
}

async function attemptRestoreEntry(
  database: CookingBuddyDatabase,
  entry: RecentlyDeletedRecord,
  now: IsoTimestamp,
  restored: Array<{ table: SoftDeletableTableName; recordId: string; revision: number }>,
  skippedDependents: SkippedDependentReport[],
): Promise<boolean> {
  if (entry.parentDeletedRecordId !== null) {
    const deletedParent = await database.recentlyDeleted.get(entry.parentDeletedRecordId);
    if (deletedParent) {
      skippedDependents.push({
        deletedRecordId: entry.deletedRecordId,
        table: entry.originalTable,
        recordId: entry.originalRecordId,
        reason: `Parent record (${deletedParent.originalTable}:${deletedParent.originalRecordId}) is still deleted and must be restored first.`,
      });
      return false;
    }
  }

  const conflict = await checkRestoreConflict(database, entry);
  if (conflict !== null) {
    skippedDependents.push({
      deletedRecordId: entry.deletedRecordId,
      table: entry.originalTable,
      recordId: entry.originalRecordId,
      reason: conflict,
    });
    return false;
  }

  const updatedRev = await restoreTypedTableRow(
    database,
    entry.originalTable,
    entry.originalRecordId,
    now,
  );
  if (updatedRev === null) {
    skippedDependents.push({
      deletedRecordId: entry.deletedRecordId,
      table: entry.originalTable,
      recordId: entry.originalRecordId,
      reason: 'Target record no longer exists in its source table.',
    });
    return false;
  }

  await database.recentlyDeleted.delete(entry.deletedRecordId);
  restored.push({
    table: entry.originalTable,
    recordId: entry.originalRecordId,
    revision: updatedRev,
  });
  return true;
}

/**
 * Dependency-aware atomic restoration of one deleted record and its dependents (Blueprint §13.1–§13.2, D15).
 */
export async function restoreRecentlyDeletedRecord(
  database: CookingBuddyDatabase,
  deletedRecordId: string,
  options?: { now?: IsoTimestamp; notifier?: CrossTabChangeNotifier },
): Promise<RestoreOperationResult> {
  const validId = validateOrThrow(
    nonEmptyIdSchema,
    deletedRecordId,
    'recentlyDeleted.deletedRecordId',
  );
  const now = options?.now ?? nowIsoTimestamp();
  const notifier = options?.notifier ?? dbChangeNotifier;
  const restored: Array<{ table: SoftDeletableTableName; recordId: string; revision: number }> = [];
  const skippedDependents: SkippedDependentReport[] = [];

  try {
    await database.transaction('rw', getRecoveryTransactionTables(database), async () => {
      const target = await database.recentlyDeleted.get(validId);
      if (!target) {
        throw new RecordNotFoundError('recentlyDeleted', validId);
      }

      const primaryRestored = await attemptRestoreEntry(
        database,
        target,
        now,
        restored,
        skippedDependents,
      );
      if (!primaryRestored) {
        return;
      }

      const dependents = await database.recentlyDeleted
        .where('parentDeletedRecordId')
        .equals(target.deletedRecordId)
        .toArray();

      for (const dep of dependents) {
        await attemptRestoreEntry(database, dep, now, restored, skippedDependents);
      }
    });

    for (const item of restored) {
      notifier.notify({
        table: item.table,
        recordId: item.recordId,
        operation: 'restore',
        revision: item.revision,
      });
    }

    return {
      restored: restored.map(({ table, recordId }) => ({ table, recordId })),
      skippedDependents,
    };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}

/**
 * Atomic group-level restoration (D15), supporting multi-entry deletion groups such as clearPlanner().
 * Restores root/parent records first, then dependent records; conflicting records are skipped with
 * explicit reasons without discarding any valid restored records.
 */
export async function restoreRecentlyDeletedGroup(
  database: CookingBuddyDatabase,
  groupId: string,
  options?: { now?: IsoTimestamp; notifier?: CrossTabChangeNotifier },
): Promise<RestoreOperationResult> {
  const validGroupId = validateOrThrow(nonEmptyIdSchema, groupId, 'recentlyDeleted.groupId');
  const now = options?.now ?? nowIsoTimestamp();
  const notifier = options?.notifier ?? dbChangeNotifier;
  const restored: Array<{ table: SoftDeletableTableName; recordId: string; revision: number }> = [];
  const skippedDependents: SkippedDependentReport[] = [];

  try {
    await database.transaction('rw', getRecoveryTransactionTables(database), async () => {
      const entries = await database.recentlyDeleted
        .where('groupId')
        .equals(validGroupId)
        .toArray();

      if (entries.length === 0) {
        throw new RecordNotFoundError('recentlyDeleted', validGroupId);
      }

      // Restore root/parent entries first, then child/dependent entries to preserve parent-child integrity
      const roots = entries.filter((e) => e.parentDeletedRecordId === null);
      const children = entries.filter((e) => e.parentDeletedRecordId !== null);

      for (const entry of roots) {
        await attemptRestoreEntry(database, entry, now, restored, skippedDependents);
      }
      for (const entry of children) {
        await attemptRestoreEntry(database, entry, now, restored, skippedDependents);
      }
    });

    for (const item of restored) {
      notifier.notify({
        table: item.table,
        recordId: item.recordId,
        operation: 'restore',
        revision: item.revision,
      });
    }

    return {
      restored: restored.map(({ table, recordId }) => ({ table, recordId })),
      skippedDependents,
    };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}

/**
 * Bounded batch cleanup of expired Recently Deleted records using expiresAt index (Blueprint §13.1, §13.2, D15).
 * Parent expiry cascades to all eligible dependents in the same atomic transaction even if individual expiry differs.
 * Never deletes active (already restored) records.
 */
export async function purgeExpiredRecentlyDeleted(
  database: CookingBuddyDatabase,
  options?: { now?: IsoTimestamp; batchSize?: number; notifier?: CrossTabChangeNotifier },
): Promise<ExpiryCleanupResult> {
  const now = options?.now ?? nowIsoTimestamp();
  const batchSize =
    options?.batchSize !== undefined
      ? validateOrThrow(positiveBatchSizeSchema, options.batchSize, 'purgeExpired.batchSize')
      : undefined;
  const notifier = options?.notifier ?? dbChangeNotifier;
  const purgedDeletedRecordIds: string[] = [];
  const purgedEntities: Array<{ table: SoftDeletableTableName; recordId: string }> = [];

  try {
    await database.transaction('rw', getRecoveryTransactionTables(database), async () => {
      const baseQuery = database.recentlyDeleted.where('expiresAt').belowOrEqual(now);
      const expiredRecords =
        batchSize !== undefined
          ? await baseQuery.limit(batchSize).toArray()
          : await baseQuery.toArray();

      if (expiredRecords.length === 0) {
        return;
      }

      const toPurgeById = new Map<string, RecentlyDeletedRecord>();
      for (const rec of expiredRecords) {
        toPurgeById.set(rec.deletedRecordId, rec);
      }

      // D15: Parent expiry cascades to eligible dependents even if individual expiry differs
      for (const rec of expiredRecords) {
        const dependents = await database.recentlyDeleted
          .where('parentDeletedRecordId')
          .equals(rec.deletedRecordId)
          .toArray();
        for (const dep of dependents) {
          toPurgeById.set(dep.deletedRecordId, dep);
        }
      }

      for (const rec of toPurgeById.values()) {
        const deletedLiveRow = await purgeTypedTableRowIfSoftDeleted(
          database,
          rec.originalTable,
          rec.originalRecordId,
        );
        if (deletedLiveRow) {
          purgedEntities.push({
            table: rec.originalTable,
            recordId: rec.originalRecordId,
          });
        }
        await database.recentlyDeleted.delete(rec.deletedRecordId);
        purgedDeletedRecordIds.push(rec.deletedRecordId);
      }
    });

    for (const item of purgedEntities) {
      notifier.notify({
        table: item.table,
        recordId: item.recordId,
        operation: 'purge',
        revision: null,
      });
    }

    return { purgedDeletedRecordIds, purgedEntities };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}

/**
 * Permanently deletes a single Recently Deleted record and any dependent child records
 * in one atomic transaction (D15). Never deletes active (restored) live rows.
 */
export async function permanentlyDeleteRecentlyDeletedRecord(
  database: CookingBuddyDatabase,
  deletedRecordId: string,
  options?: { notifier?: CrossTabChangeNotifier },
): Promise<ExpiryCleanupResult> {
  const validId = validateOrThrow(
    nonEmptyIdSchema,
    deletedRecordId,
    'recentlyDeleted.deletedRecordId',
  );
  const notifier = options?.notifier ?? dbChangeNotifier;
  const purgedDeletedRecordIds: string[] = [];
  const purgedEntities: Array<{ table: SoftDeletableTableName; recordId: string }> = [];

  try {
    await database.transaction('rw', getRecoveryTransactionTables(database), async () => {
      const target = await database.recentlyDeleted.get(validId);
      if (!target) {
        throw new RecordNotFoundError('recentlyDeleted', validId);
      }

      const toPurgeById = new Map<string, RecentlyDeletedRecord>([
        [target.deletedRecordId, target],
      ]);
      const queue: RecentlyDeletedRecord[] = [target];
      while (queue.length > 0) {
        const current = queue.shift()!;
        const dependents = await database.recentlyDeleted
          .where('parentDeletedRecordId')
          .equals(current.deletedRecordId)
          .toArray();
        for (const dep of dependents) {
          if (!toPurgeById.has(dep.deletedRecordId)) {
            toPurgeById.set(dep.deletedRecordId, dep);
            queue.push(dep);
          }
        }
      }

      for (const rec of toPurgeById.values()) {
        const deletedLiveRow = await purgeTypedTableRowIfSoftDeleted(
          database,
          rec.originalTable,
          rec.originalRecordId,
        );
        if (deletedLiveRow) {
          purgedEntities.push({
            table: rec.originalTable,
            recordId: rec.originalRecordId,
          });
        }
        await database.recentlyDeleted.delete(rec.deletedRecordId);
        purgedDeletedRecordIds.push(rec.deletedRecordId);
      }
    });

    for (const item of purgedEntities) {
      notifier.notify({
        table: item.table,
        recordId: item.recordId,
        operation: 'purge',
        revision: null,
      });
    }
    if (purgedDeletedRecordIds.length > 0) {
      notifier.notify({
        table: 'recentlyDeleted',
        recordId: validId,
        operation: 'purge',
        revision: null,
      });
    }

    return { purgedDeletedRecordIds, purgedEntities };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}

/**
 * Permanently deletes an entire Recently Deleted group (e.g., Clear Planner or parent + dependents)
 * in one atomic transaction (D15). Never deletes active (restored) live rows.
 */
export async function permanentlyDeleteRecentlyDeletedGroup(
  database: CookingBuddyDatabase,
  groupId: string,
  options?: { notifier?: CrossTabChangeNotifier },
): Promise<ExpiryCleanupResult> {
  const validGroupId = validateOrThrow(nonEmptyIdSchema, groupId, 'recentlyDeleted.groupId');
  const notifier = options?.notifier ?? dbChangeNotifier;
  const purgedDeletedRecordIds: string[] = [];
  const purgedEntities: Array<{ table: SoftDeletableTableName; recordId: string }> = [];

  try {
    await database.transaction('rw', getRecoveryTransactionTables(database), async () => {
      const entries = await database.recentlyDeleted
        .where('groupId')
        .equals(validGroupId)
        .toArray();
      if (entries.length === 0) {
        throw new RecordNotFoundError('recentlyDeleted', validGroupId);
      }

      const toPurgeById = new Map<string, RecentlyDeletedRecord>();
      const queue: RecentlyDeletedRecord[] = [];
      for (const entry of entries) {
        toPurgeById.set(entry.deletedRecordId, entry);
        queue.push(entry);
      }
      while (queue.length > 0) {
        const current = queue.shift()!;
        const dependents = await database.recentlyDeleted
          .where('parentDeletedRecordId')
          .equals(current.deletedRecordId)
          .toArray();
        for (const dep of dependents) {
          if (!toPurgeById.has(dep.deletedRecordId)) {
            toPurgeById.set(dep.deletedRecordId, dep);
            queue.push(dep);
          }
        }
      }

      for (const rec of toPurgeById.values()) {
        const deletedLiveRow = await purgeTypedTableRowIfSoftDeleted(
          database,
          rec.originalTable,
          rec.originalRecordId,
        );
        if (deletedLiveRow) {
          purgedEntities.push({
            table: rec.originalTable,
            recordId: rec.originalRecordId,
          });
        }
        await database.recentlyDeleted.delete(rec.deletedRecordId);
        purgedDeletedRecordIds.push(rec.deletedRecordId);
      }
    });

    for (const item of purgedEntities) {
      notifier.notify({
        table: item.table,
        recordId: item.recordId,
        operation: 'purge',
        revision: null,
      });
    }
    if (purgedDeletedRecordIds.length > 0) {
      notifier.notify({
        table: 'recentlyDeleted',
        recordId: validGroupId,
        operation: 'purge',
        revision: null,
      });
    }

    return { purgedDeletedRecordIds, purgedEntities };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}

function detectBrowserPermission(): BrowserNotificationPermission {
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
 * Full transactional personal-data reset (Blueprint §4.2, §13.2, S9-D1):
 * Clears all 16 IndexedDB stores and atomically re-initializes fresh default singletons
 * (`defaultServings: 1`, `spiceLevel: 'medium'`, `measurementSystem: 'metric'`, `classic_bell`,
 * 60s snooze) and schema metadata. Immutable bundled recipe catalogue is untouched.
 * Has no ordinary Undo; UI must require two-step confirmation before calling.
 */
export async function resetAllPersonalData(
  database: CookingBuddyDatabase,
  options?: {
    now?: IsoTimestamp;
    browserNotificationPermission?: BrowserNotificationPermission;
    notifier?: CrossTabChangeNotifier;
  },
): Promise<{ resetAt: IsoTimestamp }> {
  const now = options?.now ?? nowIsoTimestamp();
  const notifier = options?.notifier ?? dbChangeNotifier;
  const permission = validateOrThrow(
    browserNotificationPermissionSchema,
    options?.browserNotificationPermission ?? detectBrowserPermission(),
    'browserNotificationPermission',
  );

  try {
    const allTables = [
      database.favourites,
      database.collections,
      database.collectionRecipes,
      database.personalNotes,
      database.personalRatings,
      database.cookingSessions,
      database.cookingHistory,
      database.sessionNotes,
      database.mealPlanEntries,
      database.customMeals,
      database.preferences,
      database.allergyPreferences,
      database.notificationSettings,
      database.recentlyDeleted,
      database.backupMetadata,
      database.databaseMetadata,
      database.shoppingLists,
      database.shoppingListItems,
      database.personalRecipes,
    ];

    await database.transaction('rw', allTables, async () => {
      for (const table of allTables) {
        await table.clear();
      }

      const defaultPrefs = validateOrThrow(
        preferencesRecordSchema,
        createDefaultPreferences(now),
        'reset.preferences',
      );
      const defaultNotif = validateOrThrow(
        notificationSettingsRecordSchema,
        createDefaultNotificationSettings(now),
        'reset.notificationSettings',
      );

      await database.preferences.add(defaultPrefs);
      await database.notificationSettings.add(defaultNotif);
      await database.databaseMetadata.bulkPut([
        { key: 'schema_version', value: DATABASE_SCHEMA_VERSION, updatedAt: now },
        { key: 'setup_status', value: 'initialized', updatedAt: now },
        { key: 'last_migration_at', value: now, updatedAt: now },
        { key: 'last_backup_at', value: null, updatedAt: now },
        { key: BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY, value: permission, updatedAt: now },
      ]);
    });

    clearWelcomeInfoSeen();
    clearRecentSearches();
    clearSearchScrollSnapshots();

    const notifiedTables = [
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
    ] as const;

    for (const table of notifiedTables) {
      notifier.notify({
        table,
        recordId: 'reset_all',
        operation: 'purge',
        revision: null,
      });
    }

    return { resetAt: now };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}
