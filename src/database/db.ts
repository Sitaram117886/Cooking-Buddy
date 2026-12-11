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
  type PreferencesRecord,
  type RecentlyDeletedRecord,
  type SessionNoteRecord,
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

  constructor(name: string = DATABASE_NAME) {
    super(name);
    this.version(DATABASE_SCHEMA_VERSION).stores({ ...SCHEMA_V1_STORES });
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
    defaultServings: 2,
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
