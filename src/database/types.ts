export type IsoTimestamp = string;

export const DATABASE_NAME = 'CookingBuddyDB';
export const DATABASE_SCHEMA_VERSION = 3;
export const MAX_ACTIVE_SHOPPING_LISTS = 6;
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
  | 'allergyPreferences'
  | 'shoppingLists'
  | 'shoppingListItems'
  | 'personalRecipes';

export type RevisionedTableName = SoftDeletableTableName | 'preferences' | 'notificationSettings';

export type SystemTableName = 'recentlyDeleted' | 'backupMetadata' | 'databaseMetadata';

export type DatabaseTableName = RevisionedTableName | SystemTableName;

export type MealPlanDay =
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export type MealSlot = 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';

export type CookingSessionStatus = 'Active' | 'Paused' | 'Completed' | 'Abandoned';

export type CookingTaskStatus = 'Ready' | 'Waiting' | 'Active' | 'Completed' | 'Skipped';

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

export interface SnapshotIngredientAllergenMatch {
  allergenId: string;
  allergenName: string;
  verificationStatus: 'verified' | 'needs_review' | 'unverified';
  basis?: string;
  evidenceNote?: string;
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
  /** S7-D6 optional v1 metadata for self-contained nonlinear scaling & allergy cues. */
  categoryId?: string | null;
  normalizedName?: string;
  allergenMatches?: SnapshotIngredientAllergenMatch[];
  /** MR-D6 optional v1 metadata preserving verbatim free-text quantity for personal recipes (no auto-scaling). */
  rawQuantityText?: string | null;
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
  /** UX-D2 optional v1 metadata naming this cooking task. */
  title?: string;
  stepId: string;
  /** UX-D2 optional v1 metadata listing all ordered instruction stepIds owned by this task. */
  stepIds?: string[];
  order: number;
  dependsOn: string[];
  /** UX-D3 optional v1 metadata declaring whether this task runs an automatic stopwatch. */
  stopwatchEligible?: boolean;
  durationSeconds: number | null;
  durationSource: DurationSource;
}

/** D14 — Immutable recipe snapshot captured at Cooking Studio session start. */
export interface CookingSessionRecipeSnapshot {
  snapshotVersion: 1;
  catalogueVersion: string;
  recipeId: string;
  name: string;
  /** S7-D6 optional v1 metadata preserving original Hindi/source recipe title. */
  originalRecipeName?: string | null;
  description: string | null;
  cuisineDisplay: string;
  courseDisplay: string;
  baseServings: number;
  selectedServings: number;
  ingredients: SnapshotIngredient[];
  allergenInfo: SnapshotAllergenInfo;
  /** S7-D6 optional v1 metadata capturing V1.0 coconut policy notice trigger. */
  hasCoconutIngredient?: boolean;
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
  /**
   * Optional timestamp recording when execution first began on this task
   * (e.g., starting a task, creating/starting a timer, or completing/skipping).
   * Preserved whenever a timer or stopwatch work occurred so dependency-aware Undo remains sound.
   */
  startedAt?: IsoTimestamp | null;
  /** UX-D2/UX-D3 zero-based instruction cursor within this task's `stepIds`. */
  currentInstructionIndex?: number;
  /** UX-D3 accumulated monotonic elapsed seconds for this task's automatic stopwatch. */
  stopwatchElapsedSeconds?: number;
  /** UX-D3 persisted running flag (restored paused after hard reload per D13). */
  stopwatchRunning?: boolean;
}

export type SessionLockMode = 'web_locks' | 'storage_lease' | 'indexeddb_only';

/** D12 — Authoritative cross-tab session ownership & monotonic fencing token record. */
export interface CookingSessionOwnershipRecord {
  sessionId: string;
  ownerTabId: string;
  fencingToken: number;
  acquiredAt: IsoTimestamp;
  heartbeatAt: IsoTimestamp;
  leaseExpiresAt: IsoTimestamp;
  lockMode: SessionLockMode;
  releasedAt: IsoTimestamp | null;
}

export interface ExpectedSessionOwner {
  ownerTabId: string;
  fencingToken: number;
}

export const COOKING_SESSION_OWNER_METADATA_PREFIX = 'cooking_session_owner:';

export function getSessionOwnershipMetadataKey(sessionId: string): string {
  return `${COOKING_SESSION_OWNER_METADATA_PREFIX}${sessionId}`;
}

export interface TimerStateRecord {
  timerId: string;
  /** Originating recipe stepId (named taskId for Dexie v1 backwards compatibility). */
  taskId: string;
  /** Optional display label for user-created manual timers (e.g., "Simmer gravy"). */
  label?: string;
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
  /** MR-D2 optional preserved cook-time recipe title for resilient history display after deletion/purge. */
  recipeNameSnapshot?: string | null;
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

/** 17. shoppingLists (SL-D1, SL-D5, SL-D6, SL-D7, SL-D9) */
export interface ShoppingListRecord {
  listId: string;
  name: string;
  description: string | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

/** 18. shoppingListItems (SL-D1, SL-D4, SL-D6, SL-D7) */
export interface ShoppingListItemRecord {
  itemId: string;
  listId: string;
  name: string;
  quantity: string | null;
  isPurchased: boolean;
  position: number;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
}

export interface PersonalRecipeIngredient {
  ingredientRowId: string;
  position: number;
  name: string;
  quantity: string | null;
}

export interface PersonalRecipeStep {
  stepId: string;
  order: number;
  text: string;
}

/** 19. personalRecipes (strictly independent of curated catalogue; MR-D1..MR-D11) */
export interface PersonalRecipeRecord {
  recipeId: string;
  name: string;
  /** MR-D2: Retains only the immediately previous name after a rename for subtle Cooking History context. */
  previousName: string | null;
  description: string | null;
  prepTimeMins: number;
  cookTimeMins: number;
  servings: number;
  ingredients: PersonalRecipeIngredient[];
  steps: PersonalRecipeStep[];
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;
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
