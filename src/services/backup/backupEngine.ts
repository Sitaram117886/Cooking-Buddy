import Dexie, { type Table } from 'dexie';
import { APP_VERSION } from '@/constants/app';
import {
  createMetadataRepository,
  createSettingsRepository,
  DATABASE_SCHEMA_VERSION,
  db,
  dbChangeNotifier,
  initializeDatabase,
  MAX_ACTIVE_SHOPPING_LISTS,
  normalizeDatabaseError,
  NOTIFICATION_SETTINGS_SINGLETON_ID,
  nowIsoTimestamp,
  PREFERENCES_SINGLETON_ID,
  SCHEMA_V3_STORES,
  type AllergyPreferenceRecord,
  type BackupMetadataRecord,
  type CollectionRecipeRecord,
  type CollectionRecord,
  type CookingBuddyDatabase,
  type CookingHistoryRecord,
  type CookingSessionRecord,
  type CrossTabChangeNotifier,
  type CustomMealRecord,
  type FavouriteRecord,
  type IsoTimestamp,
  type MealPlanEntryRecord,
  type NotificationSettingsRecord,
  type PersonalNoteRecord,
  type PersonalRatingRecord,
  type PersonalRecipeRecord,
  type PreferencesRecord,
  type SessionNoteRecord,
  type ShoppingListItemRecord,
  type ShoppingListRecord,
} from '@/database';
import {
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLE_NAMES,
  toLiveCollectionRecord,
  type BackupCollectionRecord,
  type BackupFilePayload,
  type BackupTableName,
} from './backupSchema';

export const STAGING_DATABASE_NAME = 'CookingBuddyImportStagingDB';
export const STAGING_BATCH_SIZE = 200;

export type BackupRestoreMode = 'merge' | 'replace';

export interface BackupExportResult {
  readonly fileName: string;
  readonly jsonText: string;
  readonly byteSize: number;
  readonly payload: BackupFilePayload;
  readonly metadata: BackupMetadataRecord;
}

export interface BackupTablePreview {
  readonly table: BackupTableName;
  readonly backupCount: number;
  readonly existingCount: number;
  readonly mergeToImportCount: number;
  readonly mergeSkippedCount: number;
}

export interface BackupImportPreview {
  readonly exportedAt: IsoTimestamp;
  readonly appVersion: string;
  readonly schemaVersion: number;
  readonly catalogueVersion: string | null;
  readonly excludedCustomCoverCount: number;
  readonly totalBackupRecords: number;
  readonly totalExistingRecords: number;
  readonly mergeTotalToImport: number;
  readonly mergeTotalSkippedConflicts: number;
  readonly tables: readonly BackupTablePreview[];
}

export interface BackupConflictItem {
  readonly table: BackupTableName;
  readonly recordId: string;
  readonly reason: string;
}

export interface BackupImportResult {
  readonly mode: BackupRestoreMode;
  readonly importedCount: number;
  readonly skippedConflictCount: number;
  readonly excludedCustomCoverCount: number;
  readonly perTableImported: Readonly<Record<BackupTableName, number>>;
  readonly perTableSkipped: Readonly<Record<BackupTableName, number>>;
  readonly conflicts: readonly BackupConflictItem[];
}

class BackupStagingDatabase extends Dexie {
  favourites!: Table<FavouriteRecord, string>;
  collections!: Table<CollectionRecord, string>;
  collectionRecipes!: Table<CollectionRecipeRecord, string>;
  personalNotes!: Table<PersonalNoteRecord, string>;
  personalRatings!: Table<PersonalRatingRecord, string>;
  cookingSessions!: Table<CookingSessionRecord, string>;
  cookingHistory!: Table<CookingHistoryRecord, string>;
  sessionNotes!: Table<SessionNoteRecord, string>;
  mealPlanEntries!: Table<MealPlanEntryRecord, string>;
  customMeals!: Table<CustomMealRecord, string>;
  preferences!: Table<PreferencesRecord, string>;
  allergyPreferences!: Table<AllergyPreferenceRecord, string>;
  notificationSettings!: Table<NotificationSettingsRecord, string>;
  shoppingLists!: Table<ShoppingListRecord, string>;
  shoppingListItems!: Table<ShoppingListItemRecord, string>;
  personalRecipes!: Table<PersonalRecipeRecord, string>;

  constructor(name: string = STAGING_DATABASE_NAME) {
    super(name);
    this.version(1).stores({
      favourites: SCHEMA_V3_STORES.favourites,
      collections: SCHEMA_V3_STORES.collections,
      collectionRecipes: SCHEMA_V3_STORES.collectionRecipes,
      personalNotes: SCHEMA_V3_STORES.personalNotes,
      personalRatings: SCHEMA_V3_STORES.personalRatings,
      cookingSessions: SCHEMA_V3_STORES.cookingSessions,
      cookingHistory: SCHEMA_V3_STORES.cookingHistory,
      sessionNotes: SCHEMA_V3_STORES.sessionNotes,
      mealPlanEntries: SCHEMA_V3_STORES.mealPlanEntries,
      customMeals: SCHEMA_V3_STORES.customMeals,
      preferences: SCHEMA_V3_STORES.preferences,
      allergyPreferences: SCHEMA_V3_STORES.allergyPreferences,
      notificationSettings: SCHEMA_V3_STORES.notificationSettings,
      shoppingLists: SCHEMA_V3_STORES.shoppingLists,
      shoppingListItems: SCHEMA_V3_STORES.shoppingListItems,
      personalRecipes: SCHEMA_V3_STORES.personalRecipes,
    });
  }
}

function buildBackupFileName(now: IsoTimestamp): string {
  const safeStamp = now.slice(0, 19).replace(/[:T]/g, '-');
  return `cooking-buddy-backup-${safeStamp}.json`;
}

function createZeroTableCounts(): Record<BackupTableName, number> {
  return {
    favourites: 0,
    collections: 0,
    collectionRecipes: 0,
    personalNotes: 0,
    personalRatings: 0,
    cookingSessions: 0,
    cookingHistory: 0,
    sessionNotes: 0,
    mealPlanEntries: 0,
    customMeals: 0,
    preferences: 0,
    allergyPreferences: 0,
    notificationSettings: 0,
    shoppingLists: 0,
    shoppingListItems: 0,
    personalRecipes: 0,
  };
}

function chunkArray<T>(items: readonly T[], batchSize: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  return batches;
}

/**
 * Exports active personal data to a manual JSON backup (Blueprint §11.1, §14.1–14.2, S9-D4):
 * - Excludes binary collection cover Blobs (sets `coverType: 'auto'`, `customCover: null`,
 *   `customCoverExcluded: true` where applicable; never Base64).
 * - Records export metadata in `backupMetadata` + `lastBackupAt` without storing file bytes.
 */
export async function exportPersonalDataBackup(
  database: CookingBuddyDatabase = db,
  options?: {
    catalogueVersion?: string | null;
    now?: IsoTimestamp;
    notifier?: CrossTabChangeNotifier;
  },
): Promise<BackupExportResult> {
  const now = options?.now ?? nowIsoTimestamp();
  const notifier = options?.notifier ?? dbChangeNotifier;
  const settingsRepo = createSettingsRepository(database, notifier);
  const metadataRepo = createMetadataRepository(database, notifier);

  await initializeDatabase(database, { now });

  const [
    favouritesAll,
    collectionsAll,
    collectionRecipesAll,
    personalNotesAll,
    personalRatingsAll,
    cookingSessionsAll,
    cookingHistoryAll,
    sessionNotesAll,
    mealPlanEntriesAll,
    customMealsAll,
    preferences,
    allergyPreferencesAll,
    notificationSettings,
    shoppingListsAll,
    shoppingListItemsAll,
    personalRecipesAll,
  ] = await Promise.all([
    database.favourites.toArray(),
    database.collections.toArray(),
    database.collectionRecipes.toArray(),
    database.personalNotes.toArray(),
    database.personalRatings.toArray(),
    database.cookingSessions.toArray(),
    database.cookingHistory.toArray(),
    database.sessionNotes.toArray(),
    database.mealPlanEntries.toArray(),
    database.customMeals.toArray(),
    settingsRepo.getPreferences({ now }),
    database.allergyPreferences.toArray(),
    settingsRepo.getNotificationSettings({ now }),
    database.shoppingLists.toArray(),
    database.shoppingListItems.toArray(),
    database.personalRecipes.toArray(),
  ]);

  const activeFavourites = favouritesAll.filter((r) => r.deletedAt === null);
  const activeCollectionsRaw = collectionsAll.filter((r) => r.deletedAt === null);
  const activeCollectionIds = new Set(activeCollectionsRaw.map((c) => c.collectionId));

  let excludedCustomCoverCount = 0;
  const exportedCollections: BackupCollectionRecord[] = activeCollectionsRaw.map((col) => {
    const hadCustomCover = col.coverType === 'custom' && col.customCover !== null;
    if (hadCustomCover) {
      excludedCustomCoverCount += 1;
    }
    return {
      collectionId: col.collectionId,
      name: col.name,
      description: col.description,
      coverType: 'auto',
      customCover: null,
      customCoverExcluded: hadCustomCover,
      createdAt: col.createdAt,
      updatedAt: col.updatedAt,
      deletedAt: null,
      revision: col.revision,
    };
  });

  const activeCollectionRecipes = collectionRecipesAll.filter(
    (r) => r.deletedAt === null && activeCollectionIds.has(r.collectionId),
  );
  const activePersonalNotes = personalNotesAll.filter((r) => r.deletedAt === null);
  const activePersonalRatings = personalRatingsAll.filter((r) => r.deletedAt === null);
  const activeCookingSessions = cookingSessionsAll.filter((r) => r.deletedAt === null);
  const activeSessionIds = new Set(activeCookingSessions.map((s) => s.sessionId));
  const activeCookingHistory = cookingHistoryAll.filter((r) => r.deletedAt === null);
  const activeHistoryIds = new Set(activeCookingHistory.map((h) => h.historyId));
  const activeSessionNotes = sessionNotesAll.filter(
    (r) =>
      r.deletedAt === null &&
      activeSessionIds.has(r.sessionId) &&
      (r.historyId === null || activeHistoryIds.has(r.historyId)),
  );
  const activeCustomMeals = customMealsAll.filter((r) => r.deletedAt === null);
  const activeCustomMealIds = new Set(activeCustomMeals.map((m) => m.customMealId));
  const activeMealPlanEntries = mealPlanEntriesAll.filter(
    (r) =>
      r.deletedAt === null && (r.customMealId === null || activeCustomMealIds.has(r.customMealId)),
  );
  const activeAllergyPreferences = allergyPreferencesAll.filter((r) => r.deletedAt === null);
  const activeShoppingLists = shoppingListsAll.filter((r) => r.deletedAt === null);
  const activeShoppingListIds = new Set(activeShoppingLists.map((l) => l.listId));
  const activeShoppingListItems = shoppingListItemsAll.filter(
    (r) => r.deletedAt === null && activeShoppingListIds.has(r.listId),
  );
  const activePersonalRecipes = personalRecipesAll.filter((r) => r.deletedAt === null);

  const recordCounts: BackupFilePayload['recordCounts'] = {
    favourites: activeFavourites.length,
    collections: exportedCollections.length,
    collectionRecipes: activeCollectionRecipes.length,
    personalNotes: activePersonalNotes.length,
    personalRatings: activePersonalRatings.length,
    cookingSessions: activeCookingSessions.length,
    cookingHistory: activeCookingHistory.length,
    sessionNotes: activeSessionNotes.length,
    mealPlanEntries: activeMealPlanEntries.length,
    customMeals: activeCustomMeals.length,
    preferences: 1,
    allergyPreferences: activeAllergyPreferences.length,
    notificationSettings: 1,
    shoppingLists: activeShoppingLists.length,
    shoppingListItems: activeShoppingListItems.length,
    personalRecipes: activePersonalRecipes.length,
  };

  const payload: BackupFilePayload = {
    backupFormatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: DATABASE_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    catalogueVersion: options?.catalogueVersion ?? '1.0.0',
    exportedAt: now,
    encrypted: false,
    excludedCustomCoverCount,
    recordCounts,
    data: {
      favourites: activeFavourites,
      collections: exportedCollections,
      collectionRecipes: activeCollectionRecipes,
      personalNotes: activePersonalNotes,
      personalRatings: activePersonalRatings,
      cookingSessions: activeCookingSessions,
      cookingHistory: activeCookingHistory,
      sessionNotes: activeSessionNotes,
      mealPlanEntries: activeMealPlanEntries,
      customMeals: activeCustomMeals,
      preferences: [{ ...preferences, preferenceId: PREFERENCES_SINGLETON_ID }],
      allergyPreferences: activeAllergyPreferences,
      notificationSettings: [
        { ...notificationSettings, settingsId: NOTIFICATION_SETTINGS_SINGLETON_ID },
      ],
      shoppingLists: activeShoppingLists,
      shoppingListItems: activeShoppingListItems,
      personalRecipes: activePersonalRecipes,
    },
  };

  const jsonText = JSON.stringify(payload, null, 2);
  const byteSize = new TextEncoder().encode(jsonText).byteLength;
  const fileName = buildBackupFileName(now);

  const metadata = await metadataRepo.recordBackupMetadata(
    {
      fileName,
      schemaVersion: DATABASE_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      recordCounts,
      backupSizeBytes: byteSize,
    },
    { now },
  );

  return {
    fileName,
    jsonText,
    byteSize,
    payload,
    metadata,
  };
}

interface LiveSnapshot {
  favourites: FavouriteRecord[];
  collections: CollectionRecord[];
  collectionRecipes: CollectionRecipeRecord[];
  personalNotes: PersonalNoteRecord[];
  personalRatings: PersonalRatingRecord[];
  cookingSessions: CookingSessionRecord[];
  cookingHistory: CookingHistoryRecord[];
  sessionNotes: SessionNoteRecord[];
  mealPlanEntries: MealPlanEntryRecord[];
  customMeals: CustomMealRecord[];
  preferences: PreferencesRecord[];
  allergyPreferences: AllergyPreferenceRecord[];
  notificationSettings: NotificationSettingsRecord[];
  shoppingLists: ShoppingListRecord[];
  shoppingListItems: ShoppingListItemRecord[];
  personalRecipes: PersonalRecipeRecord[];
}

async function readLiveSnapshot(database: CookingBuddyDatabase): Promise<LiveSnapshot> {
  const [
    favourites,
    collections,
    collectionRecipes,
    personalNotes,
    personalRatings,
    cookingSessions,
    cookingHistory,
    sessionNotes,
    mealPlanEntries,
    customMeals,
    preferences,
    allergyPreferences,
    notificationSettings,
    shoppingLists,
    shoppingListItems,
    personalRecipes,
  ] = await Promise.all([
    database.favourites.toArray(),
    database.collections.toArray(),
    database.collectionRecipes.toArray(),
    database.personalNotes.toArray(),
    database.personalRatings.toArray(),
    database.cookingSessions.toArray(),
    database.cookingHistory.toArray(),
    database.sessionNotes.toArray(),
    database.mealPlanEntries.toArray(),
    database.customMeals.toArray(),
    database.preferences.toArray(),
    database.allergyPreferences.toArray(),
    database.notificationSettings.toArray(),
    database.shoppingLists.toArray(),
    database.shoppingListItems.toArray(),
    database.personalRecipes.toArray(),
  ]);

  return {
    favourites,
    collections,
    collectionRecipes,
    personalNotes,
    personalRatings,
    cookingSessions,
    cookingHistory,
    sessionNotes,
    mealPlanEntries,
    customMeals,
    preferences,
    allergyPreferences,
    notificationSettings,
    shoppingLists,
    shoppingListItems,
    personalRecipes,
  };
}

interface MergePlan {
  toInsert: {
    favourites: FavouriteRecord[];
    collections: CollectionRecord[];
    collectionRecipes: CollectionRecipeRecord[];
    personalNotes: PersonalNoteRecord[];
    personalRatings: PersonalRatingRecord[];
    cookingSessions: CookingSessionRecord[];
    cookingHistory: CookingHistoryRecord[];
    sessionNotes: SessionNoteRecord[];
    mealPlanEntries: MealPlanEntryRecord[];
    customMeals: CustomMealRecord[];
    preferences: PreferencesRecord[];
    allergyPreferences: AllergyPreferenceRecord[];
    notificationSettings: NotificationSettingsRecord[];
    shoppingLists: ShoppingListRecord[];
    shoppingListItems: ShoppingListItemRecord[];
    personalRecipes: PersonalRecipeRecord[];
  };
  conflicts: BackupConflictItem[];
  perTableImported: Record<BackupTableName, number>;
  perTableSkipped: Record<BackupTableName, number>;
}

/**
 * Pure S9-D3 Merge conflict planner: preserves existing local records on primary-key,
 * singleton, or §12.1 uniqueness conflict and skips conflicting imported records cleanly.
 */
function computeMergePlan(live: LiveSnapshot, staged: LiveSnapshot): MergePlan {
  const conflicts: BackupConflictItem[] = [];
  const perTableImported = createZeroTableCounts();
  const perTableSkipped = createZeroTableCounts();

  const toInsert: MergePlan['toInsert'] = {
    favourites: [],
    collections: [],
    collectionRecipes: [],
    personalNotes: [],
    personalRatings: [],
    cookingSessions: [],
    cookingHistory: [],
    sessionNotes: [],
    mealPlanEntries: [],
    customMeals: [],
    preferences: [],
    allergyPreferences: [],
    notificationSettings: [],
    shoppingLists: [],
    shoppingListItems: [],
    personalRecipes: [],
  };

  // 1. favourites (PK: recipeId)
  const existingFavIds = new Set(live.favourites.map((r) => r.recipeId));
  for (const row of staged.favourites) {
    if (existingFavIds.has(row.recipeId)) {
      conflicts.push({
        table: 'favourites',
        recordId: row.recipeId,
        reason: 'Local favourite record already exists for this recipe.',
      });
      perTableSkipped.favourites += 1;
    } else {
      toInsert.favourites.push(row);
      perTableImported.favourites += 1;
    }
  }

  // 2. collections (PK: collectionId)
  const existingColIds = new Set(live.collections.map((r) => r.collectionId));
  const availableActiveColIds = new Set(
    live.collections.filter((r) => r.deletedAt === null).map((r) => r.collectionId),
  );
  for (const row of staged.collections) {
    if (existingColIds.has(row.collectionId)) {
      conflicts.push({
        table: 'collections',
        recordId: row.collectionId,
        reason: 'Local collection with the same ID already exists.',
      });
      perTableSkipped.collections += 1;
    } else {
      toInsert.collections.push(row);
      perTableImported.collections += 1;
      if (row.deletedAt === null) {
        availableActiveColIds.add(row.collectionId);
      }
    }
  }

  // 3. collectionRecipes (PK: id; unique active [collectionId+recipeId]; active parent collection)
  const existingColRecIds = new Set(live.collectionRecipes.map((r) => r.id));
  const activeColPairs = new Set(
    live.collectionRecipes
      .filter((r) => r.deletedAt === null)
      .map((r) => `${r.collectionId}::${r.recipeId}`),
  );
  for (const row of staged.collectionRecipes) {
    const pairKey = `${row.collectionId}::${row.recipeId}`;
    if (existingColRecIds.has(row.id)) {
      conflicts.push({
        table: 'collectionRecipes',
        recordId: row.id,
        reason: 'Local collection-recipe record with the same ID already exists.',
      });
      perTableSkipped.collectionRecipes += 1;
    } else if (row.deletedAt === null && !availableActiveColIds.has(row.collectionId)) {
      conflicts.push({
        table: 'collectionRecipes',
        recordId: row.id,
        reason: `Parent collection "${row.collectionId}" is not active locally.`,
      });
      perTableSkipped.collectionRecipes += 1;
    } else if (row.deletedAt === null && activeColPairs.has(pairKey)) {
      conflicts.push({
        table: 'collectionRecipes',
        recordId: row.id,
        reason: `Recipe "${row.recipeId}" is already in collection "${row.collectionId}".`,
      });
      perTableSkipped.collectionRecipes += 1;
    } else {
      toInsert.collectionRecipes.push(row);
      perTableImported.collectionRecipes += 1;
      if (row.deletedAt === null) {
        activeColPairs.add(pairKey);
      }
    }
  }

  // 4. personalNotes (PK: noteId)
  const existingNoteIds = new Set(live.personalNotes.map((r) => r.noteId));
  for (const row of staged.personalNotes) {
    if (existingNoteIds.has(row.noteId)) {
      conflicts.push({
        table: 'personalNotes',
        recordId: row.noteId,
        reason: 'Local personal note with the same ID already exists.',
      });
      perTableSkipped.personalNotes += 1;
    } else {
      toInsert.personalNotes.push(row);
      perTableImported.personalNotes += 1;
    }
  }

  // 5. personalRatings (PK: ratingId; unique active recipeId)
  const existingRatingIds = new Set(live.personalRatings.map((r) => r.ratingId));
  const activeRatedRecipes = new Set(
    live.personalRatings.filter((r) => r.deletedAt === null).map((r) => r.recipeId),
  );
  for (const row of staged.personalRatings) {
    if (existingRatingIds.has(row.ratingId)) {
      conflicts.push({
        table: 'personalRatings',
        recordId: row.ratingId,
        reason: 'Local personal rating with the same ID already exists.',
      });
      perTableSkipped.personalRatings += 1;
    } else if (row.deletedAt === null && activeRatedRecipes.has(row.recipeId)) {
      conflicts.push({
        table: 'personalRatings',
        recordId: row.ratingId,
        reason: `An active local rating already exists for recipe "${row.recipeId}".`,
      });
      perTableSkipped.personalRatings += 1;
    } else {
      toInsert.personalRatings.push(row);
      perTableImported.personalRatings += 1;
      if (row.deletedAt === null) {
        activeRatedRecipes.add(row.recipeId);
      }
    }
  }

  // 6. cookingSessions (PK: sessionId; unique Active per recipeId)
  const existingSessionIds = new Set(live.cookingSessions.map((r) => r.sessionId));
  const activeSessionRecipes = new Set(
    live.cookingSessions
      .filter((r) => r.deletedAt === null && r.status === 'Active')
      .map((r) => r.recipeId),
  );
  const availableSessionIds = new Set(
    live.cookingSessions.filter((r) => r.deletedAt === null).map((r) => r.sessionId),
  );
  for (const row of staged.cookingSessions) {
    if (existingSessionIds.has(row.sessionId)) {
      conflicts.push({
        table: 'cookingSessions',
        recordId: row.sessionId,
        reason: 'Local cooking session with the same ID already exists.',
      });
      perTableSkipped.cookingSessions += 1;
    } else if (
      row.deletedAt === null &&
      row.status === 'Active' &&
      activeSessionRecipes.has(row.recipeId)
    ) {
      conflicts.push({
        table: 'cookingSessions',
        recordId: row.sessionId,
        reason: `An active cooking session already exists locally for recipe "${row.recipeId}".`,
      });
      perTableSkipped.cookingSessions += 1;
    } else {
      toInsert.cookingSessions.push(row);
      perTableImported.cookingSessions += 1;
      if (row.deletedAt === null) {
        availableSessionIds.add(row.sessionId);
        if (row.status === 'Active') activeSessionRecipes.add(row.recipeId);
      }
    }
  }

  // 7. cookingHistory (PK: historyId; unique active sessionId)
  const existingHistoryIds = new Set(live.cookingHistory.map((r) => r.historyId));
  const activeHistorySessions = new Set(
    live.cookingHistory.filter((r) => r.deletedAt === null).map((r) => r.sessionId),
  );
  const availableHistoryIds = new Set(
    live.cookingHistory.filter((r) => r.deletedAt === null).map((r) => r.historyId),
  );
  for (const row of staged.cookingHistory) {
    if (existingHistoryIds.has(row.historyId)) {
      conflicts.push({
        table: 'cookingHistory',
        recordId: row.historyId,
        reason: 'Local cooking history entry with the same ID already exists.',
      });
      perTableSkipped.cookingHistory += 1;
    } else if (row.deletedAt === null && activeHistorySessions.has(row.sessionId)) {
      conflicts.push({
        table: 'cookingHistory',
        recordId: row.historyId,
        reason: `Local cooking history already exists for session "${row.sessionId}".`,
      });
      perTableSkipped.cookingHistory += 1;
    } else {
      toInsert.cookingHistory.push(row);
      perTableImported.cookingHistory += 1;
      if (row.deletedAt === null) {
        activeHistorySessions.add(row.sessionId);
        availableHistoryIds.add(row.historyId);
      }
    }
  }

  // 8. sessionNotes (PK: noteId; active parent session & optional history)
  const existingSessionNoteIds = new Set(live.sessionNotes.map((r) => r.noteId));
  for (const row of staged.sessionNotes) {
    if (existingSessionNoteIds.has(row.noteId)) {
      conflicts.push({
        table: 'sessionNotes',
        recordId: row.noteId,
        reason: 'Local session note with the same ID already exists.',
      });
      perTableSkipped.sessionNotes += 1;
    } else if (
      row.deletedAt === null &&
      (!availableSessionIds.has(row.sessionId) ||
        (row.historyId !== null && !availableHistoryIds.has(row.historyId)))
    ) {
      conflicts.push({
        table: 'sessionNotes',
        recordId: row.noteId,
        reason: 'Parent cooking session or history entry is not active locally.',
      });
      perTableSkipped.sessionNotes += 1;
    } else {
      toInsert.sessionNotes.push(row);
      perTableImported.sessionNotes += 1;
    }
  }

  // 9. customMeals (PK: customMealId)
  const existingCustomMealIds = new Set(live.customMeals.map((r) => r.customMealId));
  const availableActiveCustomMealIds = new Set(
    live.customMeals.filter((r) => r.deletedAt === null).map((r) => r.customMealId),
  );
  for (const row of staged.customMeals) {
    if (existingCustomMealIds.has(row.customMealId)) {
      conflicts.push({
        table: 'customMeals',
        recordId: row.customMealId,
        reason: 'Local custom meal with the same ID already exists.',
      });
      perTableSkipped.customMeals += 1;
    } else {
      toInsert.customMeals.push(row);
      perTableImported.customMeals += 1;
      if (row.deletedAt === null) {
        availableActiveCustomMealIds.add(row.customMealId);
      }
    }
  }

  // 10. mealPlanEntries (PK: entryId; unique active recipe/customMeal in day+mealSlot; active customMeal)
  const existingEntryIds = new Set(live.mealPlanEntries.map((r) => r.entryId));
  const activeSlotKeys = new Set<string>();
  const maxPosBySlot = new Map<string, number>();
  for (const existing of live.mealPlanEntries) {
    if (existing.deletedAt !== null) continue;
    const slotKey = `${existing.day}::${existing.mealSlot}`;
    maxPosBySlot.set(slotKey, Math.max(maxPosBySlot.get(slotKey) ?? -1, existing.position));
    if (existing.recipeId !== null) {
      activeSlotKeys.add(`${slotKey}::r::${existing.recipeId}`);
    }
    if (existing.customMealId !== null) {
      activeSlotKeys.add(`${slotKey}::c::${existing.customMealId}`);
    }
  }
  for (const row of staged.mealPlanEntries) {
    const slotKey = `${row.day}::${row.mealSlot}`;
    const itemKey =
      row.recipeId !== null
        ? `${slotKey}::r::${row.recipeId}`
        : `${slotKey}::c::${row.customMealId}`;
    if (existingEntryIds.has(row.entryId)) {
      conflicts.push({
        table: 'mealPlanEntries',
        recordId: row.entryId,
        reason: 'Local meal plan entry with the same ID already exists.',
      });
      perTableSkipped.mealPlanEntries += 1;
    } else if (
      row.deletedAt === null &&
      row.customMealId !== null &&
      !availableActiveCustomMealIds.has(row.customMealId)
    ) {
      conflicts.push({
        table: 'mealPlanEntries',
        recordId: row.entryId,
        reason: `Parent custom meal "${row.customMealId}" is not active locally.`,
      });
      perTableSkipped.mealPlanEntries += 1;
    } else if (row.deletedAt === null && activeSlotKeys.has(itemKey)) {
      conflicts.push({
        table: 'mealPlanEntries',
        recordId: row.entryId,
        reason: `An active entry for this meal already exists in ${row.day} ${row.mealSlot}.`,
      });
      perTableSkipped.mealPlanEntries += 1;
    } else {
      const nextPos = (maxPosBySlot.get(slotKey) ?? -1) + 1;
      maxPosBySlot.set(slotKey, nextPos);
      toInsert.mealPlanEntries.push({ ...row, position: nextPos });
      perTableImported.mealPlanEntries += 1;
      if (row.deletedAt === null) {
        activeSlotKeys.add(itemKey);
      }
    }
  }

  // 11. allergyPreferences (PK: allergyId; unique active allergenId)
  const existingAllergyIds = new Set(live.allergyPreferences.map((r) => r.allergyId));
  const activeAllergenIds = new Set(
    live.allergyPreferences.filter((r) => r.deletedAt === null).map((r) => r.allergenId),
  );
  for (const row of staged.allergyPreferences) {
    if (existingAllergyIds.has(row.allergyId)) {
      conflicts.push({
        table: 'allergyPreferences',
        recordId: row.allergyId,
        reason: 'Local allergy preference with the same ID already exists.',
      });
      perTableSkipped.allergyPreferences += 1;
    } else if (row.deletedAt === null && activeAllergenIds.has(row.allergenId)) {
      conflicts.push({
        table: 'allergyPreferences',
        recordId: row.allergyId,
        reason: `An active local allergy preference already exists for "${row.allergenId}".`,
      });
      perTableSkipped.allergyPreferences += 1;
    } else {
      toInsert.allergyPreferences.push(row);
      perTableImported.allergyPreferences += 1;
      if (row.deletedAt === null) {
        activeAllergenIds.add(row.allergenId);
      }
    }
  }

  // 12 & 13. Singleton settings: S9-D3 Merge preserves existing local singleton settings
  if (live.preferences.length > 0) {
    for (const row of staged.preferences) {
      conflicts.push({
        table: 'preferences',
        recordId: row.preferenceId,
        reason: 'Local cooking preferences preserved in Merge mode (use Replace to overwrite).',
      });
      perTableSkipped.preferences += 1;
    }
  } else {
    toInsert.preferences.push(...staged.preferences);
    perTableImported.preferences += staged.preferences.length;
  }

  if (live.notificationSettings.length > 0) {
    for (const row of staged.notificationSettings) {
      conflicts.push({
        table: 'notificationSettings',
        recordId: row.settingsId,
        reason:
          'Local timer notification settings preserved in Merge mode (use Replace to overwrite).',
      });
      perTableSkipped.notificationSettings += 1;
    }
  } else {
    toInsert.notificationSettings.push(...staged.notificationSettings);
    perTableImported.notificationSettings += staged.notificationSettings.length;
  }

  // 14. shoppingLists (PK: listId; SL-D9 max 6 active lists enforced in Merge)
  const existingShoppingListIds = new Set(live.shoppingLists.map((r) => r.listId));
  const availableActiveShoppingListIds = new Set(
    live.shoppingLists.filter((r) => r.deletedAt === null).map((r) => r.listId),
  );
  let activeShoppingListCount = availableActiveShoppingListIds.size;
  for (const row of staged.shoppingLists) {
    if (existingShoppingListIds.has(row.listId)) {
      conflicts.push({
        table: 'shoppingLists',
        recordId: row.listId,
        reason: 'Local shopping list with the same ID already exists.',
      });
      perTableSkipped.shoppingLists += 1;
    } else if (row.deletedAt === null && activeShoppingListCount >= MAX_ACTIVE_SHOPPING_LISTS) {
      conflicts.push({
        table: 'shoppingLists',
        recordId: row.listId,
        reason: `Maximum of ${MAX_ACTIVE_SHOPPING_LISTS} active shopping lists reached; skipped imported list.`,
      });
      perTableSkipped.shoppingLists += 1;
    } else {
      toInsert.shoppingLists.push(row);
      perTableImported.shoppingLists += 1;
      if (row.deletedAt === null) {
        availableActiveShoppingListIds.add(row.listId);
        activeShoppingListCount += 1;
      }
    }
  }

  // 15. shoppingListItems (PK: itemId; requires active parent shoppingList)
  const existingShoppingItemIds = new Set(live.shoppingListItems.map((r) => r.itemId));
  const maxPosByList = new Map<string, number>();
  for (const existing of live.shoppingListItems) {
    maxPosByList.set(
      existing.listId,
      Math.max(maxPosByList.get(existing.listId) ?? -1, existing.position),
    );
  }
  const orderedStagedItems = [...staged.shoppingListItems].sort(
    (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
  );
  for (const row of orderedStagedItems) {
    if (existingShoppingItemIds.has(row.itemId)) {
      conflicts.push({
        table: 'shoppingListItems',
        recordId: row.itemId,
        reason: 'Local shopping list item with the same ID already exists.',
      });
      perTableSkipped.shoppingListItems += 1;
    } else if (row.deletedAt === null && !availableActiveShoppingListIds.has(row.listId)) {
      conflicts.push({
        table: 'shoppingListItems',
        recordId: row.itemId,
        reason: `Parent shopping list "${row.listId}" is not active locally.`,
      });
      perTableSkipped.shoppingListItems += 1;
    } else {
      const hasExistingItemsInList = maxPosByList.has(row.listId);
      const nextPos = hasExistingItemsInList
        ? (maxPosByList.get(row.listId) ?? -1) + 1
        : row.position;
      maxPosByList.set(row.listId, Math.max(maxPosByList.get(row.listId) ?? -1, nextPos));
      toInsert.shoppingListItems.push({ ...row, position: nextPos });
      perTableImported.shoppingListItems += 1;
    }
  }

  // 16. personalRecipes (PK: recipeId)
  const existingPersonalRecipeIds = new Set(live.personalRecipes.map((r) => r.recipeId));
  for (const row of staged.personalRecipes) {
    if (existingPersonalRecipeIds.has(row.recipeId)) {
      conflicts.push({
        table: 'personalRecipes',
        recordId: row.recipeId,
        reason: 'Local personal recipe with the same ID already exists.',
      });
      perTableSkipped.personalRecipes += 1;
    } else {
      toInsert.personalRecipes.push(row);
      perTableImported.personalRecipes += 1;
    }
  }

  return { toInsert, conflicts, perTableImported, perTableSkipped };
}

function payloadToLiveSnapshot(payload: BackupFilePayload): LiveSnapshot {
  return {
    favourites: payload.data.favourites,
    collections: payload.data.collections.map(toLiveCollectionRecord),
    collectionRecipes: payload.data.collectionRecipes,
    personalNotes: payload.data.personalNotes,
    personalRatings: payload.data.personalRatings,
    cookingSessions: payload.data.cookingSessions,
    cookingHistory: payload.data.cookingHistory,
    sessionNotes: payload.data.sessionNotes,
    mealPlanEntries: payload.data.mealPlanEntries,
    customMeals: payload.data.customMeals,
    preferences: payload.data.preferences,
    allergyPreferences: payload.data.allergyPreferences,
    notificationSettings: payload.data.notificationSettings,
    shoppingLists: payload.data.shoppingLists,
    shoppingListItems: payload.data.shoppingListItems,
    personalRecipes: payload.data.personalRecipes,
  };
}

/**
 * Generates an accurate read-only Merge vs. Replace preview before modifying live data (Blueprint §14.2, D11).
 */
export async function previewBackupImport(
  database: CookingBuddyDatabase,
  payload: BackupFilePayload,
): Promise<BackupImportPreview> {
  await initializeDatabase(database);
  const live = await readLiveSnapshot(database);
  const incoming = payloadToLiveSnapshot(payload);
  const mergePlan = computeMergePlan(live, incoming);

  let totalBackupRecords = 0;
  let totalExistingRecords = 0;
  let mergeTotalToImport = 0;
  let mergeTotalSkippedConflicts = 0;

  const tables: BackupTablePreview[] = BACKUP_TABLE_NAMES.map((table) => {
    const backupCount = payload.data[table].length;
    const existingCount = live[table].filter(
      (r) => !('deletedAt' in r) || r.deletedAt === null,
    ).length;
    const mergeToImportCount = mergePlan.perTableImported[table];
    const mergeSkippedCount = mergePlan.perTableSkipped[table];

    totalBackupRecords += backupCount;
    totalExistingRecords += existingCount;
    mergeTotalToImport += mergeToImportCount;
    mergeTotalSkippedConflicts += mergeSkippedCount;

    return {
      table,
      backupCount,
      existingCount,
      mergeToImportCount,
      mergeSkippedCount,
    };
  });

  return {
    exportedAt: payload.exportedAt,
    appVersion: payload.appVersion,
    schemaVersion: payload.schemaVersion,
    catalogueVersion: payload.catalogueVersion,
    excludedCustomCoverCount: payload.excludedCustomCoverCount,
    totalBackupRecords,
    totalExistingRecords,
    mergeTotalToImport,
    mergeTotalSkippedConflicts,
    tables,
  };
}

export interface StagedImportOptions {
  readonly batchSize?: number;
  readonly stagingDbName?: string;
  readonly notifier?: CrossTabChangeNotifier;
  /** Test-only hook invoked after each staged batch to verify live-DB safety on interruption. */
  readonly onAfterStagingBatch?: (table: BackupTableName, batchIndex: number) => void;
}

/**
 * D11 Safe Staged Backup Restore Pipeline:
 * 1. Opens clean temporary Dexie DB (`CookingBuddyImportStagingDB`) and stages validated records
 *    in bounded batches (default 200 records/tx).
 * 2. Reads back and verifies complete staged counts against declared `recordCounts`.
 * 3. Commits to live `CookingBuddyDB` in ONE atomic transaction with zero external async calls.
 * 4. Always cleans up temporary staging DB; any staging/verification/commit failure leaves live DB untouched.
 */
export async function executeStagedBackupImport(
  database: CookingBuddyDatabase,
  payload: BackupFilePayload,
  mode: BackupRestoreMode,
  options?: StagedImportOptions,
): Promise<BackupImportResult> {
  const batchSize = options?.batchSize ?? STAGING_BATCH_SIZE;
  const stagingDbName = options?.stagingDbName ?? STAGING_DATABASE_NAME;
  const notifier = options?.notifier ?? dbChangeNotifier;

  await initializeDatabase(database);

  // Clean up any leftover staging DB from a previously interrupted session
  await Dexie.delete(stagingDbName).catch(() => {
    // Ignore if staging DB did not exist
  });

  const stagingDb = new BackupStagingDatabase(stagingDbName);

  try {
    await stagingDb.open();
    const incoming = payloadToLiveSnapshot(payload);

    // Stage 1: Write all user tables into temporary staging DB in bounded batches
    for (const table of BACKUP_TABLE_NAMES) {
      const rows = incoming[table];
      const batches = chunkArray<unknown>(rows, batchSize);
      for (let idx = 0; idx < batches.length; idx += 1) {
        const batch = batches[idx]!;
        const targetStore = stagingDb[table] as Table<unknown, string>;
        await stagingDb.transaction('rw', targetStore, async () => {
          await targetStore.bulkPut(batch);
        });
        options?.onAfterStagingBatch?.(table, idx);
      }
    }

    // Stage 2: Verify complete staged dataset before touching live CookingBuddyDB
    const stagedSnapshot = await readLiveSnapshot(stagingDb as unknown as CookingBuddyDatabase);
    for (const table of BACKUP_TABLE_NAMES) {
      if (stagedSnapshot[table].length !== payload.recordCounts[table]) {
        throw new Error(
          `Staging verification failed for "${table}": expected ${payload.recordCounts[table]}, staged ${stagedSnapshot[table].length}.`,
        );
      }
    }

    // Stage 3: Atomic commit to live CookingBuddyDB (zero external async work inside transaction)
    const liveTables = [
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
      database.shoppingLists,
      database.shoppingListItems,
      database.personalRecipes,
      database.recentlyDeleted,
    ];

    let result: BackupImportResult = {
      mode,
      importedCount: 0,
      skippedConflictCount: 0,
      excludedCustomCoverCount: payload.excludedCustomCoverCount,
      perTableImported: createZeroTableCounts(),
      perTableSkipped: createZeroTableCounts(),
      conflicts: [],
    };

    await database.transaction('rw', liveTables, async () => {
      if (mode === 'replace') {
        for (const t of liveTables) {
          await t.clear();
        }
        const perTableImported = createZeroTableCounts();
        for (const table of BACKUP_TABLE_NAMES) {
          const rows = stagedSnapshot[table];
          if (rows.length > 0) {
            await (database[table] as Table<unknown, string>).bulkPut(rows);
          }
          perTableImported[table] = rows.length;
        }
        const totalImported = Object.values(perTableImported).reduce((a, b) => a + b, 0);
        result = {
          mode: 'replace',
          importedCount: totalImported,
          skippedConflictCount: 0,
          excludedCustomCoverCount: payload.excludedCustomCoverCount,
          perTableImported,
          perTableSkipped: createZeroTableCounts(),
          conflicts: [],
        };
      } else {
        const liveNow = await readLiveSnapshot(database);
        const plan = computeMergePlan(liveNow, stagedSnapshot);
        for (const table of BACKUP_TABLE_NAMES) {
          const rows = plan.toInsert[table];
          if (rows.length > 0) {
            await (database[table] as Table<unknown, string>).bulkPut(rows);
          }
        }
        const importedCount = Object.values(plan.perTableImported).reduce((a, b) => a + b, 0);
        const skippedConflictCount = Object.values(plan.perTableSkipped).reduce((a, b) => a + b, 0);
        result = {
          mode: 'merge',
          importedCount,
          skippedConflictCount,
          excludedCustomCoverCount: payload.excludedCustomCoverCount,
          perTableImported: plan.perTableImported,
          perTableSkipped: plan.perTableSkipped,
          conflicts: plan.conflicts,
        };
      }
    });

    // Notify cross-tab listeners after commit succeeds
    for (const table of BACKUP_TABLE_NAMES) {
      if (mode === 'replace' || result.perTableImported[table] > 0) {
        notifier.notify({
          table,
          recordId: `backup_${mode}`,
          operation: 'restore',
          revision: null,
        });
      }
    }
    if (mode === 'replace') {
      notifier.notify({
        table: 'recentlyDeleted',
        recordId: 'backup_replace',
        operation: 'purge',
        revision: null,
      });
    }

    return result;
  } catch (error) {
    throw normalizeDatabaseError(error);
  } finally {
    stagingDb.close();
    await Dexie.delete(stagingDbName).catch(() => {
      // Best-effort cleanup of temporary staging DB
    });
  }
}
