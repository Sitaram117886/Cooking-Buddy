import { z } from 'zod';
import { ValidationError } from './errors';
import { NOTIFICATION_SETTINGS_SINGLETON_ID, PREFERENCES_SINGLETON_ID } from './types';

export const TEXT_LIMITS = {
  id: 128,
  collectionName: 100,
  collectionDescription: 500,
  customMealName: 120,
  customMealDescription: 500,
  personalNoteContent: 10_000,
  sessionNoteContent: 10_000,
  allergyNotes: 500,
  dislikedDisplayName: 120,
  shoppingListName: 100,
  shoppingListDescription: 300,
  shoppingListItemName: 120,
  shoppingListItemQuantity: 60,
  personalRecipeName: 120,
  personalRecipeDescription: 500,
  personalRecipeIngredientName: 120,
  personalRecipeIngredientQuantity: 60,
  personalRecipeStepText: 2000,
  maxPersonalRecipeIngredients: 100,
  maxPersonalRecipeSteps: 100,
  maxPersonalRecipeMinutes: 1440,
  fileName: 255,
  maxCoverBlobBytes: 5 * 1024 * 1024,
} as const;

export const ALLOWED_COVER_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const nonEmptyIdSchema = z
  .string()
  .trim()
  .min(1, 'Identifier must not be empty')
  .max(TEXT_LIMITS.id, `Identifier must be at most ${TEXT_LIMITS.id} characters`);

export const isoTimestampSchema = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid ISO timestamp');

export const nullableIsoTimestampSchema = isoTimestampSchema.nullable();

export const revisionSchema = z.number().int().min(1);

export const servingsSchema = z.number().int().min(1).max(100);

export const ratingSchema = z.number().int().min(1).max(5);

export const mealPlanDaySchema = z.enum([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]);

export const mealSlotSchema = z.enum(['breakfast', 'lunch', 'evening_snacks', 'dinner']);

export const cookingSessionStatusSchema = z.enum(['Active', 'Paused', 'Completed', 'Abandoned']);

export const cookingTaskStatusSchema = z.enum([
  'Ready',
  'Waiting',
  'Active',
  'Completed',
  'Skipped',
]);

export const timerRunStatusSchema = z.enum(['Idle', 'Running', 'Paused', 'Expired', 'Dismissed']);

export const collectionCoverTypeSchema = z.enum(['auto', 'custom']);

export const notificationSoundSchema = z.enum(['classic_bell', 'gentle_chime', 'kitchen_buzzer']);

export const browserNotificationPermissionSchema = z.enum([
  'default',
  'granted',
  'denied',
  'unsupported',
]);

export const measurementSystemSchema = z.enum(['metric', 'imperial', 'indian']);

export const spiceLevelSchema = z.enum(['mild', 'medium', 'spicy', 'extra_spicy']);

export const difficultyPreferenceSchema = z.enum(['any', 'Easy', 'Medium', 'Hard']);

export const cookingTimePreferenceSchema = z.enum([
  'any',
  'under_15',
  '15_to_30',
  '30_to_45',
  'over_45',
]);

export const allergySeveritySchema = z.enum(['mild', 'moderate', 'severe']);

export const quantityTypeSchema = z.enum([
  'exact',
  'approximate',
  'range',
  'to_taste',
  'as_required',
  'unspecified',
  'unknown',
]);

export const ingredientRoleSchema = z.enum(['essential', 'optional']);

export const durationSourceSchema = z.enum(['extracted', 'unspecified']);

export const coverBlobSchema = z
  .custom<Blob>((val) => typeof Blob !== 'undefined' && val instanceof Blob, {
    message: 'Custom cover must be a Blob instance',
  })
  .refine((blob) => blob.size > 0, 'Custom cover image must not be empty')
  .refine(
    (blob) => blob.size <= TEXT_LIMITS.maxCoverBlobBytes,
    `Custom cover image must be at most ${TEXT_LIMITS.maxCoverBlobBytes} bytes`,
  )
  .refine(
    (blob) => ALLOWED_COVER_MIME_TYPES.has(blob.type),
    'Custom cover image must be JPEG, PNG, or WebP',
  );

export const dislikedIngredientEntrySchema = z
  .object({
    id: nonEmptyIdSchema,
    kind: z.enum(['canonical', 'manual']),
    ingredientId: nonEmptyIdSchema.nullable(),
    displayName: z.string().trim().min(1).max(TEXT_LIMITS.dislikedDisplayName),
    normalizedKey: z.string().trim().min(1).max(TEXT_LIMITS.dislikedDisplayName),
  })
  .superRefine((entry, ctx) => {
    if (entry.kind === 'canonical' && entry.ingredientId === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['ingredientId'],
        message: 'Canonical disliked ingredient must include an ingredientId',
      });
    }
    if (entry.kind === 'manual' && entry.ingredientId !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['ingredientId'],
        message: 'Manual disliked ingredient must have ingredientId set to null',
      });
    }
  });

export const snapshotIngredientAllergenMatchSchema = z.object({
  allergenId: nonEmptyIdSchema,
  allergenName: z.string().min(1),
  verificationStatus: z.enum(['verified', 'needs_review', 'unverified']),
  basis: z.string().optional(),
  evidenceNote: z.string().optional(),
});

export const snapshotIngredientSchema = z
  .object({
    position: z.number().int().min(1),
    ingredientId: nonEmptyIdSchema.nullable(),
    displayName: z.string().min(1),
    originalText: z.string().min(1),
    quantity: z.number().positive().nullable(),
    quantityMax: z.number().positive().nullable(),
    unit: z.string().min(1).nullable(),
    unitNormalized: z.string().min(1).nullable(),
    quantityType: quantityTypeSchema,
    prepNote: z.string().nullable(),
    role: ingredientRoleSchema,
    categoryId: nonEmptyIdSchema.nullable().optional(),
    normalizedName: z.string().min(1).optional(),
    allergenMatches: z.array(snapshotIngredientAllergenMatchSchema).optional(),
    rawQuantityText: z.string().nullable().optional(),
  })
  .superRefine((ing, ctx) => {
    if (ing.quantity !== null && ing.quantityMax !== null && ing.quantityMax < ing.quantity) {
      ctx.addIssue({
        code: 'custom',
        path: ['quantityMax'],
        message: 'quantityMax must be greater than or equal to quantity',
      });
    }
  });

export const snapshotAllergenInfoSchema = z.object({
  verifiedAllergenIds: z.array(nonEmptyIdSchema),
  needsReviewAllergenIds: z.array(nonEmptyIdSchema),
  hasUnresolvedOrAmbiguousIngredients: z.boolean(),
  canGuaranteeAllergySafety: z.literal(false),
});

export const snapshotStepSchema = z.object({
  stepId: nonEmptyIdSchema,
  order: z.number().int().min(1),
  text: z.string().min(1),
  durationSeconds: z.number().int().positive().nullable(),
  durationSource: durationSourceSchema,
});

export const snapshotTaskSchema = z.object({
  taskId: nonEmptyIdSchema,
  title: z.string().min(1).optional(),
  stepId: nonEmptyIdSchema,
  stepIds: z.array(nonEmptyIdSchema).min(1).optional(),
  order: z.number().int().min(1),
  dependsOn: z.array(nonEmptyIdSchema),
  stopwatchEligible: z.boolean().optional(),
  durationSeconds: z.number().int().positive().nullable(),
  durationSource: durationSourceSchema,
});

export const cookingSessionRecipeSnapshotSchema = z.object({
  snapshotVersion: z.literal(1),
  catalogueVersion: z.string().min(1),
  recipeId: nonEmptyIdSchema,
  name: z.string().min(1),
  originalRecipeName: z.string().min(1).nullable().optional(),
  description: z.string().nullable(),
  cuisineDisplay: z.string().min(1),
  courseDisplay: z.string().min(1),
  baseServings: servingsSchema,
  selectedServings: servingsSchema,
  ingredients: z.array(snapshotIngredientSchema).min(1),
  allergenInfo: snapshotAllergenInfoSchema,
  hasCoconutIngredient: z.boolean().optional(),
  sourceInstructions: z.object({
    rawOriginal: z.string(),
    rawTranslated: z.string().min(1),
  }),
  steps: z.array(snapshotStepSchema).min(1),
  tasks: z.array(snapshotTaskSchema).min(1),
  warnings: z.array(z.string()),
  tips: z.array(z.string()),
});

export const taskStateRecordSchema = z.object({
  taskId: nonEmptyIdSchema,
  status: cookingTaskStatusSchema,
  completedAt: nullableIsoTimestampSchema,
  skippedAt: nullableIsoTimestampSchema,
  startedAt: nullableIsoTimestampSchema.optional(),
  currentInstructionIndex: z.number().int().min(0).optional(),
  stopwatchElapsedSeconds: z.number().int().min(0).optional(),
  stopwatchRunning: z.boolean().optional(),
});

export const sessionLockModeSchema = z.enum(['web_locks', 'storage_lease', 'indexeddb_only']);

export const cookingSessionOwnershipRecordSchema = z.object({
  sessionId: nonEmptyIdSchema,
  ownerTabId: nonEmptyIdSchema,
  fencingToken: z.number().int().min(1),
  acquiredAt: isoTimestampSchema,
  heartbeatAt: isoTimestampSchema,
  leaseExpiresAt: isoTimestampSchema,
  lockMode: sessionLockModeSchema,
  releasedAt: nullableIsoTimestampSchema,
});

export const expectedSessionOwnerSchema = z.object({
  ownerTabId: nonEmptyIdSchema,
  fencingToken: z.number().int().min(1),
});

export const timerStateRecordSchema = z.object({
  timerId: nonEmptyIdSchema,
  taskId: nonEmptyIdSchema,
  label: z.string().trim().min(1).max(80).optional(),
  totalDurationSeconds: z.number().int().positive(),
  remainingSeconds: z.number().int().min(0),
  status: timerRunStatusSchema,
  lastSavedAt: isoTimestampSchema,
  snoozeCount: z.number().int().min(0),
});

export const favouriteRecordSchema = z.object({
  recipeId: nonEmptyIdSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const collectionRecordSchema = z
  .object({
    collectionId: nonEmptyIdSchema,
    name: z.string().trim().min(1).max(TEXT_LIMITS.collectionName),
    description: z.string().trim().max(TEXT_LIMITS.collectionDescription).nullable(),
    coverType: collectionCoverTypeSchema,
    customCover: coverBlobSchema.nullable(),
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
    deletedAt: nullableIsoTimestampSchema,
    revision: revisionSchema,
  })
  .superRefine((col, ctx) => {
    if (col.coverType === 'custom' && col.customCover === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['customCover'],
        message: 'Custom coverType requires a non-null Blob customCover',
      });
    }
    if (col.coverType === 'auto' && col.customCover !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['customCover'],
        message: 'Auto coverType must have customCover set to null',
      });
    }
  });

export const collectionRecipeRecordSchema = z.object({
  id: nonEmptyIdSchema,
  collectionId: nonEmptyIdSchema,
  recipeId: nonEmptyIdSchema,
  addedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const personalNoteRecordSchema = z.object({
  noteId: nonEmptyIdSchema,
  recipeId: nonEmptyIdSchema,
  content: z.string().trim().min(1).max(TEXT_LIMITS.personalNoteContent),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const personalRatingRecordSchema = z.object({
  ratingId: nonEmptyIdSchema,
  recipeId: nonEmptyIdSchema,
  rating: ratingSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const cookingSessionRecordSchema = z.object({
  sessionId: nonEmptyIdSchema,
  recipeId: nonEmptyIdSchema,
  status: cookingSessionStatusSchema,
  servings: servingsSchema,
  startedAt: isoTimestampSchema,
  lastUpdatedAt: isoTimestampSchema,
  pausedAt: nullableIsoTimestampSchema,
  completedAt: nullableIsoTimestampSchema,
  activeDurationSeconds: z.number().int().min(0),
  taskStates: z.record(z.string(), taskStateRecordSchema),
  timerStates: z.record(z.string(), timerStateRecordSchema),
  currentTaskId: nonEmptyIdSchema.nullable(),
  recipeSnapshot: cookingSessionRecipeSnapshotSchema,
  sessionDataVersion: z.literal(1),
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const cookingHistoryRecordSchema = z.object({
  historyId: nonEmptyIdSchema,
  sessionId: nonEmptyIdSchema,
  recipeId: nonEmptyIdSchema,
  recipeNameSnapshot: z.string().trim().min(1).max(200).nullable().optional(),
  completedAt: isoTimestampSchema,
  servings: servingsSchema,
  activeDurationSeconds: z.number().int().min(0),
  personalRating: ratingSchema.nullable(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const sessionNoteRecordSchema = z.object({
  noteId: nonEmptyIdSchema,
  sessionId: nonEmptyIdSchema,
  historyId: nonEmptyIdSchema.nullable(),
  content: z.string().trim().min(1).max(TEXT_LIMITS.sessionNoteContent),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const mealPlanEntryRecordSchema = z
  .object({
    entryId: nonEmptyIdSchema,
    day: mealPlanDaySchema,
    mealSlot: mealSlotSchema,
    recipeId: nonEmptyIdSchema.nullable(),
    customMealId: nonEmptyIdSchema.nullable(),
    servings: servingsSchema.nullable(),
    position: z.number().int().min(0),
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
    deletedAt: nullableIsoTimestampSchema,
    revision: revisionSchema,
  })
  .superRefine((entry, ctx) => {
    const hasRecipe = entry.recipeId !== null;
    const hasCustom = entry.customMealId !== null;
    if (hasRecipe === hasCustom) {
      ctx.addIssue({
        code: 'custom',
        path: ['recipeId'],
        message: 'Meal plan entry must reference exactly one of recipeId or customMealId',
      });
    }
  });

export const customMealRecordSchema = z.object({
  customMealId: nonEmptyIdSchema,
  name: z.string().trim().min(1).max(TEXT_LIMITS.customMealName),
  description: z.string().trim().max(TEXT_LIMITS.customMealDescription).nullable(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const preferencesRecordSchema = z
  .object({
    preferenceId: z.literal(PREFERENCES_SINGLETON_ID),
    preferredCuisines: z.array(z.string().trim().min(1)),
    spiceLevel: spiceLevelSchema,
    defaultServings: servingsSchema,
    measurementSystem: measurementSystemSchema,
    preferredDifficulty: difficultyPreferenceSchema,
    cookingTimePreference: cookingTimePreferenceSchema,
    dislikedIngredients: z.array(dislikedIngredientEntrySchema),
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
    revision: revisionSchema,
  })
  .superRefine((prefs, ctx) => {
    const seenIds = new Set<string>();
    const seenCanonicalIds = new Set<string>();
    const seenManualKeys = new Set<string>();

    prefs.dislikedIngredients.forEach((entry, index) => {
      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['dislikedIngredients', index, 'id'],
          message: `Duplicate disliked ingredient id: ${entry.id}`,
        });
      }
      seenIds.add(entry.id);

      if (entry.kind === 'canonical' && entry.ingredientId !== null) {
        if (seenCanonicalIds.has(entry.ingredientId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['dislikedIngredients', index, 'ingredientId'],
            message: `Duplicate canonical disliked ingredientId: ${entry.ingredientId}`,
          });
        }
        seenCanonicalIds.add(entry.ingredientId);
      }

      if (entry.kind === 'manual') {
        const key = entry.normalizedKey.toLowerCase();
        if (seenManualKeys.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: ['dislikedIngredients', index, 'normalizedKey'],
            message: `Duplicate manual disliked ingredient normalizedKey: ${entry.normalizedKey}`,
          });
        }
        seenManualKeys.add(key);
      }
    });
  });

export const allergyPreferenceRecordSchema = z.object({
  allergyId: nonEmptyIdSchema,
  allergenId: nonEmptyIdSchema,
  severity: allergySeveritySchema.nullable(),
  notes: z.string().trim().max(TEXT_LIMITS.allergyNotes).nullable(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const notificationSettingsRecordSchema = z.object({
  settingsId: z.literal(NOTIFICATION_SETTINGS_SINGLETON_ID),
  timerSoundEnabled: z.boolean(),
  visualAlertsEnabled: z.boolean(),
  selectedSound: notificationSoundSchema,
  volume: z.number().int().min(0).max(100),
  repeatUntilAcknowledged: z.boolean(),
  snoozeDurationSeconds: z.number().int().min(10).max(3600),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  revision: revisionSchema,
});

export const shoppingListRecordSchema = z.object({
  listId: nonEmptyIdSchema,
  name: z
    .string()
    .trim()
    .min(1, 'Shopping list name is required')
    .max(
      TEXT_LIMITS.shoppingListName,
      `Shopping list name must be at most ${TEXT_LIMITS.shoppingListName} characters`,
    ),
  description: z
    .string()
    .trim()
    .max(
      TEXT_LIMITS.shoppingListDescription,
      `Description must be at most ${TEXT_LIMITS.shoppingListDescription} characters`,
    )
    .nullable(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const shoppingListItemRecordSchema = z.object({
  itemId: nonEmptyIdSchema,
  listId: nonEmptyIdSchema,
  name: z
    .string()
    .trim()
    .min(1, 'Item name is required')
    .max(
      TEXT_LIMITS.shoppingListItemName,
      `Item name must be at most ${TEXT_LIMITS.shoppingListItemName} characters`,
    ),
  quantity: z
    .string()
    .trim()
    .max(
      TEXT_LIMITS.shoppingListItemQuantity,
      `Quantity must be at most ${TEXT_LIMITS.shoppingListItemQuantity} characters`,
    )
    .nullable(),
  isPurchased: z.boolean(),
  position: z.number().int().min(0),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const personalRecipeIdSchema = nonEmptyIdSchema.refine(
  (id) => /^myrec_[a-zA-Z0-9_-]+$/.test(id),
  'Personal recipe ID must start with "myrec_"',
);

export const personalRecipeIngredientSchema = z.object({
  ingredientRowId: nonEmptyIdSchema,
  position: z.number().int().min(0),
  name: z
    .string()
    .trim()
    .min(1, 'Ingredient name is required')
    .max(
      TEXT_LIMITS.personalRecipeIngredientName,
      `Ingredient name must be at most ${TEXT_LIMITS.personalRecipeIngredientName} characters`,
    ),
  quantity: z
    .string()
    .trim()
    .max(
      TEXT_LIMITS.personalRecipeIngredientQuantity,
      `Quantity must be at most ${TEXT_LIMITS.personalRecipeIngredientQuantity} characters`,
    )
    .nullable(),
});

export const personalRecipeStepSchema = z.object({
  stepId: nonEmptyIdSchema,
  order: z.number().int().min(1),
  text: z
    .string()
    .trim()
    .min(1, 'Instruction step text is required')
    .max(
      TEXT_LIMITS.personalRecipeStepText,
      `Instruction step must be at most ${TEXT_LIMITS.personalRecipeStepText} characters`,
    ),
});

export const personalRecipeRecordSchema = z.object({
  recipeId: personalRecipeIdSchema,
  name: z
    .string()
    .trim()
    .min(1, 'Recipe name is required')
    .max(
      TEXT_LIMITS.personalRecipeName,
      `Recipe name must be at most ${TEXT_LIMITS.personalRecipeName} characters`,
    ),
  previousName: z.string().trim().min(1).max(TEXT_LIMITS.personalRecipeName).nullable(),
  description: z
    .string()
    .trim()
    .max(
      TEXT_LIMITS.personalRecipeDescription,
      `Description must be at most ${TEXT_LIMITS.personalRecipeDescription} characters`,
    )
    .nullable(),
  prepTimeMins: z.number().int().min(0).max(TEXT_LIMITS.maxPersonalRecipeMinutes),
  cookTimeMins: z.number().int().min(0).max(TEXT_LIMITS.maxPersonalRecipeMinutes),
  servings: servingsSchema,
  ingredients: z
    .array(personalRecipeIngredientSchema)
    .min(1, 'At least one ingredient is required')
    .max(
      TEXT_LIMITS.maxPersonalRecipeIngredients,
      `At most ${TEXT_LIMITS.maxPersonalRecipeIngredients} ingredients are allowed`,
    ),
  steps: z
    .array(personalRecipeStepSchema)
    .min(1, 'At least one cooking instruction is required')
    .max(
      TEXT_LIMITS.maxPersonalRecipeSteps,
      `At most ${TEXT_LIMITS.maxPersonalRecipeSteps} steps are allowed`,
    ),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: nullableIsoTimestampSchema,
  revision: revisionSchema,
});

export const softDeletableTableNameSchema = z.enum([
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
  'allergyPreferences',
  'shoppingLists',
  'shoppingListItems',
  'personalRecipes',
]);

export const revisionedTableNameSchema = z.enum([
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
]);

export const recentlyDeletedRecordSchema = z
  .object({
    deletedRecordId: nonEmptyIdSchema,
    groupId: nonEmptyIdSchema,
    parentDeletedRecordId: nonEmptyIdSchema.nullable(),
    originalTable: softDeletableTableNameSchema,
    originalRecordId: nonEmptyIdSchema,
    recordSnapshot: z.record(z.string(), z.unknown()),
    deletedAt: isoTimestampSchema,
    expiresAt: isoTimestampSchema,
  })
  .superRefine((rec, ctx) => {
    if (Date.parse(rec.expiresAt) <= Date.parse(rec.deletedAt)) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'expiresAt must be later than deletedAt',
      });
    }
  });

export const backupMetadataRecordSchema = z.object({
  backupId: nonEmptyIdSchema,
  fileName: z.string().trim().min(1).max(TEXT_LIMITS.fileName),
  createdAt: isoTimestampSchema,
  schemaVersion: z.number().int().min(1),
  appVersion: z.string().trim().min(1).max(64),
  recordCounts: z.record(z.string(), z.number().int().min(0)),
  backupSizeBytes: z.number().int().min(0),
});

export const databaseMetadataRecordSchema = z.object({
  key: nonEmptyIdSchema,
  value: z.unknown(),
  updatedAt: isoTimestampSchema,
});

export function validateOrThrow<T>(schema: z.ZodType<T>, value: unknown, contextLabel: string): T {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  const issues = result.error.issues.map((issue) => {
    const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
    return `${path}${issue.message}`;
  });
  throw new ValidationError(
    `Validation failed for ${contextLabel}: ${issues.join('; ')}`,
    issues,
    result.error,
  );
}
