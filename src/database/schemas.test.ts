// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { normalizeDatabaseError, StorageQuotaError, ValidationError } from './errors';
import {
  browserNotificationPermissionSchema,
  collectionRecordSchema,
  cookingSessionRecipeSnapshotSchema,
  coverBlobSchema,
  dislikedIngredientEntrySchema,
  mealPlanEntryRecordSchema,
  notificationSettingsRecordSchema,
  personalNoteRecordSchema,
  personalRatingRecordSchema,
  personalRecipeRecordSchema,
  preferencesRecordSchema,
  recentlyDeletedRecordSchema,
  shoppingListItemRecordSchema,
  shoppingListRecordSchema,
  softDeletableTableNameSchema,
  TEXT_LIMITS,
  validateOrThrow,
} from './schemas';
import { NOTIFICATION_SETTINGS_SINGLETON_ID, PREFERENCES_SINGLETON_ID } from './types';

const NOW = '2026-12-11T10:00:00.000Z';
const LATER = '2027-01-10T10:00:00.000Z';

describe('database Zod validation schemas', () => {
  it('enforces personal rating bounds (1-5 integer)', () => {
    expect(() =>
      validateOrThrow(
        personalRatingRecordSchema,
        {
          ratingId: 'rate_1',
          recipeId: 'cb-in-00001',
          rating: 0,
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'rating',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        personalRatingRecordSchema,
        {
          ratingId: 'rate_1',
          recipeId: 'cb-in-00001',
          rating: 6,
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'rating',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        personalRatingRecordSchema,
        {
          ratingId: 'rate_1',
          recipeId: 'cb-in-00001',
          rating: 3.5,
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'rating',
      ),
    ).toThrow(ValidationError);

    const valid = validateOrThrow(
      personalRatingRecordSchema,
      {
        ratingId: 'rate_1',
        recipeId: 'cb-in-00001',
        rating: 5,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        revision: 1,
      },
      'rating',
    );
    expect(valid.rating).toBe(5);
  });

  it('enforces meal plan entry XOR between recipeId and customMealId', () => {
    const base = {
      entryId: 'mpe_1',
      day: 'monday',
      mealSlot: 'dinner',
      servings: 2,
      position: 0,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
      revision: 1,
    };

    expect(() =>
      validateOrThrow(
        mealPlanEntryRecordSchema,
        { ...base, recipeId: 'cb-in-00001', customMealId: 'cmeal_1' },
        'mealPlanEntry',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        mealPlanEntryRecordSchema,
        { ...base, recipeId: null, customMealId: null },
        'mealPlanEntry',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        mealPlanEntryRecordSchema,
        { ...base, day: 'funday', recipeId: 'cb-in-00001', customMealId: null },
        'mealPlanEntry',
      ),
    ).toThrow(ValidationError);

    const valid = validateOrThrow(
      mealPlanEntryRecordSchema,
      { ...base, recipeId: 'cb-in-00001', customMealId: null },
      'mealPlanEntry',
    );
    expect(valid.recipeId).toBe('cb-in-00001');
  });

  it('enforces D02 discriminated disliked ingredient rules', () => {
    const canonical = validateOrThrow(
      dislikedIngredientEntrySchema,
      {
        id: 'dis_1',
        kind: 'canonical',
        ingredientId: 'ing-bitter-gourd',
        displayName: 'Bitter Gourd',
        normalizedKey: 'bitter gourd',
      },
      'disliked',
    );
    expect(canonical.kind).toBe('canonical');

    const manual = validateOrThrow(
      dislikedIngredientEntrySchema,
      {
        id: 'dis_2',
        kind: 'manual',
        ingredientId: null,
        displayName: 'Raw Papaya',
        normalizedKey: 'raw papaya',
      },
      'disliked',
    );
    expect(manual.ingredientId).toBeNull();

    expect(() =>
      validateOrThrow(
        dislikedIngredientEntrySchema,
        {
          id: 'dis_3',
          kind: 'canonical',
          ingredientId: null,
          displayName: 'Bitter Gourd',
          normalizedKey: 'bitter gourd',
        },
        'disliked',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        dislikedIngredientEntrySchema,
        {
          id: 'dis_4',
          kind: 'manual',
          ingredientId: 'ing-bitter-gourd',
          displayName: 'Bitter Gourd',
          normalizedKey: 'bitter gourd',
        },
        'disliked',
      ),
    ).toThrow(ValidationError);
  });

  it('validates D10 timer-only notification settings and separate permission enum', () => {
    const valid = validateOrThrow(
      notificationSettingsRecordSchema,
      {
        settingsId: NOTIFICATION_SETTINGS_SINGLETON_ID,
        timerSoundEnabled: true,
        visualAlertsEnabled: true,
        selectedSound: 'classic_bell',
        volume: 80,
        repeatUntilAcknowledged: true,
        snoozeDurationSeconds: 60,
        createdAt: NOW,
        updatedAt: NOW,
        revision: 1,
      },
      'notificationSettings',
    );
    expect(valid.selectedSound).toBe('classic_bell');

    expect(() =>
      validateOrThrow(
        notificationSettingsRecordSchema,
        { ...valid, volume: 101 },
        'notificationSettings',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        notificationSettingsRecordSchema,
        { ...valid, selectedSound: 'unknown_chime' },
        'notificationSettings',
      ),
    ).toThrow(ValidationError);

    expect(validateOrThrow(browserNotificationPermissionSchema, 'granted', 'permission')).toBe(
      'granted',
    );
    expect(() =>
      validateOrThrow(browserNotificationPermissionSchema, 'prompt', 'permission'),
    ).toThrow(ValidationError);
  });

  it('validates Blob cover MIME types, size limits, and coverType consistency', () => {
    const validPng = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    expect(validateOrThrow(coverBlobSchema, validPng, 'coverBlob')).toBe(validPng);

    const badSvg = new Blob(['<svg></svg>'], { type: 'image/svg+xml' });
    expect(() => validateOrThrow(coverBlobSchema, badSvg, 'coverBlob')).toThrow(ValidationError);

    const emptyBlob = new Blob([], { type: 'image/png' });
    expect(() => validateOrThrow(coverBlobSchema, emptyBlob, 'coverBlob')).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        collectionRecordSchema,
        {
          collectionId: 'col_1',
          name: 'Weeknight Dinners',
          description: null,
          coverType: 'custom',
          customCover: null,
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'collection',
      ),
    ).toThrow(ValidationError);
  });

  it('enforces D14 snapshot version, allergy safety guardrail, and plain-text limits', () => {
    expect(() =>
      validateOrThrow(
        cookingSessionRecipeSnapshotSchema,
        {
          snapshotVersion: 1,
          catalogueVersion: '1.0.0',
          recipeId: 'cb-in-00001',
          name: 'Masala Karela',
          description: null,
          cuisineDisplay: 'Indian',
          courseDisplay: 'Side Dish',
          baseServings: 4,
          selectedServings: 4,
          ingredients: [
            {
              position: 1,
              ingredientId: 'ing-salt',
              displayName: 'Salt',
              originalText: 'Salt - to taste',
              quantity: null,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'to_taste',
              prepNote: null,
              role: 'essential',
            },
          ],
          allergenInfo: {
            verifiedAllergenIds: [],
            needsReviewAllergenIds: [],
            hasUnresolvedOrAmbiguousIngredients: false,
            canGuaranteeAllergySafety: true,
          },
          sourceInstructions: { rawOriginal: 'Cook.', rawTranslated: 'Cook.' },
          steps: [
            {
              stepId: 'step-1',
              order: 1,
              text: 'Cook.',
              durationSeconds: null,
              durationSource: 'unspecified',
            },
          ],
          tasks: [
            {
              taskId: 'task-1',
              stepId: 'step-1',
              order: 1,
              dependsOn: [],
              durationSeconds: null,
              durationSource: 'unspecified',
            },
          ],
          warnings: [],
          tips: [],
        },
        'snapshot',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        personalNoteRecordSchema,
        {
          noteId: 'pnote_1',
          recipeId: 'cb-in-00001',
          content: 'x'.repeat(TEXT_LIMITS.personalNoteContent + 1),
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'personalNote',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        recentlyDeletedRecordSchema,
        {
          deletedRecordId: 'del_1',
          groupId: 'grp_1',
          parentDeletedRecordId: null,
          originalTable: 'favourites',
          originalRecordId: 'cb-in-00001',
          recordSnapshot: {},
          deletedAt: LATER,
          expiresAt: NOW,
        },
        'recentlyDeleted',
      ),
    ).toThrow(ValidationError);
  });

  it('normalizes QuotaExceededError into user-friendly StorageQuotaError', () => {
    const quotaDomError = new DOMException('Storage quota exceeded', 'QuotaExceededError');
    const normalized = normalizeDatabaseError(quotaDomError);
    expect(normalized).toBeInstanceOf(StorageQuotaError);
    expect(normalized.message).toContain('previously saved data was preserved');
  });

  it('rejects duplicate disliked ingredients (id, canonical ingredientId, manual normalizedKey)', () => {
    const basePrefs = {
      preferenceId: PREFERENCES_SINGLETON_ID,
      preferredCuisines: [],
      spiceLevel: 'medium',
      defaultServings: 2,
      measurementSystem: 'metric',
      preferredDifficulty: 'any',
      cookingTimePreference: 'any',
      createdAt: NOW,
      updatedAt: NOW,
      revision: 1,
    };

    // Duplicate id
    expect(() =>
      validateOrThrow(
        preferencesRecordSchema,
        {
          ...basePrefs,
          dislikedIngredients: [
            {
              id: 'dis_1',
              kind: 'canonical',
              ingredientId: 'ing-bitter-gourd',
              displayName: 'Bitter Gourd',
              normalizedKey: 'bitter gourd',
            },
            {
              id: 'dis_1',
              kind: 'manual',
              ingredientId: null,
              displayName: 'Raw Papaya',
              normalizedKey: 'raw papaya',
            },
          ],
        },
        'preferences',
      ),
    ).toThrow(ValidationError);

    // Duplicate canonical ingredientId
    expect(() =>
      validateOrThrow(
        preferencesRecordSchema,
        {
          ...basePrefs,
          dislikedIngredients: [
            {
              id: 'dis_1',
              kind: 'canonical',
              ingredientId: 'ing-bitter-gourd',
              displayName: 'Bitter Gourd',
              normalizedKey: 'bitter gourd',
            },
            {
              id: 'dis_2',
              kind: 'canonical',
              ingredientId: 'ing-bitter-gourd',
              displayName: 'Karela',
              normalizedKey: 'karela',
            },
          ],
        },
        'preferences',
      ),
    ).toThrow(ValidationError);

    // Duplicate manual normalizedKey (case-insensitive)
    expect(() =>
      validateOrThrow(
        preferencesRecordSchema,
        {
          ...basePrefs,
          dislikedIngredients: [
            {
              id: 'dis_1',
              kind: 'manual',
              ingredientId: null,
              displayName: 'Raw Papaya',
              normalizedKey: 'raw papaya',
            },
            {
              id: 'dis_2',
              kind: 'manual',
              ingredientId: null,
              displayName: 'Raw Papaya ',
              normalizedKey: 'RAW PAPAYA',
            },
          ],
        },
        'preferences',
      ),
    ).toThrow(ValidationError);
  });

  it('restricts recentlyDeleted.originalTable strictly to the 14 soft-deletable tables', () => {
    expect(softDeletableTableNameSchema.options).toHaveLength(14);
    expect(() =>
      validateOrThrow(
        recentlyDeletedRecordSchema,
        {
          deletedRecordId: 'del_bad_1',
          groupId: 'grp_1',
          parentDeletedRecordId: null,
          originalTable: 'preferences',
          originalRecordId: PREFERENCES_SINGLETON_ID,
          recordSnapshot: {},
          deletedAt: NOW,
          expiresAt: LATER,
        },
        'recentlyDeleted',
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateOrThrow(
        recentlyDeletedRecordSchema,
        {
          deletedRecordId: 'del_bad_2',
          groupId: 'grp_1',
          parentDeletedRecordId: null,
          originalTable: 'notificationSettings',
          originalRecordId: NOTIFICATION_SETTINGS_SINGLETON_ID,
          recordSnapshot: {},
          deletedAt: NOW,
          expiresAt: LATER,
        },
        'recentlyDeleted',
      ),
    ).toThrow(ValidationError);
  });

  it('validates shoppingListRecordSchema and shoppingListItemRecordSchema limits (SL-D4, SL-D5)', () => {
    const validList = validateOrThrow(
      shoppingListRecordSchema,
      {
        listId: 'slist_1',
        name: '  Weekly Groceries  ',
        description: null,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        revision: 1,
      },
      'shoppingLists',
    );
    expect(validList.name).toBe('Weekly Groceries');

    expect(() =>
      validateOrThrow(
        shoppingListRecordSchema,
        {
          listId: 'slist_empty',
          name: '   ',
          description: null,
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'shoppingLists',
      ),
    ).toThrow(ValidationError);

    const validItem = validateOrThrow(
      shoppingListItemRecordSchema,
      {
        itemId: 'sitem_1',
        listId: 'slist_1',
        name: 'Fresh Coriander',
        quantity: null,
        isPurchased: false,
        position: 0,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        revision: 1,
      },
      'shoppingListItems',
    );
    expect(validItem.quantity).toBeNull();

    expect(() =>
      validateOrThrow(
        shoppingListItemRecordSchema,
        {
          itemId: 'sitem_long_qty',
          listId: 'slist_1',
          name: 'Rice',
          quantity: 'x'.repeat(61),
          isPurchased: false,
          position: 0,
          createdAt: NOW,
          updatedAt: NOW,
          deletedAt: null,
          revision: 1,
        },
        'shoppingListItems',
      ),
    ).toThrow(ValidationError);
  });

  it('validates personalRecipeRecordSchema bounds, disjoint myrec_ ID prefix, and 14 soft-deletable tables', () => {
    expect(softDeletableTableNameSchema.options).toHaveLength(14);
    expect(softDeletableTableNameSchema.options).toContain('personalRecipes');

    const valid = validateOrThrow(
      personalRecipeRecordSchema,
      {
        recipeId: 'myrec_12345',
        name: '  Masala Chai  ',
        previousName: null,
        description: 'Spiced evening tea',
        prepTimeMins: 5,
        cookTimeMins: 10,
        servings: 2,
        ingredients: [
          { ingredientRowId: 'mring_1', position: 0, name: 'Milk', quantity: '1 cup' },
          { ingredientRowId: 'mring_2', position: 1, name: 'Ginger', quantity: null },
        ],
        steps: [{ stepId: 'mrstp_1', order: 1, text: 'Boil water with ginger and tea leaves.' }],
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        revision: 1,
      },
      'personalRecipes',
    );
    expect(valid.name).toBe('Masala Chai');
    expect(valid.ingredients[1]?.quantity).toBeNull();

    // Non-myrec_ ID must be rejected
    expect(() =>
      validateOrThrow(
        personalRecipeRecordSchema,
        {
          ...valid,
          recipeId: 'cb-in-00001',
        },
        'personalRecipes',
      ),
    ).toThrow(ValidationError);

    // Quantity > 60 chars must be rejected
    expect(() =>
      validateOrThrow(
        personalRecipeRecordSchema,
        {
          ...valid,
          ingredients: [
            { ingredientRowId: 'mring_1', position: 0, name: 'Milk', quantity: 'a'.repeat(61) },
          ],
        },
        'personalRecipes',
      ),
    ).toThrow(ValidationError);

    // Empty steps must be rejected
    expect(() =>
      validateOrThrow(
        personalRecipeRecordSchema,
        {
          ...valid,
          steps: [],
        },
        'personalRecipes',
      ),
    ).toThrow(ValidationError);
  });
});
