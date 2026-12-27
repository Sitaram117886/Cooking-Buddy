import { z } from 'zod';
import {
  allergyPreferenceRecordSchema,
  collectionRecipeRecordSchema,
  cookingHistoryRecordSchema,
  cookingSessionRecordSchema,
  customMealRecordSchema,
  DATABASE_SCHEMA_VERSION,
  favouriteRecordSchema,
  isoTimestampSchema,
  MAX_ACTIVE_SHOPPING_LISTS,
  mealPlanEntryRecordSchema,
  nonEmptyIdSchema,
  notificationSettingsRecordSchema,
  nullableIsoTimestampSchema,
  personalNoteRecordSchema,
  personalRatingRecordSchema,
  personalRecipeRecordSchema,
  preferencesRecordSchema,
  revisionSchema,
  sessionNoteRecordSchema,
  shoppingListItemRecordSchema,
  shoppingListRecordSchema,
  TEXT_LIMITS,
  type AllergyPreferenceRecord,
  type CollectionRecipeRecord,
  type CollectionRecord,
  type CookingHistoryRecord,
  type CookingSessionRecord,
  type CustomMealRecord,
  type FavouriteRecord,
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

export const BACKUP_FORMAT_VERSION = 1 as const;
export const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [1, 2, DATABASE_SCHEMA_VERSION] as const;
export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024; // 25 MB safety ceiling (§14.2)

export const BACKUP_TABLE_NAMES = [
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
  'shoppingLists',
  'shoppingListItems',
  'personalRecipes',
] as const;

export type BackupTableName = (typeof BACKUP_TABLE_NAMES)[number];

/**
 * S9-D4: Collection records in JSON backups exclude binary custom cover Blobs (never Base64).
 * Restored collections always use `coverType: 'auto'` and `customCover: null`.
 */
export const backupCollectionRecordSchema = z.object({
  collectionId: nonEmptyIdSchema,
  name: z.string().trim().min(1).max(TEXT_LIMITS.collectionName),
  description: z.string().trim().max(TEXT_LIMITS.collectionDescription).nullable(),
  coverType: z.literal('auto'),
  customCover: z.null(),
  customCoverExcluded: z.boolean().optional(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export type BackupCollectionRecord = z.infer<typeof backupCollectionRecordSchema>;

export interface BackupDataTables {
  favourites: FavouriteRecord[];
  collections: BackupCollectionRecord[];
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

export const backupFilePayloadSchema = z.object({
  backupFormatVersion: z.literal(BACKUP_FORMAT_VERSION),
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  appVersion: z.string().trim().min(1).max(64),
  catalogueVersion: z.string().trim().min(1).max(64).nullable(),
  exportedAt: isoTimestampSchema,
  encrypted: z.literal(false),
  excludedCustomCoverCount: z.number().int().min(0),
  recordCounts: z.object({
    favourites: z.number().int().min(0),
    collections: z.number().int().min(0),
    collectionRecipes: z.number().int().min(0),
    personalNotes: z.number().int().min(0),
    personalRatings: z.number().int().min(0),
    cookingSessions: z.number().int().min(0),
    cookingHistory: z.number().int().min(0),
    sessionNotes: z.number().int().min(0),
    mealPlanEntries: z.number().int().min(0),
    customMeals: z.number().int().min(0),
    preferences: z.literal(1),
    allergyPreferences: z.number().int().min(0),
    notificationSettings: z.literal(1),
    shoppingLists: z.number().int().min(0).default(0),
    shoppingListItems: z.number().int().min(0).default(0),
    personalRecipes: z.number().int().min(0).default(0),
  }),
  data: z.object({
    favourites: z.array(favouriteRecordSchema),
    collections: z.array(backupCollectionRecordSchema),
    collectionRecipes: z.array(collectionRecipeRecordSchema),
    personalNotes: z.array(personalNoteRecordSchema),
    personalRatings: z.array(personalRatingRecordSchema),
    cookingSessions: z.array(cookingSessionRecordSchema),
    cookingHistory: z.array(cookingHistoryRecordSchema),
    sessionNotes: z.array(sessionNoteRecordSchema),
    mealPlanEntries: z.array(mealPlanEntryRecordSchema),
    customMeals: z.array(customMealRecordSchema),
    preferences: z.array(preferencesRecordSchema).length(1),
    allergyPreferences: z.array(allergyPreferenceRecordSchema),
    notificationSettings: z.array(notificationSettingsRecordSchema).length(1),
    shoppingLists: z.array(shoppingListRecordSchema).default([]),
    shoppingListItems: z.array(shoppingListItemRecordSchema).default([]),
    personalRecipes: z.array(personalRecipeRecordSchema).default([]),
  }),
});

export type BackupFilePayload = z.infer<typeof backupFilePayloadSchema>;

export type BackupValidationResult =
  | { readonly valid: true; readonly payload: BackupFilePayload }
  | { readonly valid: false; readonly error: string; readonly details: readonly string[] };

export function toLiveCollectionRecord(rec: BackupCollectionRecord): CollectionRecord {
  return {
    collectionId: rec.collectionId,
    name: rec.name,
    description: rec.description,
    coverType: 'auto',
    customCover: null,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    deletedAt: rec.deletedAt,
    revision: rec.revision,
  };
}

export function validateBackupFileMeta(file: {
  name: string;
  size: number;
  type?: string;
}): { valid: true } | { valid: false; error: string } {
  const lowerName = file.name.toLowerCase();
  const isJsonExt = lowerName.endsWith('.json');
  const isJsonMime =
    !file.type ||
    file.type === 'application/json' ||
    file.type === 'text/json' ||
    file.type === 'text/plain';

  if (!isJsonExt && !isJsonMime) {
    return {
      valid: false,
      error: 'Unsupported file type. Please choose a Cooking Buddy JSON (.json) backup file.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected backup file is empty.' };
  }
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return {
      valid: false,
      error: 'Backup file exceeds the 25 MB safety limit and was rejected.',
    };
  }
  return { valid: true };
}

function checkDuplicateKeys(ids: readonly string[], label: string, errors: string[]): Set<string> {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      errors.push(`Duplicate primary key "${id}" in ${label}.`);
    }
    seen.add(id);
  }
  return seen;
}

/**
 * Parses and rigorously validates a JSON backup payload (Blueprint §12.1, §14.2, D11, S9-D4):
 * - Rejects malformed JSON, unsupported schema/format versions, mismatched record counts,
 *   duplicate primary keys, broken foreign keys, XOR violations, or §12.1 uniqueness breaches.
 */
export function validateBackupJsonText(jsonText: string): BackupValidationResult {
  if (!jsonText.trim()) {
    return {
      valid: false,
      error: 'Backup file is empty.',
      details: ['Expected a JSON backup object.'],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      valid: false,
      error: 'Invalid JSON syntax. This file could not be parsed as a Cooking Buddy backup.',
      details: ['JSON.parse failed.'],
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      error: 'Backup file must contain a JSON object.',
      details: ['Root JSON value is not an object.'],
    };
  }

  const rawObj = parsed as Record<string, unknown>;
  if (
    typeof rawObj.schemaVersion === 'number' &&
    !(SUPPORTED_BACKUP_SCHEMA_VERSIONS as readonly number[]).includes(rawObj.schemaVersion)
  ) {
    return {
      valid: false,
      error: `Unsupported backup schema version (${rawObj.schemaVersion}). Supported schema versions: ${SUPPORTED_BACKUP_SCHEMA_VERSIONS.join(', ')}.`,
      details: [`schemaVersion=${rawObj.schemaVersion}`],
    };
  }
  if (
    typeof rawObj.backupFormatVersion === 'number' &&
    rawObj.backupFormatVersion !== BACKUP_FORMAT_VERSION
  ) {
    return {
      valid: false,
      error: `Unsupported backup format version (${rawObj.backupFormatVersion}). Expected format version ${BACKUP_FORMAT_VERSION}.`,
      details: [`backupFormatVersion=${rawObj.backupFormatVersion}`],
    };
  }

  // Strict version completeness:
  // - v1 backups may omit shoppingLists, shoppingListItems, and personalRecipes.
  // - v2 backups must declare shoppingLists and shoppingListItems, and may omit personalRecipes.
  // - v3 backups must declare shoppingLists, shoppingListItems, and personalRecipes.
  if (rawObj.schemaVersion === 2 || rawObj.schemaVersion === DATABASE_SCHEMA_VERSION) {
    const rawCounts = rawObj.recordCounts as Record<string, unknown> | undefined;
    const rawData = rawObj.data as Record<string, unknown> | undefined;
    const missingFields: string[] = [];
    const versionNum = rawObj.schemaVersion;
    if (!rawCounts || rawCounts.shoppingLists === undefined) {
      missingFields.push(
        `recordCounts.shoppingLists is required for schemaVersion ${versionNum} backups.`,
      );
    }
    if (!rawCounts || rawCounts.shoppingListItems === undefined) {
      missingFields.push(
        `recordCounts.shoppingListItems is required for schemaVersion ${versionNum} backups.`,
      );
    }
    if (!rawData || rawData.shoppingLists === undefined) {
      missingFields.push(`data.shoppingLists is required for schemaVersion ${versionNum} backups.`);
    }
    if (!rawData || rawData.shoppingListItems === undefined) {
      missingFields.push(
        `data.shoppingListItems is required for schemaVersion ${versionNum} backups.`,
      );
    }
    if (versionNum === DATABASE_SCHEMA_VERSION) {
      if (!rawCounts || rawCounts.personalRecipes === undefined) {
        missingFields.push(
          `recordCounts.personalRecipes is required for schemaVersion ${versionNum} backups.`,
        );
      }
      if (!rawData || rawData.personalRecipes === undefined) {
        missingFields.push(
          `data.personalRecipes is required for schemaVersion ${versionNum} backups.`,
        );
      }
    }
    if (missingFields.length > 0) {
      return {
        valid: false,
        error: 'Backup file failed schema validation. Your existing data was not modified.',
        details: missingFields,
      };
    }
  }

  const schemaResult = backupFilePayloadSchema.safeParse(parsed);
  if (!schemaResult.success) {
    const details = schemaResult.error.issues.slice(0, 10).map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    });
    return {
      valid: false,
      error: 'Backup file failed schema validation. Your existing data was not modified.',
      details,
    };
  }

  const payload = schemaResult.data;
  const integrityErrors: string[] = [];

  // 1. Exact record count consistency
  for (const table of BACKUP_TABLE_NAMES) {
    const declared = payload.recordCounts[table];
    const actual = payload.data[table].length;
    if (declared !== actual) {
      integrityErrors.push(
        `Record count mismatch for "${table}": declared ${declared}, found ${actual}.`,
      );
    }
  }

  // 2. Primary-key uniqueness across all tables
  checkDuplicateKeys(
    payload.data.favourites.map((r) => r.recipeId),
    'favourites',
    integrityErrors,
  );
  const collectionIds = checkDuplicateKeys(
    payload.data.collections.map((r) => r.collectionId),
    'collections',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.collectionRecipes.map((r) => r.id),
    'collectionRecipes',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.personalNotes.map((r) => r.noteId),
    'personalNotes',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.personalRatings.map((r) => r.ratingId),
    'personalRatings',
    integrityErrors,
  );
  const sessionIds = checkDuplicateKeys(
    payload.data.cookingSessions.map((r) => r.sessionId),
    'cookingSessions',
    integrityErrors,
  );
  const historyIds = checkDuplicateKeys(
    payload.data.cookingHistory.map((r) => r.historyId),
    'cookingHistory',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.sessionNotes.map((r) => r.noteId),
    'sessionNotes',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.mealPlanEntries.map((r) => r.entryId),
    'mealPlanEntries',
    integrityErrors,
  );
  const customMealIds = checkDuplicateKeys(
    payload.data.customMeals.map((r) => r.customMealId),
    'customMeals',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.allergyPreferences.map((r) => r.allergyId),
    'allergyPreferences',
    integrityErrors,
  );
  const shoppingListIds = checkDuplicateKeys(
    payload.data.shoppingLists.map((r) => r.listId),
    'shoppingLists',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.shoppingListItems.map((r) => r.itemId),
    'shoppingListItems',
    integrityErrors,
  );
  checkDuplicateKeys(
    payload.data.personalRecipes.map((r) => r.recipeId),
    'personalRecipes',
    integrityErrors,
  );

  // Shopping Lists max-active invariant (SL-D9) & item parent FK integrity
  const activeShoppingListCount = payload.data.shoppingLists.filter(
    (list) => list.deletedAt === null,
  ).length;
  if (activeShoppingListCount > MAX_ACTIVE_SHOPPING_LISTS) {
    integrityErrors.push(
      `Backup contains ${activeShoppingListCount} active shopping lists, exceeding the maximum limit of ${MAX_ACTIVE_SHOPPING_LISTS}.`,
    );
  }
  for (const item of payload.data.shoppingListItems) {
    if (!shoppingListIds.has(item.listId)) {
      integrityErrors.push(
        `shoppingListItems "${item.itemId}" references missing shoppingList "${item.listId}".`,
      );
    }
  }

  // 3. Foreign-key & active uniqueness integrity checks (§12.1)
  const activeColPairs = new Set<string>();
  for (const link of payload.data.collectionRecipes) {
    if (!collectionIds.has(link.collectionId)) {
      integrityErrors.push(
        `collectionRecipes "${link.id}" references missing collection "${link.collectionId}".`,
      );
    }
    if (link.deletedAt === null) {
      const pairKey = `${link.collectionId}::${link.recipeId}`;
      if (activeColPairs.has(pairKey)) {
        integrityErrors.push(
          `Duplicate active recipe "${link.recipeId}" in collection "${link.collectionId}".`,
        );
      }
      activeColPairs.add(pairKey);
    }
  }

  const activeRatingRecipes = new Set<string>();
  for (const rating of payload.data.personalRatings) {
    if (rating.deletedAt === null) {
      if (activeRatingRecipes.has(rating.recipeId)) {
        integrityErrors.push(`Multiple active personal ratings for recipe "${rating.recipeId}".`);
      }
      activeRatingRecipes.add(rating.recipeId);
    }
  }

  const activeAllergenIds = new Set<string>();
  for (const allergy of payload.data.allergyPreferences) {
    if (allergy.deletedAt === null) {
      if (activeAllergenIds.has(allergy.allergenId)) {
        integrityErrors.push(
          `Multiple active allergy preferences for allergen "${allergy.allergenId}".`,
        );
      }
      activeAllergenIds.add(allergy.allergenId);
    }
  }

  const activeSessionRecipes = new Set<string>();
  for (const session of payload.data.cookingSessions) {
    if (session.deletedAt === null && session.status === 'Active') {
      if (activeSessionRecipes.has(session.recipeId)) {
        integrityErrors.push(`Multiple Active cooking sessions for recipe "${session.recipeId}".`);
      }
      activeSessionRecipes.add(session.recipeId);
    }
  }

  const activeHistorySessions = new Set<string>();
  for (const hist of payload.data.cookingHistory) {
    if (hist.deletedAt === null) {
      if (activeHistorySessions.has(hist.sessionId)) {
        integrityErrors.push(
          `Multiple active cookingHistory entries for session "${hist.sessionId}".`,
        );
      }
      activeHistorySessions.add(hist.sessionId);
    }
  }

  for (const sNote of payload.data.sessionNotes) {
    if (!sessionIds.has(sNote.sessionId)) {
      integrityErrors.push(
        `sessionNotes "${sNote.noteId}" references missing session "${sNote.sessionId}".`,
      );
    }
    if (sNote.historyId !== null && !historyIds.has(sNote.historyId)) {
      integrityErrors.push(
        `sessionNotes "${sNote.noteId}" references missing history "${sNote.historyId}".`,
      );
    }
  }

  const activeSlotRecipes = new Set<string>();
  const activeSlotCustomMeals = new Set<string>();
  for (const entry of payload.data.mealPlanEntries) {
    if (entry.customMealId !== null && !customMealIds.has(entry.customMealId)) {
      integrityErrors.push(
        `mealPlanEntries "${entry.entryId}" references missing customMeal "${entry.customMealId}".`,
      );
    }
    if (entry.deletedAt === null) {
      if (entry.recipeId !== null) {
        const key = `${entry.day}::${entry.mealSlot}::r::${entry.recipeId}`;
        if (activeSlotRecipes.has(key)) {
          integrityErrors.push(
            `Duplicate active recipe "${entry.recipeId}" in ${entry.day} ${entry.mealSlot}.`,
          );
        }
        activeSlotRecipes.add(key);
      }
      if (entry.customMealId !== null) {
        const key = `${entry.day}::${entry.mealSlot}::c::${entry.customMealId}`;
        if (activeSlotCustomMeals.has(key)) {
          integrityErrors.push(
            `Duplicate active customMeal "${entry.customMealId}" in ${entry.day} ${entry.mealSlot}.`,
          );
        }
        activeSlotCustomMeals.add(key);
      }
    }
  }

  if (integrityErrors.length > 0) {
    return {
      valid: false,
      error: 'Backup file failed data-integrity verification. Your existing data was not modified.',
      details: integrityErrors.slice(0, 12),
    };
  }

  return { valid: true, payload };
}
