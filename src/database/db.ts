import Dexie, { type Table } from 'dexie';
import {
  DATABASE_NAME,
  DATABASE_SCHEMA_VERSION,
  NOTIFICATION_SETTINGS_SINGLETON_ID,
  PREFERENCES_SINGLETON_ID,
  type AllergyPreferenceRecord,
  type BackupMetadataRecord,
  type CollectionRecipeRecord,
  type CollectionRecord,
  type CookingHistoryRecord,
  type CookingSessionRecord,
  type CustomMealRecord,
  type DatabaseMetadataRecord,
  type FavouriteRecord,
  type IsoTimestamp,
  type MealPlanEntryRecord,
  type NotificationSettingsRecord,
  type PersonalNoteRecord,
  type PersonalRatingRecord,
  type PersonalRecipeRecord,
  type PreferencesRecord,
  type RecentlyDeletedRecord,
  type SessionNoteRecord,
  type ShoppingListItemRecord,
  type ShoppingListRecord,
} from './types';

/** Exact 16-table Dexie v1 store and index definitions (Blueprint §11, §12, D01, D15). */
export const SCHEMA_V1_STORES = {
  favourites: 'recipeId, deletedAt',
  collections: 'collectionId, name, deletedAt, updatedAt',
  collectionRecipes: 'id, [collectionId+recipeId], collectionId, recipeId, deletedAt',
  personalNotes: 'noteId, recipeId, updatedAt, deletedAt',
  personalRatings: 'ratingId, recipeId, deletedAt',
  cookingSessions: 'sessionId, recipeId, status, lastUpdatedAt, deletedAt',
  cookingHistory: 'historyId, recipeId, sessionId, completedAt, deletedAt',
  sessionNotes: 'noteId, sessionId, historyId, deletedAt',
  mealPlanEntries: 'entryId, [day+mealSlot], recipeId, customMealId, position, deletedAt',
  customMeals: 'customMealId, name, deletedAt',
  preferences: 'preferenceId',
  allergyPreferences: 'allergyId, allergenId, deletedAt',
  notificationSettings: 'settingsId',
  recentlyDeleted:
    'deletedRecordId, originalRecordId, expiresAt, originalTable, groupId, parentDeletedRecordId',
  backupMetadata: 'backupId, createdAt',
  databaseMetadata: 'key',
} as const;

/** Exact 18-table Dexie v2 store and index definitions (Blueprint §11, §12, SL-D1). */
export const SCHEMA_V2_STORES = {
  ...SCHEMA_V1_STORES,
  shoppingLists: 'listId, name, deletedAt, updatedAt',
  shoppingListItems: 'itemId, listId, [listId+position], deletedAt',
} as const;

/** Exact 19-table Dexie v3 store and index definitions (Blueprint §11, §12, My Recipes). */
export const SCHEMA_V3_STORES = {
  ...SCHEMA_V2_STORES,
  personalRecipes: 'recipeId, name, deletedAt, updatedAt',
} as const;

export class CookingBuddyDatabase extends Dexie {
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
  recentlyDeleted!: Table<RecentlyDeletedRecord, string>;
  backupMetadata!: Table<BackupMetadataRecord, string>;
  databaseMetadata!: Table<DatabaseMetadataRecord, string>;
  shoppingLists!: Table<ShoppingListRecord, string>;
  shoppingListItems!: Table<ShoppingListItemRecord, string>;
  personalRecipes!: Table<PersonalRecipeRecord, string>;

  constructor(name: string = DATABASE_NAME) {
    super(name);
    this.version(1).stores({ ...SCHEMA_V1_STORES });
    this.version(2).stores({ ...SCHEMA_V2_STORES });
    this.version(DATABASE_SCHEMA_VERSION).stores({ ...SCHEMA_V3_STORES });
  }
}

export function createDatabase(name: string = DATABASE_NAME): CookingBuddyDatabase {
  return new CookingBuddyDatabase(name);
}

export const db = createDatabase();

export function nowIsoTimestamp(): IsoTimestamp {
  return new Date().toISOString();
}

export function generateRecordId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createDefaultPreferences(now: IsoTimestamp): PreferencesRecord {
  return {
    preferenceId: PREFERENCES_SINGLETON_ID,
    preferredCuisines: [],
    spiceLevel: 'medium',
    defaultServings: 1,
    measurementSystem: 'metric',
    preferredDifficulty: 'any',
    cookingTimePreference: 'any',
    dislikedIngredients: [],
    createdAt: now,
    updatedAt: now,
    revision: 1,
  };
}

export function createDefaultNotificationSettings(now: IsoTimestamp): NotificationSettingsRecord {
  return {
    settingsId: NOTIFICATION_SETTINGS_SINGLETON_ID,
    timerSoundEnabled: true,
    visualAlertsEnabled: true,
    selectedSound: 'classic_bell',
    volume: 80,
    repeatUntilAcknowledged: true,
    snoozeDurationSeconds: 60,
    createdAt: now,
    updatedAt: now,
    revision: 1,
  };
}
