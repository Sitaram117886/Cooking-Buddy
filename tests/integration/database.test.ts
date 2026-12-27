// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConstraintViolationError,
  createCollectionsRepository,
  createCookingHistoryRepository,
  createCookingSessionsRepository,
  createDatabase,
  createFavouritesRepository,
  createMealPlannerRepository,
  createMetadataRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  createSessionNotesRepository,
  createSettingsRepository,
  CrossTabChangeNotifier,
  DATABASE_SCHEMA_VERSION,
  DatabaseError,
  initializeDatabase,
  normalizeDatabaseError,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  SessionOwnershipLostError,
  StorageQuotaError,
  ValidationError,
  type BroadcastChannelLike,
  type CookingBuddyDatabase,
  type CookingSessionRecipeSnapshot,
  type DatabaseChangeEvent,
} from '@/database';

const T0 = '2026-12-11T10:00:00.000Z';
const T1 = '2026-12-11T10:15:00.000Z';
const T2 = '2026-12-11T10:30:00.000Z';
const T_EXPIRED = '2027-01-15T10:00:00.000Z';

function buildSampleSnapshot(
  recipeId: string = 'cb-in-00001',
  catalogueVersion: string = '1.0.0',
): CookingSessionRecipeSnapshot {
  return {
    snapshotVersion: 1,
    catalogueVersion,
    recipeId,
    name: 'Masala Karela Recipe',
    description: null,
    cuisineDisplay: 'Indian',
    courseDisplay: 'Side Dish',
    baseServings: 6,
    selectedServings: 4,
    ingredients: [
      {
        position: 1,
        ingredientId: 'ing-bitter-gourd',
        displayName: 'Bitter Gourd',
        originalText: '6 Karela - deseeded',
        quantity: 6,
        quantityMax: null,
        unit: null,
        unitNormalized: null,
        quantityType: 'exact',
        prepNote: 'deseeded',
        role: 'essential',
      },
    ],
    allergenInfo: {
      verifiedAllergenIds: [],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
      canGuaranteeAllergySafety: false,
    },
    sourceInstructions: {
      rawOriginal: 'Slice karela and cook with spices.',
      rawTranslated: 'Slice karela and cook with spices.',
    },
    steps: [
      {
        stepId: 'step-1',
        order: 1,
        text: 'Slice karela and cook with spices.',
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
  };
}

describe('Database Layer Integration (all 16 tables, integrity, recovery, concurrency)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;
  let favouritesRepo: ReturnType<typeof createFavouritesRepository>;
  let collectionsRepo: ReturnType<typeof createCollectionsRepository>;
  let personalNotesRepo: ReturnType<typeof createPersonalNotesRepository>;
  let personalRatingsRepo: ReturnType<typeof createPersonalRatingsRepository>;
  let cookingSessionsRepo: ReturnType<typeof createCookingSessionsRepository>;
  let cookingHistoryRepo: ReturnType<typeof createCookingHistoryRepository>;
  let sessionNotesRepo: ReturnType<typeof createSessionNotesRepository>;
  let mealPlannerRepo: ReturnType<typeof createMealPlannerRepository>;
  let settingsRepo: ReturnType<typeof createSettingsRepository>;
  let metadataRepo: ReturnType<typeof createMetadataRepository>;

  beforeEach(async () => {
    db = createDatabase(`CookingBuddyInt_${Date.now()}_${Math.random()}`);
    notifier = new CrossTabChangeNotifier({ tabId: 'tab_test' });
    await initializeDatabase(db, {
      now: T0,
      initialBrowserNotificationPermission: 'default',
    });
    favouritesRepo = createFavouritesRepository(db, notifier);
    collectionsRepo = createCollectionsRepository(db, notifier);
    personalNotesRepo = createPersonalNotesRepository(db, notifier);
    personalRatingsRepo = createPersonalRatingsRepository(db, notifier);
    cookingSessionsRepo = createCookingSessionsRepository(db, notifier);
    cookingHistoryRepo = createCookingHistoryRepository(db, notifier);
    sessionNotesRepo = createSessionNotesRepository(db, notifier);
    mealPlannerRepo = createMealPlannerRepository(db, notifier);
    settingsRepo = createSettingsRepository(db, notifier);
    metadataRepo = createMetadataRepository(db, notifier);
  });

  afterEach(async () => {
    notifier.close();
    db.close();
    await db.delete();
  });

  it('enforces one favourite per recipe and restores soft-deleted record on re-favourite', async () => {
    const fav = await favouritesRepo.addFavourite('cb-in-00001', { now: T0 });
    expect(fav.revision).toBe(1);

    // Re-adding active favourite is idempotent and keeps 1 record
    const same = await favouritesRepo.addFavourite('cb-in-00001', { now: T1 });
    expect(same.revision).toBe(1);
    expect(await db.favourites.count()).toBe(1);

    // Stale revision rejected on removal
    await expect(favouritesRepo.removeFavourite('cb-in-00001', 99)).rejects.toThrow(
      RevisionConflictError,
    );

    const removed = await favouritesRepo.removeFavourite('cb-in-00001', 1, { now: T1 });
    expect(removed.record.deletedAt).toBe(T1);
    expect(await favouritesRepo.getByRecipeId('cb-in-00001')).toBeUndefined();
    expect(await metadataRepo.listRecentlyDeleted()).toHaveLength(1);

    // Re-favouriting within 30d restores existing row and removes recentlyDeleted entry
    const restored = await favouritesRepo.addFavourite('cb-in-00001', { now: T2 });
    expect(restored.deletedAt).toBeNull();
    expect(restored.revision).toBe(3);
    expect(await db.favourites.count()).toBe(1);
    expect(await metadataRepo.listRecentlyDeleted()).toHaveLength(0);
  });

  it('enforces collections, Blob covers, active-pair uniqueness, cascading delete, and partial restore conflicts', async () => {
    const coverBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' });
    const col1 = await collectionsRepo.createCollection(
      {
        name: 'Quick Dinners',
        description: 'Under 30 min',
        coverType: 'custom',
        customCover: coverBlob,
      },
      { now: T0 },
    );
    // Duplicate collection names are explicitly allowed (§12.1)
    const col2 = await collectionsRepo.createCollection({ name: 'Quick Dinners' }, { now: T0 });
    expect(col2.collectionId).not.toBe(col1.collectionId);

    const fetched = await collectionsRepo.getById(col1.collectionId);
    expect(fetched?.customCover).toBeInstanceOf(Blob);
    expect(fetched?.customCover?.size).toBe(4);

    // Add recipes and prevent duplicate active (collectionId, recipeId) pair
    const link1 = await collectionsRepo.addRecipeToCollection(col1.collectionId, 'cb-in-00001', {
      now: T0,
    });
    const link2 = await collectionsRepo.addRecipeToCollection(col1.collectionId, 'cb-in-00002', {
      now: T0,
    });
    await expect(
      collectionsRepo.addRecipeToCollection(col1.collectionId, 'cb-in-00001'),
    ).rejects.toThrow(ConstraintViolationError);

    // Soft-delete collection atomically cascades to both memberships
    const deleted = await collectionsRepo.softDeleteCollection(col1.collectionId, 1, { now: T1 });
    expect(deleted.dependentDeletedRecordIds).toHaveLength(2);
    expect(await collectionsRepo.listRecipesInCollection(col1.collectionId)).toHaveLength(0);

    // Adding a recipe to a deleted collection must fail
    await expect(
      collectionsRepo.addRecipeToCollection(col1.collectionId, 'cb-in-00003'),
    ).rejects.toThrow(ConstraintViolationError);

    // D15: Dependent cannot be restored independently while parent collection is still deleted
    const orphanAttempt = await metadataRepo.restoreRecentlyDeleted(
      deleted.dependentDeletedRecordIds[0]!,
      { now: T2 },
    );
    expect(orphanAttempt.restored).toHaveLength(0);
    expect(orphanAttempt.skippedDependents).toHaveLength(1);
    expect(orphanAttempt.skippedDependents[0]?.reason).toContain('Parent record');

    // Simulate a conflict on link1 during parent restoration by inserting a newer active duplicate
    // after parent restore would encounter it: here we test conflict when restoring a removed link
    const fullRestore = await metadataRepo.restoreRecentlyDeleted(deleted.deletedRecordId, {
      now: T2,
    });
    expect(fullRestore.restored).toHaveLength(3);
    expect(fullRestore.skippedDependents).toHaveLength(0);
    expect(await collectionsRepo.listRecipesInCollection(col1.collectionId)).toHaveLength(2);

    // Test partial recovery conflict on an individual link whose pair was re-added
    const restoredLinks = await collectionsRepo.listRecipesInCollection(col1.collectionId);
    const firstLink = restoredLinks.find((l) => l.id === link1.id)!;
    const removedLink = await collectionsRepo.removeRecipeFromCollection(
      firstLink.id,
      firstLink.revision,
      { now: T2 },
    );
    // Re-add same recipe to collection (creates a new active pair)
    await collectionsRepo.addRecipeToCollection(col1.collectionId, 'cb-in-00001', { now: T2 });
    // Attempting to restore old soft-deleted pair must skip with conflict reason without deleting active pair
    const conflictRestore = await metadataRepo.restoreRecentlyDeleted(removedLink.deletedRecordId, {
      now: T2,
    });
    expect(conflictRestore.restored).toHaveLength(0);
    expect(conflictRestore.skippedDependents).toHaveLength(1);
    expect(conflictRestore.skippedDependents[0]?.reason).toContain('already exists');
    expect(await collectionsRepo.listRecipesInCollection(col1.collectionId)).toHaveLength(2);
    expect(link2.recipeId).toBe('cb-in-00002');
  });

  it('enforces personalNotes revisions and personalRatings single-active-rating uniqueness', async () => {
    const n1 = await personalNotesRepo.createNote('cb-in-00001', 'Add extra ginger.', { now: T0 });
    const n2 = await personalNotesRepo.createNote('cb-in-00001', 'Roast cumin longer.', {
      now: T1,
    });
    expect(await personalNotesRepo.listByRecipeId('cb-in-00001')).toHaveLength(2);

    const edited = await personalNotesRepo.updateNote(n1.noteId, 1, 'Add extra fresh ginger.', {
      now: T2,
    });
    expect(edited.createdAt).toBe(T0);
    expect(edited.updatedAt).toBe(T2);
    expect(edited.revision).toBe(2);

    await expect(personalNotesRepo.updateNote(n1.noteId, 1, 'Stale edit')).rejects.toThrow(
      RevisionConflictError,
    );

    const rating = await personalRatingsRepo.setRating('cb-in-00001', 4, { now: T0 });
    expect(rating.rating).toBe(4);
    expect(rating.revision).toBe(1);

    // Trying to set rating again without expectedRevision violates single-active-rating rule
    await expect(personalRatingsRepo.setRating('cb-in-00001', 5)).rejects.toThrow(
      ConstraintViolationError,
    );

    // Stale revision rejected
    await expect(
      personalRatingsRepo.setRating('cb-in-00001', 5, { expectedRevision: 99 }),
    ).rejects.toThrow(RevisionConflictError);

    const updatedRating = await personalRatingsRepo.setRating('cb-in-00001', 5, {
      expectedRevision: 1,
      now: T1,
    });
    expect(updatedRating.rating).toBe(5);
    expect(updatedRating.revision).toBe(2);
    expect(n2.noteId).toBeTruthy();
  });

  it('enforces cookingSessions uniqueness, D14 snapshot immutability, atomic completion + rollback, and D01/D15 session-note recovery', async () => {
    const snapshot = buildSampleSnapshot('cb-in-00001', '1.0.0');
    const session = await cookingSessionsRepo.startSession(
      { recipeId: 'cb-in-00001', servings: 4, recipeSnapshot: snapshot },
      { now: T0 },
    );
    expect(session.revision).toBe(1);
    expect(session.recipeSnapshot.catalogueVersion).toBe('1.0.0');

    // Mutating caller's snapshot object after session start must NOT alter stored snapshot (D14)
    snapshot.name = 'Mutated After Start';
    snapshot.catalogueVersion = '2.0.0';
    const storedAfterMutation = await cookingSessionsRepo.getById(session.sessionId);
    expect(storedAfterMutation?.recipeSnapshot.name).toBe('Masala Karela Recipe');
    expect(storedAfterMutation?.recipeSnapshot.catalogueVersion).toBe('1.0.0');

    // Second Active session for the same recipe must be rejected (§12.1)
    await expect(
      cookingSessionsRepo.startSession({
        recipeId: 'cb-in-00001',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00001', '2.0.0'),
      }),
    ).rejects.toThrow(ConstraintViolationError);

    // Attach a session note (separate from personalNotes)
    const snote = await sessionNotesRepo.createNote(
      { sessionId: session.sessionId, content: 'Used less oil this time.' },
      { now: T1 },
    );
    expect(snote.historyId).toBeNull();

    // Autosave increments revision and preserves immutable snapshot
    const saved = await cookingSessionsRepo.autosaveSession(
      session.sessionId,
      1,
      {
        activeDurationSeconds: 600,
        taskStates: {
          'task-1': {
            taskId: 'task-1',
            status: 'Completed',
            completedAt: T1,
            skippedAt: null,
          },
        },
      },
      { now: T1 },
    );
    expect(saved.revision).toBe(2);
    expect(saved.recipeSnapshot.catalogueVersion).toBe('1.0.0');

    // Stale autosave rejected
    await expect(
      cookingSessionsRepo.autosaveSession(session.sessionId, 1, { activeDurationSeconds: 700 }),
    ).rejects.toThrow(RevisionConflictError);

    // Transaction rollback test: invalid personalRating during completeSession must roll back everything
    await expect(
      cookingSessionsRepo.completeSession(session.sessionId, 2, {
        activeDurationSeconds: 900,
        personalRating: 9,
      }),
    ).rejects.toThrow(ValidationError);
    expect((await cookingSessionsRepo.getById(session.sessionId))?.status).toBe('Active');
    expect(await cookingHistoryRepo.listActiveNewestFirst()).toHaveLength(0);

    // Mid-transaction failure rollback: simulate cookingHistory.add throwing after cookingSessions.put
    const addSpy = vi
      .spyOn(db.cookingHistory, 'add')
      .mockRejectedValueOnce(new Error('Simulated DB write failure'));
    await expect(
      cookingSessionsRepo.completeSession(session.sessionId, 2, {
        activeDurationSeconds: 900,
        personalRating: 5,
      }),
    ).rejects.toThrow('Simulated DB write failure');
    addSpy.mockRestore();
    // Entire transaction rolled back: session is STILL Active at revision 2 and 0 history records exist
    const afterRollback = await cookingSessionsRepo.getById(session.sessionId);
    expect(afterRollback?.status).toBe('Active');
    expect(afterRollback?.revision).toBe(2);
    expect(await db.cookingHistory.count()).toBe(0);

    // Real atomic completion creates exactly one history record and links sessionNote
    const completed = await cookingSessionsRepo.completeSession(
      session.sessionId,
      2,
      { activeDurationSeconds: 900, personalRating: 5 },
      { now: T2 },
    );
    expect(completed.session.status).toBe('Completed');
    expect(completed.history.sessionId).toBe(session.sessionId);
    expect(completed.history.personalRating).toBe(5);
    const linkedNotes = await sessionNotesRepo.listByHistoryId(completed.history.historyId);
    expect(linkedNotes).toHaveLength(1);

    // Second completion of same session must fail
    await expect(
      cookingSessionsRepo.completeSession(session.sessionId, 3, { activeDurationSeconds: 950 }),
    ).rejects.toThrow(ConstraintViolationError);

    // New session on same recipe using newer catalogue v2.0.0 is allowed after completion,
    // and first session keeps its original v1.0.0 snapshot
    const session2 = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00001',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00001', '2.0.0'),
      },
      { now: T2 },
    );
    expect(session2.recipeSnapshot.catalogueVersion).toBe('2.0.0');
    expect(
      (await cookingSessionsRepo.getById(session.sessionId))?.recipeSnapshot.catalogueVersion,
    ).toBe('1.0.0');

    // D01 + D15: soft-deleting unfinished session2 cascades to its sessionNotes without touching completed history
    const snote2 = await sessionNotesRepo.createNote(
      { sessionId: session2.sessionId, content: 'Paused halfway.' },
      { now: T2 },
    );
    const delSess = await cookingSessionsRepo.softDeleteSession(session2.sessionId, 1, {
      now: T2,
    });
    expect(delSess.record.deletedAt).toBe(T2);
    expect(delSess.dependentDeletedRecordIds).toHaveLength(1);
    expect(await sessionNotesRepo.listBySessionId(session2.sessionId)).toHaveLength(0);
    expect(await cookingHistoryRepo.listActiveNewestFirst()).toHaveLength(1);

    // Restoring session2 restores its sessionNote together
    const restoredSess = await metadataRepo.restoreRecentlyDeleted(delSess.deletedRecordId, {
      now: T2,
    });
    expect(restoredSess.restored).toHaveLength(2);
    expect(await sessionNotesRepo.listBySessionId(session2.sessionId)).toHaveLength(1);
    expect(snote2.noteId).toBeTruthy();

    // Deleting history entry soft-deletes linked sessionNotes while retaining cookingSessions & personalNotes
    const pnote = await personalNotesRepo.createNote('cb-in-00001', 'Family favourite.', {
      now: T2,
    });
    const delHist = await cookingHistoryRepo.softDeleteHistoryEntry(
      completed.history.historyId,
      1,
      { now: T2 },
    );
    expect(delHist.dependentDeletedRecordIds).toHaveLength(1);
    expect(await cookingSessionsRepo.getById(session.sessionId)).toBeDefined();
    expect(await personalNotesRepo.listByRecipeId('cb-in-00001')).toHaveLength(1);
    expect(pnote.noteId).toBeTruthy();
  });

  it('enforces meal planner XOR, D09 custom meal duplicates, atomic reorder, clearPlanner, and customMeal cascade', async () => {
    const cm1 = await mealPlannerRepo.createCustomMeal({ name: 'Homemade Salad' }, { now: T0 });
    // Duplicate custom meal names allowed (D09)
    const cm2 = await mealPlannerRepo.createCustomMeal({ name: 'Homemade Salad' }, { now: T0 });
    expect(cm2.customMealId).not.toBe(cm1.customMealId);

    const e1 = await mealPlannerRepo.addEntry(
      { day: 'monday', mealSlot: 'lunch', recipeId: 'cb-in-00001', servings: 2 },
      { now: T0 },
    );
    const e2 = await mealPlannerRepo.addEntry(
      { day: 'monday', mealSlot: 'lunch', customMealId: cm1.customMealId },
      { now: T0 },
    );
    const e3 = await mealPlannerRepo.addEntry(
      { day: 'monday', mealSlot: 'lunch', customMealId: cm2.customMealId },
      { now: T0 },
    );
    expect([e1.position, e2.position, e3.position]).toEqual([0, 1, 2]);

    // Duplicate official recipe in same day+slot rejected (§12.1)
    await expect(
      mealPlannerRepo.addEntry({ day: 'monday', mealSlot: 'lunch', recipeId: 'cb-in-00001' }),
    ).rejects.toThrow(ConstraintViolationError);

    // Duplicate same customMealId in same day+slot rejected (D09)
    await expect(
      mealPlannerRepo.addEntry({
        day: 'monday',
        mealSlot: 'lunch',
        customMealId: cm1.customMealId,
      }),
    ).rejects.toThrow(ConstraintViolationError);

    // Same customMealId allowed in a different slot or day (D09)
    const e4 = await mealPlannerRepo.addEntry(
      { day: 'tuesday', mealSlot: 'dinner', customMealId: cm1.customMealId },
      { now: T0 },
    );
    expect(e4.day).toBe('tuesday');

    // Atomic reorder rolls back completely on stale revision in one item
    await expect(
      mealPlannerRepo.reorderSlot('monday', 'lunch', [
        { entryId: e3.entryId, expectedRevision: 1 },
        { entryId: e1.entryId, expectedRevision: 99 },
        { entryId: e2.entryId, expectedRevision: 1 },
      ]),
    ).rejects.toThrow(RevisionConflictError);
    const afterFailedReorder = await mealPlannerRepo.listEntriesForSlot('monday', 'lunch');
    expect(afterFailedReorder.map((e) => e.entryId)).toEqual([e1.entryId, e2.entryId, e3.entryId]);

    // Successful atomic reorder updates all positions together
    const reordered = await mealPlannerRepo.reorderSlot(
      'monday',
      'lunch',
      [
        { entryId: e3.entryId, expectedRevision: 1 },
        { entryId: e1.entryId, expectedRevision: 1 },
        { entryId: e2.entryId, expectedRevision: 1 },
      ],
      { now: T1 },
    );
    expect(reordered.map((e) => e.entryId)).toEqual([e3.entryId, e1.entryId, e2.entryId]);
    expect(reordered.map((e) => e.position)).toEqual([0, 1, 2]);

    // Soft-deleting customMeal cascades to its scheduled planner entries (both monday & tuesday)
    const delMeal = await mealPlannerRepo.softDeleteCustomMeal(cm1.customMealId, 1, { now: T1 });
    expect(delMeal.dependentDeletedRecordIds).toHaveLength(2);
    expect(await mealPlannerRepo.listEntriesForSlot('tuesday', 'dinner')).toHaveLength(0);

    // Restore customMeal restores both entries together
    const restoredMeal = await metadataRepo.restoreRecentlyDeleted(delMeal.deletedRecordId, {
      now: T2,
    });
    expect(restoredMeal.restored).toHaveLength(3);

    // Clear planner soft-deletes all active entries while retaining customMeals definitions (§13.2)
    const cleared = await mealPlannerRepo.clearPlanner({ now: T2 });
    expect(cleared.clearedCount).toBe(4);
    expect(await mealPlannerRepo.listAllActiveEntries()).toHaveLength(0);
    expect(await mealPlannerRepo.listActiveCustomMeals()).toHaveLength(2);
  });

  it('enforces D02 dislikes separation, D10 separate notification permission, backupMetadata, D15 30-day expiry, and quota error preservation', async () => {
    // D02: canonical + manual dislikes kept separate from allergyPreferences
    const prefs = await settingsRepo.getPreferences();
    const updatedPrefs = await settingsRepo.updatePreferences(
      prefs.revision,
      {
        preferredCuisines: ['Indian'],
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
            kind: 'manual',
            ingredientId: null,
            displayName: 'Raw Jackfruit',
            normalizedKey: 'raw jackfruit',
          },
        ],
      },
      { now: T1 },
    );
    expect(updatedPrefs.dislikedIngredients).toHaveLength(2);
    expect(updatedPrefs.dislikedIngredients[1]?.ingredientId).toBeNull();
    expect(await settingsRepo.listActiveAllergies()).toHaveLength(0);

    const allergy = await settingsRepo.addAllergy(
      { allergenId: 'alg-peanuts', severity: 'severe', notes: 'Avoid completely' },
      { now: T1 },
    );
    await expect(settingsRepo.addAllergy({ allergenId: 'alg-peanuts' })).rejects.toThrow(
      ConstraintViolationError,
    );
    expect(allergy.allergenId).toBe('alg-peanuts');

    // D10: timer notification settings + separate browser permission metadata
    const notif = await settingsRepo.getNotificationSettings();
    const updatedNotif = await settingsRepo.updateNotificationSettings(
      notif.revision,
      { selectedSound: 'gentle_chime', volume: 65, snoozeDurationSeconds: 120 },
      { now: T1 },
    );
    expect(updatedNotif.selectedSound).toBe('gentle_chime');
    expect(updatedNotif.volume).toBe(65);
    expect(updatedNotif.revision).toBe(2);

    await settingsRepo.setBrowserNotificationPermission('granted', { now: T1 });
    expect(await settingsRepo.getBrowserNotificationPermission()).toBe('granted');

    // Backup metadata tracks export metadata without storing backup bytes
    const bkp = await metadataRepo.recordBackupMetadata(
      {
        fileName: 'cooking-buddy-backup-2026-12-11.json',
        schemaVersion: DATABASE_SCHEMA_VERSION,
        appVersion: '0.1.0',
        recordCounts: { favourites: 0, personalNotes: 0 },
        backupSizeBytes: 2048,
      },
      { now: T1 },
    );
    expect(bkp.backupSizeBytes).toBe(2048);
    expect((await metadataRepo.getDatabaseMetadata('last_backup_at'))?.value).toBe(T1);

    // D15: Parent expiry permanently deletes parent + dependents even when dependent expiresAt is later,
    // without touching unrelated active records
    const col = await collectionsRepo.createCollection({ name: 'Expiring Group' }, { now: T0 });
    await collectionsRepo.addRecipeToCollection(col.collectionId, 'cb-in-00001', { now: T0 });
    const keepFav = await favouritesRepo.addFavourite('cb-in-99999', { now: T0 });

    const delCol = await collectionsRepo.softDeleteCollection(col.collectionId, 1, { now: T0 });
    // Artificially push dependent's expiresAt further into the future to prove parent expiry cascades
    const depId = delCol.dependentDeletedRecordIds[0]!;
    await db.recentlyDeleted.update(depId, { expiresAt: '2027-06-01T00:00:00.000Z' });

    const purgeRes = await metadataRepo.purgeExpiredRecentlyDeleted({ now: T_EXPIRED });
    expect(purgeRes.purgedDeletedRecordIds).toContain(delCol.deletedRecordId);
    expect(purgeRes.purgedDeletedRecordIds).toContain(depId);
    expect(await db.collections.get(col.collectionId)).toBeUndefined();
    expect(await db.collectionRecipes.where('collectionId').equals(col.collectionId).count()).toBe(
      0,
    );
    // Unrelated active record (even for a non-existent/removed catalogue recipe ID) remains preserved
    expect(await favouritesRepo.getByRecipeId(keepFav.recipeId)).toBeDefined();

    // IndexedDB QuotaExceededError surfaces StorageQuotaError and preserves existing saved data
    const quotaSpy = vi
      .spyOn(db.personalNotes, 'add')
      .mockRejectedValueOnce(new DOMException('Quota exceeded', 'QuotaExceededError'));
    await expect(personalNotesRepo.createNote('cb-in-00001', 'Large note')).rejects.toThrow(
      StorageQuotaError,
    );
    quotaSpy.mockRestore();
    expect(await favouritesRepo.getByRecipeId('cb-in-99999')).toBeDefined();
  });

  it('rejects soft-deleting Completed sessions while preserving session, history, and linked notes, and enforces pause/resume concurrency', async () => {
    const s1 = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00010',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00010', '1.0.0'),
      },
      { now: T0 },
    );
    await sessionNotesRepo.createNote(
      { sessionId: s1.sessionId, content: 'Simmered gently.' },
      { now: T0 },
    );

    // Pause s1, start a second session s2 on the same recipe, pause s2 as well (multiple Paused allowed per §12.1)
    const s1Paused = await cookingSessionsRepo.autosaveSession(
      s1.sessionId,
      1,
      { status: 'Paused', pausedAt: T1, activeDurationSeconds: 120 },
      { now: T1 },
    );
    expect(s1Paused.status).toBe('Paused');

    const s2 = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00010',
        servings: 4,
        recipeSnapshot: buildSampleSnapshot('cb-in-00010', '1.0.0'),
      },
      { now: T1 },
    );
    // Resuming s1 while s2 is Active on the same recipe must be blocked
    await expect(
      cookingSessionsRepo.autosaveSession(s1.sessionId, s1Paused.revision, {
        status: 'Active',
        pausedAt: null,
      }),
    ).rejects.toThrow(ConstraintViolationError);

    // Pause s2 (now 2 Paused sessions exist for the same recipe), then resume s1 cleanly
    const s2Paused = await cookingSessionsRepo.autosaveSession(
      s2.sessionId,
      1,
      { status: 'Paused', pausedAt: T1 },
      { now: T1 },
    );
    expect(s2Paused.status).toBe('Paused');

    const s1Resumed = await cookingSessionsRepo.autosaveSession(
      s1.sessionId,
      s1Paused.revision,
      { status: 'Active', pausedAt: null },
      { now: T2 },
    );
    expect(s1Resumed.status).toBe('Active');

    // Negative activeDurationSeconds rejected consistently by autosaveSession
    await expect(
      cookingSessionsRepo.autosaveSession(s1.sessionId, s1Resumed.revision, {
        activeDurationSeconds: -5,
      }),
    ).rejects.toThrow(ValidationError);

    // Complete s1, then verify softDeleteSession is rejected on Completed sessions (§13.2)
    const completed = await cookingSessionsRepo.completeSession(
      s1.sessionId,
      s1Resumed.revision,
      { activeDurationSeconds: 300, personalRating: 4 },
      { now: T2 },
    );
    await expect(
      cookingSessionsRepo.softDeleteSession(s1.sessionId, completed.session.revision),
    ).rejects.toThrow(ConstraintViolationError);

    // Completed session, history entry, and linked session note all remain intact
    expect((await cookingSessionsRepo.getById(s1.sessionId))?.status).toBe('Completed');
    expect(await cookingHistoryRepo.getById(completed.history.historyId)).toBeDefined();
    expect(await sessionNotesRepo.listByHistoryId(completed.history.historyId)).toHaveLength(1);
  });

  it('supports atomic clearPlanner group restoration (full, mixed conflict partial restore, repeat, and invalid group)', async () => {
    const cm = await mealPlannerRepo.createCustomMeal({ name: 'Poha Bowl' }, { now: T0 });
    await mealPlannerRepo.addEntry(
      { day: 'monday', mealSlot: 'breakfast', recipeId: 'cb-in-00001', servings: 2 },
      { now: T0 },
    );
    await mealPlannerRepo.addEntry(
      { day: 'tuesday', mealSlot: 'lunch', customMealId: cm.customMealId },
      { now: T0 },
    );
    await mealPlannerRepo.addEntry(
      { day: 'wednesday', mealSlot: 'dinner', recipeId: 'cb-in-00002', servings: 3 },
      { now: T0 },
    );

    // Complete group restoration
    const cleared1 = await mealPlannerRepo.clearPlanner({ now: T1 });
    expect(cleared1.clearedCount).toBe(3);
    const fullGroupRestore = await mealPlannerRepo.restoreClearedPlanner(cleared1.groupId, {
      now: T1,
    });
    expect(fullGroupRestore.restored).toHaveLength(3);
    expect(fullGroupRestore.skippedDependents).toHaveLength(0);
    expect(await mealPlannerRepo.listAllActiveEntries()).toHaveLength(3);

    // Repeated restoration of the same already-restored group throws RecordNotFoundError
    await expect(mealPlannerRepo.restoreClearedPlanner(cleared1.groupId)).rejects.toThrow(
      RecordNotFoundError,
    );
    // Invalid groupId throws RecordNotFoundError
    await expect(metadataRepo.restoreRecentlyDeletedGroup('grp_nonexistent')).rejects.toThrow(
      RecordNotFoundError,
    );

    // Mixed valid + conflicting group restoration: clear planner, re-add cb-in-00001 on monday breakfast,
    // then restore cleared group -> tuesday & wednesday restore, monday breakfast skips with conflict
    const cleared2 = await mealPlannerRepo.clearPlanner({ now: T2 });
    await mealPlannerRepo.addEntry(
      { day: 'monday', mealSlot: 'breakfast', recipeId: 'cb-in-00001', servings: 4 },
      { now: T2 },
    );
    const partialGroupRestore = await mealPlannerRepo.restoreClearedPlanner(cleared2.groupId, {
      now: T2,
    });
    expect(partialGroupRestore.restored).toHaveLength(2);
    expect(partialGroupRestore.skippedDependents).toHaveLength(1);
    expect(partialGroupRestore.skippedDependents[0]?.reason).toContain('Duplicate meal plan entry');
    // Valid restored entries + newly added entry all preserved (total 3 active entries)
    expect(await mealPlannerRepo.listAllActiveEntries()).toHaveLength(3);
  });

  it('covers updateCollection, personal note/rating/session note/allergy/customMeal/planner edge cases and stale singletons', async () => {
    // updateCollection: rename, auto <-> custom Blob switch, stale revision
    const col = await collectionsRepo.createCollection({ name: 'Snacks' }, { now: T0 });
    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const colWithCover = await collectionsRepo.updateCollection(
      col.collectionId,
      1,
      { name: 'Evening Snacks', coverType: 'custom', customCover: pngBlob },
      { now: T1 },
    );
    expect(colWithCover.name).toBe('Evening Snacks');
    expect(colWithCover.customCover).toBeInstanceOf(Blob);
    expect(colWithCover.revision).toBe(2);

    await expect(
      collectionsRepo.updateCollection(col.collectionId, 1, { name: 'Stale Rename' }),
    ).rejects.toThrow(RevisionConflictError);

    const colAuto = await collectionsRepo.updateCollection(
      col.collectionId,
      2,
      { coverType: 'auto' },
      { now: T2 },
    );
    expect(colAuto.coverType).toBe('auto');
    expect(colAuto.customCover).toBeNull();

    // Personal note soft-delete, restore, and double-restore guard
    const pnote = await personalNotesRepo.createNote('cb-in-00005', 'Use cast iron pan.', {
      now: T0,
    });
    const delPnote = await personalNotesRepo.softDeleteNote(pnote.noteId, 1, { now: T1 });
    expect(await personalNotesRepo.listByRecipeId('cb-in-00005')).toHaveLength(0);
    const resPnote = await metadataRepo.restoreRecentlyDeleted(delPnote.deletedRecordId, {
      now: T2,
    });
    expect(resPnote.restored).toHaveLength(1);
    expect(await personalNotesRepo.listByRecipeId('cb-in-00005')).toHaveLength(1);
    await expect(metadataRepo.restoreRecentlyDeleted(delPnote.deletedRecordId)).rejects.toThrow(
      RecordNotFoundError,
    );

    // Personal rating soft-delete and restore conflict when a newer active rating exists
    const r1 = await personalRatingsRepo.setRating('cb-in-00005', 3, { now: T0 });
    const delR1 = await personalRatingsRepo.softDeleteRating(r1.ratingId, 1, { now: T1 });
    await personalRatingsRepo.setRating('cb-in-00005', 5, { now: T1 });
    const r1Conflict = await metadataRepo.restoreRecentlyDeleted(delR1.deletedRecordId, {
      now: T2,
    });
    expect(r1Conflict.restored).toHaveLength(0);
    expect(r1Conflict.skippedDependents[0]?.reason).toContain('active personal rating');

    // Session note direct update, stale revision, and soft-delete
    const sess = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00005',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00005', '1.0.0'),
      },
      { now: T0 },
    );
    const sn = await sessionNotesRepo.createNote(
      { sessionId: sess.sessionId, content: 'Initial note' },
      { now: T0 },
    );
    const snUpdated = await sessionNotesRepo.updateNote(sn.noteId, 1, 'Edited note', { now: T1 });
    expect(snUpdated.revision).toBe(2);
    await expect(sessionNotesRepo.updateNote(sn.noteId, 1, 'Stale')).rejects.toThrow(
      RevisionConflictError,
    );
    await sessionNotesRepo.softDeleteNote(sn.noteId, 2, { now: T2 });
    expect(await sessionNotesRepo.listBySessionId(sess.sessionId)).toHaveLength(0);

    // Meal planner updateEntry into conflicting slot, removeEntry retaining customMeal, updateCustomMeal + stale rev
    const cm = await mealPlannerRepo.createCustomMeal({ name: 'Fruit Bowl' }, { now: T0 });
    const cmUpdated = await mealPlannerRepo.updateCustomMeal(
      cm.customMealId,
      1,
      { name: 'Seasonal Fruit Bowl' },
      { now: T1 },
    );
    expect(cmUpdated.revision).toBe(2);
    await expect(
      mealPlannerRepo.updateCustomMeal(cm.customMealId, 1, { name: 'Stale' }),
    ).rejects.toThrow(RevisionConflictError);

    await mealPlannerRepo.addEntry(
      { day: 'thursday', mealSlot: 'breakfast', customMealId: cm.customMealId },
      { now: T1 },
    );
    const friEntry = await mealPlannerRepo.addEntry(
      { day: 'friday', mealSlot: 'breakfast', customMealId: cm.customMealId },
      { now: T1 },
    );
    // Moving friday entry to thursday breakfast conflicts with existing active entry
    await expect(
      mealPlannerRepo.updateEntry(friEntry.entryId, 1, { day: 'thursday', mealSlot: 'breakfast' }),
    ).rejects.toThrow(ConstraintViolationError);

    // Removing planner entry retains customMeal definition (§13.2)
    await mealPlannerRepo.removeEntry(friEntry.entryId, 1, { now: T2 });
    expect(await mealPlannerRepo.getCustomMealById(cm.customMealId)).toBeDefined();

    // Allergy update, soft-delete, and restore conflict
    const alg = await settingsRepo.addAllergy(
      { allergenId: 'alg-dairy', severity: 'mild' },
      { now: T0 },
    );
    const algUpdated = await settingsRepo.updateAllergy(
      alg.allergyId,
      1,
      { severity: 'severe', notes: 'No ghee' },
      { now: T1 },
    );
    expect(algUpdated.severity).toBe('severe');
    const delAlg = await settingsRepo.softDeleteAllergy(alg.allergyId, 2, { now: T1 });
    await settingsRepo.addAllergy({ allergenId: 'alg-dairy', severity: 'moderate' }, { now: T2 });
    const algConflict = await metadataRepo.restoreRecentlyDeleted(delAlg.deletedRecordId, {
      now: T2,
    });
    expect(algConflict.restored).toHaveLength(0);
    expect(algConflict.skippedDependents[0]?.reason).toContain('active allergy preference');

    // Stale singleton preferences and notificationSettings updates rejected
    const p = await settingsRepo.getPreferences();
    await settingsRepo.updatePreferences(p.revision, { defaultServings: 4 }, { now: T1 });
    await expect(
      settingsRepo.updatePreferences(p.revision, { defaultServings: 6 }),
    ).rejects.toThrow(RevisionConflictError);

    const n = await settingsRepo.getNotificationSettings();
    await settingsRepo.updateNotificationSettings(n.revision, { volume: 50 }, { now: T1 });
    await expect(
      settingsRepo.updateNotificationSettings(n.revision, { volume: 30 }),
    ).rejects.toThrow(RevisionConflictError);
  });

  it('verifies dependent post-commit notifications, zero notifications on rollback, bounded batch expiry, and active-row safety', async () => {
    // Wire an in-memory BroadcastChannel to observe cross-tab events from a remote tab
    const listeners = new Set<(event: MessageEvent<unknown>) => void>();
    const channelFactory = (): BroadcastChannelLike => {
      const local = new Set<(event: MessageEvent<unknown>) => void>();
      return {
        postMessage(msg) {
          const evt = { data: structuredClone(msg) } as MessageEvent<unknown>;
          for (const fn of listeners) {
            if (!local.has(fn)) fn(evt);
          }
        },
        addEventListener(_type, fn) {
          local.add(fn);
          listeners.add(fn);
        },
        removeEventListener(_type, fn) {
          local.delete(fn);
          listeners.delete(fn);
        },
        close() {
          for (const fn of local) listeners.delete(fn);
          local.clear();
        },
      };
    };

    const senderNotifier = new CrossTabChangeNotifier({ tabId: 'tab_writer', channelFactory });
    const observerNotifier = new CrossTabChangeNotifier({ tabId: 'tab_reader', channelFactory });
    const received: DatabaseChangeEvent[] = [];
    observerNotifier.subscribe((evt) => received.push(evt));

    const trackedCollections = createCollectionsRepository(db, senderNotifier);
    const trackedSessions = createCookingSessionsRepository(db, senderNotifier);

    const col = await trackedCollections.createCollection({ name: 'Festive' }, { now: T0 });
    await trackedCollections.addRecipeToCollection(col.collectionId, 'cb-in-00001', { now: T0 });
    received.length = 0;

    // Cascaded soft-delete notifies BOTH parent (collections) and dependent (collectionRecipes) post-commit
    await trackedCollections.softDeleteCollection(col.collectionId, 1, { now: T1 });
    expect(received.map((e) => e.table)).toEqual(['collections', 'collectionRecipes']);

    // Rolled-back transaction emits ZERO BroadcastChannel notifications
    const sess = await trackedSessions.startSession(
      {
        recipeId: 'cb-in-00020',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00020', '1.0.0'),
      },
      { now: T0 },
    );
    received.length = 0;
    const addSpy = vi
      .spyOn(db.cookingHistory, 'add')
      .mockRejectedValueOnce(new Error('Simulated failure'));
    await expect(
      trackedSessions.completeSession(sess.sessionId, 1, { activeDurationSeconds: 60 }),
    ).rejects.toThrow('Simulated failure');
    addSpy.mockRestore();
    expect(received).toHaveLength(0);

    senderNotifier.close();
    observerNotifier.close();

    // Bounded batchSize expiry cleanup + never deletes an already-restored active record
    const f1 = await favouritesRepo.addFavourite('cb-in-00101', { now: T0 });
    const f2 = await favouritesRepo.addFavourite('cb-in-00102', { now: T0 });
    const f3 = await favouritesRepo.addFavourite('cb-in-00103', { now: T0 });
    await favouritesRepo.removeFavourite(f1.recipeId, 1, { now: T0 });
    await favouritesRepo.removeFavourite(f2.recipeId, 1, { now: T0 });
    const delF3 = await favouritesRepo.removeFavourite(f3.recipeId, 1, { now: T0 });

    // Restore f3 directly in table while leaving a stale expired recentlyDeleted entry to verify active-row guard
    await db.favourites.update(f3.recipeId, { deletedAt: null, revision: 3 });

    // First bounded batch (batchSize: 1) purges only 1 expired entry
    const batch1 = await metadataRepo.purgeExpiredRecentlyDeleted({
      now: T_EXPIRED,
      batchSize: 1,
    });
    expect(batch1.purgedDeletedRecordIds).toHaveLength(1);

    // Remaining cleanup purges remaining expired records, cleans up stale delF3 metadata,
    // and preserves the active f3 favourite row untouched
    await metadataRepo.purgeExpiredRecentlyDeleted({ now: T_EXPIRED });
    expect(await db.recentlyDeleted.get(delF3.deletedRecordId)).toBeUndefined();
    expect(await favouritesRepo.getByRecipeId(f3.recipeId)).toBeDefined();
  });

  it('lists active collection memberships by recipeId and selects deterministic resumable cooking sessions', async () => {
    const c1 = await collectionsRepo.createCollection({ name: 'Weeknight' }, { now: T0 });
    const c2 = await collectionsRepo.createCollection({ name: 'Sunday Feast' }, { now: T1 });
    const m1 = await collectionsRepo.addRecipeToCollection(c1.collectionId, 'cb-in-00050', {
      now: T0,
    });
    await collectionsRepo.addRecipeToCollection(c2.collectionId, 'cb-in-00050', { now: T1 });
    expect(await collectionsRepo.listMembershipsByRecipeId('cb-in-00050')).toHaveLength(2);

    await collectionsRepo.removeRecipeFromCollection(m1.id, 1, { now: T2 });
    const remaining = await collectionsRepo.listMembershipsByRecipeId('cb-in-00050');
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.collectionId).toBe(c2.collectionId);

    // Deterministic active/paused cooking session selection: Active beats Paused, newer Paused beats older Paused
    const sPausedOlder = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00050',
        servings: 4,
        recipeSnapshot: buildSampleSnapshot('cb-in-00050', '1.0.0'),
      },
      { now: T0 },
    );
    await cookingSessionsRepo.autosaveSession(
      sPausedOlder.sessionId,
      1,
      { status: 'Paused', pausedAt: T0 },
      { now: T0 },
    );

    const sPausedNewer = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00050',
        servings: 6,
        recipeSnapshot: buildSampleSnapshot('cb-in-00050', '1.0.0'),
      },
      { now: T1 },
    );
    await cookingSessionsRepo.autosaveSession(
      sPausedNewer.sessionId,
      1,
      { status: 'Paused', pausedAt: T1 },
      { now: T1 },
    );

    const sActive = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00050',
        servings: 8,
        recipeSnapshot: buildSampleSnapshot('cb-in-00050', '1.0.0'),
      },
      { now: T0 },
    );

    const ordered = await cookingSessionsRepo.listActiveOrPausedByRecipeId('cb-in-00050');
    expect(ordered.map((s) => s.sessionId)).toEqual([
      sActive.sessionId,
      sPausedNewer.sessionId,
      sPausedOlder.sessionId,
    ]);

    // getResumableSession validation (S6-D10)
    expect((await cookingSessionsRepo.getResumableSession('', 'cb-in-00050')).status).toBe(
      'invalid_or_unavailable',
    );
    expect(
      (await cookingSessionsRepo.getResumableSession('sess_missing', 'cb-in-00050')).status,
    ).toBe('invalid_or_unavailable');
    const mismatch = await cookingSessionsRepo.getResumableSession(
      sActive.sessionId,
      'cb-in-99999',
    );
    expect(mismatch).toEqual({ status: 'invalid_or_unavailable', reason: 'recipe_mismatch' });

    const validResume = await cookingSessionsRepo.getResumableSession(
      sPausedNewer.sessionId,
      'cb-in-00050',
    );
    expect(validResume.status).toBe('valid');

    await cookingSessionsRepo.completeSession(
      sActive.sessionId,
      1,
      { activeDurationSeconds: 120 },
      { now: T2 },
    );
    const completedCheck = await cookingSessionsRepo.getResumableSession(
      sActive.sessionId,
      'cb-in-00050',
    );
    expect(completedCheck).toEqual({ status: 'invalid_or_unavailable', reason: 'not_resumable' });
  });

  it('Stage 8 batch helpers, S8-D7 favourite sorting, stale Undo conflicts, and history/note preservation', async () => {
    // 1. S8-D7: Favourites sort by updatedAt desc; re-favouriting restores existing row, preserves createdAt, moves to top
    const fav1 = await favouritesRepo.addFavourite('cb-in-00101', { now: T0 });
    await favouritesRepo.addFavourite('cb-in-00102', { now: T1 });
    expect((await favouritesRepo.listActive()).map((f) => f.recipeId)).toEqual([
      'cb-in-00102',
      'cb-in-00101',
    ]);
    await favouritesRepo.removeFavourite('cb-in-00101', fav1.revision, { now: T1 });
    const restoredFav1 = await favouritesRepo.addFavourite('cb-in-00101', { now: T2 });
    expect(restoredFav1.createdAt).toBe(T0);
    expect(restoredFav1.updatedAt).toBe(T2);
    expect((await favouritesRepo.listActive()).map((f) => f.recipeId)).toEqual([
      'cb-in-00101',
      'cb-in-00102',
    ]);

    // 2. personalRatingsRepository.listAllActive(): active only, updatedAt desc, deterministic
    const r1 = await personalRatingsRepo.setRating('cb-in-00101', 4, { now: T0 });
    const r2 = await personalRatingsRepo.setRating('cb-in-00102', 5, { now: T1 });
    await personalRatingsRepo.setRating('cb-in-00101', 3, {
      expectedRevision: r1.revision,
      now: T2,
    });
    const delR2 = await personalRatingsRepo.softDeleteRating(r2.ratingId, r2.revision, { now: T2 });
    const activeRatings = await personalRatingsRepo.listAllActive();
    expect(activeRatings).toHaveLength(1);
    expect(activeRatings[0]?.recipeId).toBe('cb-in-00101');
    expect(activeRatings[0]?.rating).toBe(3);

    // Re-rating cb-in-00102 then attempting stale Undo on delR2 skips cleanly without creating duplicate active rating
    await personalRatingsRepo.setRating('cb-in-00102', 2, { now: T2 });
    const staleRatingUndo = await restoreRecentlyDeletedRecord(db, delR2.deletedRecordId, {
      now: T2,
    });
    expect(staleRatingUndo.restored).toHaveLength(0);
    expect(staleRatingUndo.skippedDependents).toHaveLength(1);
    expect((await personalRatingsRepo.listAllActive()).map((r) => r.recipeId)).toEqual([
      'cb-in-00101',
      'cb-in-00102',
    ]);

    // 3. collectionsRepository.listAllActiveMemberships(): active only, addedAt asc + stale Undo conflict on re-add
    const c1 = await collectionsRepo.createCollection({ name: 'Same Name' }, { now: T0 });
    const c2 = await collectionsRepo.createCollection({ name: 'Same Name' }, { now: T1 });
    expect(c1.collectionId).not.toBe(c2.collectionId);
    const m1 = await collectionsRepo.addRecipeToCollection(c1.collectionId, 'cb-in-00101', {
      now: T1,
    });
    const m2 = await collectionsRepo.addRecipeToCollection(c2.collectionId, 'cb-in-00102', {
      now: T0,
    });
    expect((await collectionsRepo.listAllActiveMemberships()).map((m) => m.id)).toEqual([
      m2.id,
      m1.id,
    ]);
    const removedM1 = await collectionsRepo.removeRecipeFromCollection(m1.id, m1.revision, {
      now: T2,
    });
    await collectionsRepo.addRecipeToCollection(c1.collectionId, 'cb-in-00101', { now: T2 });
    const staleMemberUndo = await restoreRecentlyDeletedRecord(db, removedM1.deletedRecordId, {
      now: T2,
    });
    expect(staleMemberUndo.restored).toHaveLength(0);
    expect(staleMemberUndo.skippedDependents).toHaveLength(1);

    // 4. sessionNotesRepository.listAllActiveLinkedToHistory(): excludes unlinked active-session notes & soft-deleted notes
    const activeSess = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00101',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00101', '1.0.0'),
      },
      { now: T0 },
    );
    await sessionNotesRepo.createNote(
      { sessionId: activeSess.sessionId, content: 'Unlinked in-progress note' },
      { now: T0 },
    );
    const doneSess = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00102',
        servings: 4,
        recipeSnapshot: buildSampleSnapshot('cb-in-00102', '1.0.0'),
      },
      { now: T0 },
    );
    const linkedNote = await sessionNotesRepo.createNote(
      { sessionId: doneSess.sessionId, content: 'Linked completed note' },
      { now: T0 },
    );
    const { history } = await cookingSessionsRepo.completeSession(
      doneSess.sessionId,
      doneSess.revision,
      { activeDurationSeconds: 900, personalRating: 5 },
      { now: T1 },
    );
    const historyNotes = await sessionNotesRepo.listAllActiveLinkedToHistory();
    expect(historyNotes).toHaveLength(1);
    expect(historyNotes[0]?.noteId).toBe(linkedNote.noteId);
    expect(historyNotes[0]?.historyId).toBe(history.historyId);

    // Deleting history entry cascades to linked session note, preserves personalNotes/personalRatings/cookingSessions, and Undo restores both
    const pNote = await personalNotesRepo.createNote('cb-in-00102', 'Recipe-wide note', {
      now: T1,
    });
    const delHist = await cookingHistoryRepo.softDeleteHistoryEntry(
      history.historyId,
      history.revision,
      { now: T2 },
    );
    expect(await sessionNotesRepo.listAllActiveLinkedToHistory()).toHaveLength(0);
    expect(await personalNotesRepo.listByRecipeId('cb-in-00102')).toHaveLength(1);
    expect(await personalRatingsRepo.getActiveByRecipeId('cb-in-00102')).toBeDefined();
    expect(await cookingSessionsRepo.getById(doneSess.sessionId)).toBeDefined();

    const restoredHist = await restoreRecentlyDeletedRecord(db, delHist.deletedRecordId, {
      now: T2,
    });
    expect(restoredHist.restored).toHaveLength(2);
    expect(await sessionNotesRepo.listAllActiveLinkedToHistory()).toHaveLength(1);
    expect((await personalNotesRepo.listByRecipeId('cb-in-00102'))[0]?.noteId).toBe(pNote.noteId);
  });

  it('Stage 9 S9-D1 defaultServings=1, permanent delete with D15 parent-dependent cascade, and full resetAllPersonalData', async () => {
    // 1. S9-D1: Fresh initialization uses defaultServings = 1
    const initialPrefs = await settingsRepo.getPreferences();
    expect(initialPrefs.defaultServings).toBe(1);

    // 2. Permanent delete of a deleted collection cascades atomically to its deleted membership without touching active rows
    const activeCol = await collectionsRepo.createCollection({ name: 'Keep Me' }, { now: T0 });
    const delCol = await collectionsRepo.createCollection({ name: 'Purge Me' }, { now: T0 });
    const delMember = await collectionsRepo.addRecipeToCollection(
      delCol.collectionId,
      'cb-in-00201',
      { now: T0 },
    );
    const softDel = await collectionsRepo.softDeleteCollection(
      delCol.collectionId,
      delCol.revision,
      { now: T1 },
    );

    const purged = await metadataRepo.permanentlyDeleteRecentlyDeleted(softDel.deletedRecordId);
    expect(purged.purgedDeletedRecordIds).toHaveLength(2);
    expect(await db.collections.get(delCol.collectionId)).toBeUndefined();
    expect(await db.collectionRecipes.get(delMember.id)).toBeUndefined();
    expect(await collectionsRepo.getById(activeCol.collectionId)).toBeDefined();

    // 3. Permanent group deletion for clearPlanner() removes all cleared planner rows cleanly
    await mealPlannerRepo.addEntry(
      { day: 'monday', mealSlot: 'breakfast', recipeId: 'cb-in-00201', servings: 2 },
      { now: T1 },
    );
    await mealPlannerRepo.addEntry(
      { day: 'tuesday', mealSlot: 'dinner', recipeId: 'cb-in-00202', servings: 3 },
      { now: T1 },
    );
    const cleared = await mealPlannerRepo.clearPlanner({ now: T2 });
    const purgedGroup = await metadataRepo.permanentlyDeleteRecentlyDeletedGroup(cleared.groupId);
    expect(purgedGroup.purgedDeletedRecordIds).toHaveLength(2);
    expect(await db.mealPlanEntries.toArray()).toHaveLength(0);

    // 4. Full Reset All Data clears personal records and re-initializes defaultServings = 1 (S9-D1)
    await settingsRepo.updatePreferences(
      initialPrefs.revision,
      { defaultServings: 6 },
      { now: T1 },
    );
    await favouritesRepo.addFavourite('cb-in-00201', { now: T1 });
    await metadataRepo.resetAllPersonalData({ now: T2 });

    expect(await favouritesRepo.listActive()).toHaveLength(0);
    expect(await collectionsRepo.listActive()).toHaveLength(0);
    expect(await metadataRepo.listRecentlyDeleted()).toHaveLength(0);
    const resetPrefs = await settingsRepo.getPreferences();
    expect(resetPrefs.defaultServings).toBe(1);
    expect(resetPrefs.spiceLevel).toBe('medium');
    expect(resetPrefs.measurementSystem).toBe('metric');
    const resetNotif = await settingsRepo.getNotificationSettings();
    expect(resetNotif.selectedSound).toBe('classic_bell');
    expect(resetNotif.snoozeDurationSeconds).toBe(60);
  });

  it('enforces Stage 7 snapshot step validation, atomic pauseActiveAndStartSession, and D12 persistence-boundary fencing tokens', async () => {
    const dupStepsSnap = buildSampleSnapshot('cb-in-00060', '1.1.0');
    dupStepsSnap.steps = [
      {
        stepId: 'step-1',
        order: 1,
        text: 'Step A',
        durationSeconds: null,
        durationSource: 'unspecified',
      },
      {
        stepId: 'step-1',
        order: 2,
        text: 'Step B',
        durationSeconds: null,
        durationSource: 'unspecified',
      },
    ];
    await expect(
      cookingSessionsRepo.startSession(
        { recipeId: 'cb-in-00060', servings: 2, recipeSnapshot: dupStepsSnap },
        { now: T0 },
      ),
    ).rejects.toThrow(ValidationError);

    const first = await cookingSessionsRepo.startSession(
      {
        recipeId: 'cb-in-00060',
        servings: 2,
        recipeSnapshot: buildSampleSnapshot('cb-in-00060', '1.1.0'),
        timerStates: {
          'tmr-1': {
            timerId: 'tmr-1',
            taskId: 'step-1',
            label: 'Simmer gravy',
            totalDurationSeconds: 180,
            remainingSeconds: 120,
            status: 'Running',
            lastSavedAt: T0,
            snoozeCount: 0,
          },
        },
      },
      { now: T0 },
    );
    const { pausedSessions, createdSession } = await cookingSessionsRepo.pauseActiveAndStartSession(
      {
        recipeId: 'cb-in-00060',
        servings: 4,
        recipeSnapshot: buildSampleSnapshot('cb-in-00060', '1.1.0'),
      },
      { now: T1 },
    );
    expect(pausedSessions).toHaveLength(1);
    expect(pausedSessions[0]?.sessionId).toBe(first.sessionId);
    expect(pausedSessions[0]?.status).toBe('Paused');
    expect(pausedSessions[0]?.timerStates['tmr-1']?.status).toBe('Paused');
    expect(createdSession.status).toBe('Active');
    expect(createdSession.servings).toBe(4);

    const claimA = await cookingSessionsRepo.claimSessionOwnership({
      sessionId: createdSession.sessionId,
      ownerTabId: 'tab-A',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: T1,
    });
    expect(claimA.acquired).toBe(true);
    if (!claimA.acquired) throw new Error('expected claimA');
    expect(claimA.ownership.fencingToken).toBe(1);

    const claimBFresh = await cookingSessionsRepo.claimSessionOwnership({
      sessionId: createdSession.sessionId,
      ownerTabId: 'tab-B',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: '2026-12-11T10:15:05.000Z',
    });
    expect(claimBFresh.acquired).toBe(false);

    const claimBExpired = await cookingSessionsRepo.claimSessionOwnership({
      sessionId: createdSession.sessionId,
      ownerTabId: 'tab-B',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: '2026-12-11T10:15:20.000Z',
    });
    expect(claimBExpired.acquired).toBe(true);
    if (!claimBExpired.acquired) throw new Error('expected claimBExpired');
    expect(claimBExpired.ownership.fencingToken).toBe(2);

    await expect(
      cookingSessionsRepo.autosaveSession(
        createdSession.sessionId,
        createdSession.revision,
        { servings: 6 },
        { now: T2, expectedOwner: { ownerTabId: 'tab-A', fencingToken: 1 } },
      ),
    ).rejects.toThrow(SessionOwnershipLostError);

    await expect(
      sessionNotesRepo.createNote(
        { sessionId: createdSession.sessionId, content: 'Stale tab note' },
        { now: T2, expectedOwner: { ownerTabId: 'tab-A', fencingToken: 1 } },
      ),
    ).rejects.toThrow(SessionOwnershipLostError);

    await expect(
      cookingSessionsRepo.completeSession(
        createdSession.sessionId,
        createdSession.revision,
        { activeDurationSeconds: 60 },
        { now: T2, expectedOwner: { ownerTabId: 'tab-A', fencingToken: 1 } },
      ),
    ).rejects.toThrow(SessionOwnershipLostError);

    const untouched = await cookingSessionsRepo.getById(createdSession.sessionId);
    expect(untouched?.servings).toBe(4);
    expect(untouched?.status).toBe('Active');
    expect(await sessionNotesRepo.listBySessionId(createdSession.sessionId)).toHaveLength(0);

    const savedByB = await cookingSessionsRepo.autosaveSession(
      createdSession.sessionId,
      createdSession.revision,
      { servings: 5 },
      { now: T2, expectedOwner: { ownerTabId: 'tab-B', fencingToken: 2 } },
    );
    expect(savedByB.servings).toBe(5);
    await sessionNotesRepo.createNote(
      { sessionId: createdSession.sessionId, content: 'Owner B note' },
      { now: T2, expectedOwner: { ownerTabId: 'tab-B', fencingToken: 2 } },
    );
    const completed = await cookingSessionsRepo.completeSession(
      createdSession.sessionId,
      savedByB.revision,
      { activeDurationSeconds: 90, personalRating: 5 },
      { now: T2, expectedOwner: { ownerTabId: 'tab-B', fencingToken: 2 } },
    );
    expect(completed.session.status).toBe('Completed');
    expect(completed.history.personalRating).toBe(5);
    const ownerAfterComplete = await cookingSessionsRepo.getSessionOwnership(
      createdSession.sessionId,
    );
    expect(ownerAfterComplete?.releasedAt).toBe(T2);
  });

  it('normalizes WebKit ephemeral/Private Browsing IndexedDB Blob errors into clear user-facing guidance', () => {
    const wrapped = {
      name: 'UnknownError',
      inner: {
        name: 'UnknownError',
        message: 'Error preparing Blob/File data to be stored in object store',
      },
    };
    const normalized = normalizeDatabaseError(wrapped);
    expect(normalized).toBeInstanceOf(DatabaseError);
    expect(normalized.message).toMatch(/Private Browsing mode does not support/i);
  });
});
