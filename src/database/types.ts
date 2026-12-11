export type IsoTimestamp = string;

export const DATABASE_NAME = 'CookingBuddyDB';
export const DATABASE_SCHEMA_VERSION = 1;
export const RECENTLY_DELETED_RETENTION_DAYS = 30;
export const PREFERENCES_SINGLETON_ID = 'global_preferences';
export const NOTIFICATION_SETTINGS_SINGLETON_ID = 'global_notification_settings';
export const BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY = 'browser_notification_permission';

export type SoftDeletableTableName =
  | 'favourites'
  | 'collections'
  | 'collectionRecipes'
  | 'personalNotes'
  | 'personalRatings'
  | 'cookingSessions'
  | 'cookingHistory'
  | 'sessionNotes'
  | 'mealPlanEntries'
  | 'customMeals'
  | 'allergyPreferences';

export type RevisionedTableName = SoftDeletableTableName | 'preferences' | 'notificationSettings';

export type SystemTableName = 'recentlyDeleted' | 'backupMetadata' | 'databaseMetadata';

export type DatabaseTableName = RevisionedTableName | SystemTableName;

export type MealPlanDay =
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export type MealSlot = 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';

export type CookingSessionStatus = 'Active' | 'Paused' | 'Completed' | 'Abandoned';

export type CookingTaskStatus = 'Ready' | 'Waiting' | 'Completed' | 'Skipped';

export type TimerRunStatus = 'Idle' | 'Running' | 'Paused' | 'Expired' | 'Dismissed';

export type CollectionCoverType = 'auto' | 'custom';

export type NotificationSound = 'classic_bell' | 'gentle_chime' | 'kitchen_buzzer';

export type BrowserNotificationPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export type MeasurementSystem = 'metric' | 'imperial' | 'indian';

export type SpiceLevel = 'mild' | 'medium' | 'spicy' | 'extra_spicy';

export type DifficultyPreference = 'any' | 'Easy' | 'Medium' | 'Hard';

export type CookingTimePreference = 'any' | 'under_15' | '15_to_30' | '30_to_45' | 'over_45';

export type AllergySeverity = 'mild' | 'moderate' | 'severe';

export type QuantityType =
  'exact' | 'approximate' | 'range' | 'to_taste' | 'as_required' | 'unspecified' | 'unknown';

export type IngredientRole = 'essential' | 'optional';

export type DurationSource = 'extracted' | 'unspecified';

/** D02 — Disliked ingredients kept strictly separate from medical allergy preferences. */
export interface DislikedIngredientEntry {
  id: string;
  kind: 'canonical' | 'manual';
  ingredientId: string | null;
  displayName: string;
  normalizedKey: string;
}

export interface SnapshotIngredient {
  position: number;
  ingredientId: string | null;
  displayName: string;
  originalText: string;
  quantity: number | null;
  quantityMax: number | null;
  unit: string | null;
  unitNormalized: string | null;
  quantityType: QuantityType;
  prepNote: string | null;
  role: IngredientRole;
}

export interface SnapshotAllergenInfo {
  verifiedAllergenIds: string[];
  needsReviewAllergenIds: string[];
  hasUnresolvedOrAmbiguousIngredients: boolean;
  canGuaranteeAllergySafety: false;
}

export interface SnapshotSourceInstructions {
  rawOriginal: string;
  rawTranslated: string;
}

export interface SnapshotStep {
  stepId: string;
  order: number;
  text: string;
  durationSeconds: number | null;
  durationSource: DurationSource;
}

export interface SnapshotTask {
  taskId: string;
  stepId: string;
  order: number;
  dependsOn: string[];
  durationSeconds: number | null;
  durationSource: DurationSource;
}

/** D14 — Immutable recipe snapshot captured at Cooking Studio session start. */
export interface CookingSessionRecipeSnapshot {
  snapshotVersion: 1;
  catalogueVersion: string;
  recipeId: string;
  name: string;
  description: string | null;
  cuisineDisplay: string;
  courseDisplay: string;
  baseServings: number;
  selectedServings: number;
  ingredients: SnapshotIngredient[];
  allergenInfo: SnapshotAllergenInfo;
  sourceInstructions: SnapshotSourceInstructions;
  steps: SnapshotStep[];
  tasks: SnapshotTask[];
  warnings: string[];
  tips: string[];
}

export interface TaskStateRecord {
  taskId: string;
  status: CookingTaskStatus;
  completedAt: IsoTimestamp | null;
  skippedAt: IsoTimestamp | null;
}

export interface TimerStateRecord {
  timerId: string;
  taskId: string;
  totalDurationSeconds: number;
  remainingSeconds: number;
  status: TimerRunStatus;
  lastSavedAt: IsoTimestamp;
  snoozeCount: number;
}

/** 1. favourites */
export interface FavouriteRecord {
  recipeId: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 2. collections */
export interface CollectionRecord {
  collectionId: string;
  name: string;
  description: string | null;
  coverType: CollectionCoverType;
  customCover: Blob | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 3. collectionRecipes */
export interface CollectionRecipeRecord {
  id: string;
  collectionId: string;
  recipeId: string;
  addedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 4. personalNotes */
export interface PersonalNoteRecord {
  noteId: string;
  recipeId: string;
  content: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 5. personalRatings */
export interface PersonalRatingRecord {
  ratingId: string;
  recipeId: string;
  rating: number;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 6. cookingSessions (with D01 deletedAt, D05 revision, D14 recipeSnapshot) */
export interface CookingSessionRecord {
  sessionId: string;
  recipeId: string;
  status: CookingSessionStatus;
  servings: number;
  startedAt: IsoTimestamp;
  lastUpdatedAt: IsoTimestamp;
  pausedAt: IsoTimestamp | null;
  completedAt: IsoTimestamp | null;
  activeDurationSeconds: number;
  taskStates: Record<string, TaskStateRecord>;
  timerStates: Record<string, TimerStateRecord>;
  currentTaskId: string | null;
  recipeSnapshot: CookingSessionRecipeSnapshot;
  sessionDataVersion: 1;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 7. cookingHistory */
export interface CookingHistoryRecord {
  historyId: string;
  sessionId: string;
  recipeId: string;
  completedAt: IsoTimestamp;
  servings: number;
  activeDurationSeconds: number;
  personalRating: number | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 8. sessionNotes */
export interface SessionNoteRecord {
  noteId: string;
  sessionId: string;
  historyId: string | null;
  content: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 9. mealPlanEntries */
export interface MealPlanEntryRecord {
  entryId: string;
  day: MealPlanDay;
  mealSlot: MealSlot;
  recipeId: string | null;
  customMealId: string | null;
  servings: number | null;
  position: number;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 10. customMeals */
export interface CustomMealRecord {
  customMealId: string;
  name: string;
  description: string | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 11. preferences (singleton, with D02 dislikedIngredients) */
export interface PreferencesRecord {
  preferenceId: string;
  preferredCuisines: string[];
  spiceLevel: SpiceLevel;
  defaultServings: number;
  measurementSystem: MeasurementSystem;
  preferredDifficulty: DifficultyPreference;
  cookingTimePreference: CookingTimePreference;
  dislikedIngredients: DislikedIngredientEntry[];
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  revision: number;
}

/** 12. allergyPreferences */
export interface AllergyPreferenceRecord {
  allergyId: string;
  allergenId: string;
  severity: AllergySeverity | null;
  notes: string | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 13. notificationSettings (singleton, timer-only per D03 & D10) */
export interface NotificationSettingsRecord {
  settingsId: string;
  timerSoundEnabled: boolean;
  visualAlertsEnabled: boolean;
  selectedSound: NotificationSound;
  volume: number;
  repeatUntilAcknowledged: boolean;
  snoozeDurationSeconds: number;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  revision: number;
}

/** 14. recentlyDeleted (with D15 dependency grouping) */
export interface RecentlyDeletedRecord {
  deletedRecordId: string;
  groupId: string;
  parentDeletedRecordId: string | null;
  originalTable: SoftDeletableTableName;
  originalRecordId: string;
  recordSnapshot: Record<string, unknown>;
  deletedAt: IsoTimestamp;
  expiresAt: IsoTimestamp;
}

/** 15. backupMetadata */
export interface BackupMetadataRecord {
  backupId: string;
  fileName: string;
  createdAt: IsoTimestamp;
  schemaVersion: number;
  appVersion: string;
  recordCounts: Record<string, number>;
  backupSizeBytes: number;
}

/** 16. databaseMetadata */
export interface DatabaseMetadataRecord {
  key: string;
  value: unknown;
  updatedAt: IsoTimestamp;
}

export interface DatabaseChangeEvent {
  type: 'record_changed';
  table: DatabaseTableName;
  recordId: string;
  operation: 'create' | 'update' | 'soft_delete' | 'restore' | 'purge';
  revision: number | null;
  senderTabId: string;
  timestamp: IsoTimestamp;
}

export interface SkippedDependentReport {
  deletedRecordId: string;
  table: SoftDeletableTableName;
  recordId: string;
  reason: string;
}

export interface RestoreOperationResult {
  restored: Array<{ table: SoftDeletableTableName; recordId: string }>;
  skippedDependents: SkippedDependentReport[];
}

export interface ExpiryCleanupResult {
  purgedDeletedRecordIds: string[];
  purgedEntities: Array<{ table: SoftDeletableTableName; recordId: string }>;
}
