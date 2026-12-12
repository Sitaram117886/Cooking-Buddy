// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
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
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import {
  executeStagedBackupImport,
  exportPersonalDataBackup,
  MAX_BACKUP_FILE_BYTES,
  previewBackupImport,
  validateBackupFileMeta,
  validateBackupJsonText,
} from './index';

describe('Stage 9 — D11 Backup Export, Schema Validation & Staged Restore Engine (S9-D3, S9-D4)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;
  let stagingDbName: string;

  beforeEach(async () => {
    db = createDatabase(`cb-bkp-live-${crypto.randomUUID()}`);
    notifier = new CrossTabChangeNotifier({ channelName: `cb-bkp-${crypto.randomUUID()}` });
    stagingDbName = `cb-bkp-staging-${crypto.randomUUID()}`;
    await initializeDatabase(db);
  });

  afterEach(async () => {
    notifier.close();
    db.close();
    await db.delete();
  });

  it('exports personal data excluding custom collection cover Blobs (S9-D4), records metadata without bytes, and validates schema/integrity', async () => {
    const favRepo = createFavouritesRepository(db, notifier);
    const colRepo = createCollectionsRepository(db, notifier);
    const notesRepo = createPersonalNotesRepository(db, notifier);
    const ratingsRepo = createPersonalRatingsRepository(db, notifier);
    const plannerRepo = createMealPlannerRepository(db, notifier);
    const settingsRepo = createSettingsRepository(db, notifier);
    const metaRepo = createMetadataRepository(db, notifier);

    await favRepo.addFavourite('cb-in-00001');
    const customBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const col = await colRepo.createCollection({
      name: 'Festive Sweets',
      coverType: 'custom',
      customCover: customBlob,
    });
    await colRepo.addRecipeToCollection(col.collectionId, 'cb-in-00001');
    await notesRepo.createNote('cb-in-00001', 'Use fresh saffron');
    await ratingsRepo.setRating('cb-in-00001', 5);
    const cm = await plannerRepo.createCustomMeal({ name: 'Homemade Salad' });
    await plannerRepo.addEntry({ day: 'monday', mealSlot: 'lunch', customMealId: cm.customMealId });
    await settingsRepo.addAllergy({ allergenId: 'alg-dairy', severity: 'severe' });

    const exported = await exportPersonalDataBackup(db, {
      catalogueVersion: '1.0.0',
      notifier,
    });

    // S9-D4: Custom cover Blob excluded cleanly (never Base64)
    expect(exported.payload.excludedCustomCoverCount).toBe(1);
    expect(exported.payload.data.collections[0]?.coverType).toBe('auto');
    expect(exported.payload.data.collections[0]?.customCover).toBeNull();
    expect(exported.payload.data.collections[0]?.customCoverExcluded).toBe(true);
    expect(exported.jsonText).not.toContain('data:image/');

    // Backup metadata recorded without file bytes
    const history = await metaRepo.listBackupMetadata();
    expect(history).toHaveLength(1);
    expect(history[0]?.fileName).toBe(exported.fileName);
    expect(history[0]?.backupSizeBytes).toBe(exported.byteSize);

    // Validation accepts clean export
    const valid = validateBackupJsonText(exported.jsonText);
    expect(valid.valid).toBe(true);

    // Rejects malformed JSON, oversize files, wrong schema version, count mismatch, and broken foreign key
    expect(validateBackupFileMeta({ name: 'bad.txt', size: 100, type: 'text/csv' }).valid).toBe(
      false,
    );
    expect(
      validateBackupFileMeta({ name: 'huge.json', size: MAX_BACKUP_FILE_BYTES + 1 }).valid,
    ).toBe(false);
    expect(validateBackupJsonText('{bad json').valid).toBe(false);

    const wrongSchema = JSON.parse(exported.jsonText);
    wrongSchema.schemaVersion = 99;
    expect(validateBackupJsonText(JSON.stringify(wrongSchema)).valid).toBe(false);

    const badCount = JSON.parse(exported.jsonText);
    badCount.recordCounts.favourites = 999;
    expect(validateBackupJsonText(JSON.stringify(badCount)).valid).toBe(false);

    const brokenFk = JSON.parse(exported.jsonText);
    brokenFk.data.collectionRecipes[0].collectionId = 'col_missing';
    expect(validateBackupJsonText(JSON.stringify(brokenFk)).valid).toBe(false);
  });

  it('enforces S9-D3 Merge conflict policy, Replace mode, and preserves live DB intact when staging is interrupted (D11)', async () => {
    const favRepo = createFavouritesRepository(db, notifier);
    const notesRepo = createPersonalNotesRepository(db, notifier);
    const ratingsRepo = createPersonalRatingsRepository(db, notifier);
    const settingsRepo = createSettingsRepository(db, notifier);

    // Seed backup source data
    await favRepo.addFavourite('cb-in-00001');
    await favRepo.addFavourite('cb-in-00002');
    await notesRepo.createNote('cb-in-00001', 'Backup note');
    await ratingsRepo.setRating('cb-in-00001', 5);
    const prefs = await settingsRepo.getPreferences();
    await settingsRepo.updatePreferences(prefs.revision, { defaultServings: 4 });

    const exported = await exportPersonalDataBackup(db, { notifier });
    const parsed = validateBackupJsonText(exported.jsonText);
    expect(parsed.valid).toBe(true);
    if (!parsed.valid) return;

    // Create a second live DB with conflicting local records
    const targetDb = createDatabase(`cb-bkp-target-${crypto.randomUUID()}`);
    await initializeDatabase(targetDb);
    try {
      const targetFav = createFavouritesRepository(targetDb, notifier);
      const targetNotes = createPersonalNotesRepository(targetDb, notifier);
      const targetRatings = createPersonalRatingsRepository(targetDb, notifier);
      const targetSettings = createSettingsRepository(targetDb, notifier);

      await targetFav.addFavourite('cb-in-00001'); // collides with backup
      await targetRatings.setRating('cb-in-00001', 2); // collides on active rating for cb-in-00001
      await targetNotes.createNote('cb-in-00009', 'Local only note');

      // 1. Interruption during staging leaves live DB 100% untouched
      await expect(
        executeStagedBackupImport(targetDb, parsed.payload, 'replace', {
          batchSize: 1,
          stagingDbName,
          notifier,
          onAfterStagingBatch: () => {
            throw new Error('Simulated crash during staging');
          },
        }),
      ).rejects.toThrow('Simulated crash during staging');

      expect((await targetFav.listActive()).map((f) => f.recipeId)).toEqual(['cb-in-00001']);
      expect((await targetRatings.getActiveByRecipeId('cb-in-00001'))?.rating).toBe(2);
      expect((await targetNotes.listAllActive()).map((n) => n.content)).toEqual([
        'Local only note',
      ]);

      // 2. Preview + Merge mode (S9-D3): preserves local rating=2 & local defaultServings=1, skips conflicts, imports cb-in-00002 & Backup note
      const preview = await previewBackupImport(targetDb, parsed.payload);
      expect(preview.mergeTotalSkippedConflicts).toBeGreaterThanOrEqual(4); // fav1, rating1, prefs, notif
      expect(preview.mergeTotalToImport).toBe(2); // fav2 + backup note

      const mergeResult = await executeStagedBackupImport(targetDb, parsed.payload, 'merge', {
        batchSize: 1,
        stagingDbName,
        notifier,
      });
      expect(mergeResult.mode).toBe('merge');
      expect(mergeResult.importedCount).toBe(2);
      expect(mergeResult.skippedConflictCount).toBe(4);
      expect((await targetRatings.getActiveByRecipeId('cb-in-00001'))?.rating).toBe(2);
      expect((await targetSettings.getPreferences()).defaultServings).toBe(1);
      expect((await targetFav.listActive()).map((f) => f.recipeId).sort()).toEqual([
        'cb-in-00001',
        'cb-in-00002',
      ]);
      expect(await targetNotes.listAllActive()).toHaveLength(2);

      // 3. Replace mode: cleanly replaces live data with verified backup (rating=5, defaultServings=4, local-only note removed)
      const replaceResult = await executeStagedBackupImport(targetDb, parsed.payload, 'replace', {
        batchSize: 2,
        stagingDbName,
        notifier,
      });
      expect(replaceResult.mode).toBe('replace');
      expect((await targetRatings.getActiveByRecipeId('cb-in-00001'))?.rating).toBe(5);
      expect((await targetSettings.getPreferences()).defaultServings).toBe(4);
      expect((await targetNotes.listAllActive()).map((n) => n.content)).toEqual(['Backup note']);
    } finally {
      targetDb.close();
      await targetDb.delete();
    }
  });

  it('round-trips Stage 7 active and completed cooking sessions (with S7-D6 snapshot metadata, Active task status, and linked sessionNotes) through D11 export/restore', async () => {
    const sessionsRepo = createCookingSessionsRepository(db, notifier);
    const historyRepo = createCookingHistoryRepository(db, notifier);
    const sessionNotesRepo = createSessionNotesRepository(db, notifier);

    const enhancedSnapshot = {
      snapshotVersion: 1 as const,
      catalogueVersion: '1.1.0',
      recipeId: 'cb-in-00052',
      name: 'Andhra Tomato Chutney',
      originalRecipeName: null,
      description: 'Tangy tomato chutney',
      cuisineDisplay: 'Andhra',
      courseDisplay: 'Side Dish',
      baseServings: 4,
      selectedServings: 4,
      ingredients: [
        {
          position: 1,
          ingredientId: 'ing-tomato',
          displayName: 'Tomato',
          originalText: '4 Tomatoes',
          quantity: 4,
          quantityMax: null,
          unit: null,
          unitNormalized: null,
          quantityType: 'exact' as const,
          prepNote: 'chopped',
          role: 'essential' as const,
          categoryId: 'cat-vegetables',
          normalizedName: 'tomato',
        },
      ],
      allergenInfo: {
        verifiedAllergenIds: [],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: false,
        canGuaranteeAllergySafety: false as const,
      },
      hasCoconutIngredient: false,
      sourceInstructions: { rawOriginal: 'Boil tomatoes.', rawTranslated: 'Boil tomatoes.' },
      steps: [
        {
          stepId: 'step-1',
          order: 1,
          text: 'Boil tomatoes.',
          durationSeconds: null,
          durationSource: 'unspecified' as const,
        },
      ],
      tasks: [
        {
          taskId: 'task-1',
          title: 'Boil Tomatoes',
          stepId: 'step-1',
          stepIds: ['step-1'],
          order: 1,
          dependsOn: [],
          stopwatchEligible: true,
          durationSeconds: null,
          durationSource: 'unspecified' as const,
        },
      ],
      warnings: [],
      tips: [],
    };

    const started = await sessionsRepo.startSession({
      recipeId: 'cb-in-00052',
      servings: 4,
      recipeSnapshot: enhancedSnapshot,
      taskStates: {
        'task-1': {
          taskId: 'task-1',
          status: 'Active',
          completedAt: null,
          skippedAt: null,
          startedAt: '2026-12-12T10:00:00.000Z',
          currentInstructionIndex: 0,
          stopwatchElapsedSeconds: 45,
          stopwatchRunning: false,
        },
      },
      currentTaskId: 'task-1',
    });
    await sessionNotesRepo.createNote({
      sessionId: started.sessionId,
      content: 'Simmered gently until thick.',
    });
    const completed = await sessionsRepo.completeSession(started.sessionId, started.revision, {
      activeDurationSeconds: 120,
      personalRating: 5,
    });

    // Also include an active instruction-driven session with a labeled manual step timer
    const activeWithTimer = await sessionsRepo.startSession({
      recipeId: 'cb-in-00053',
      servings: 2,
      recipeSnapshot: { ...enhancedSnapshot, recipeId: 'cb-in-00053' },
      timerStates: {
        'tmr-labeled-1': {
          timerId: 'tmr-labeled-1',
          taskId: 'step-1',
          label: 'Boil tomatoes 5m',
          totalDurationSeconds: 300,
          remainingSeconds: 240,
          status: 'Paused',
          lastSavedAt: '2026-12-13T10:02:00.000Z',
          snoozeCount: 0,
        },
      },
    });

    const exported = await exportPersonalDataBackup(db, { catalogueVersion: '1.1.0' });
    const parsed = validateBackupJsonText(exported.jsonText);
    expect(parsed.valid).toBe(true);
    if (!parsed.valid) return;

    const targetDb = createDatabase(`cb-bkp-s7-target-${crypto.randomUUID()}`);
    await initializeDatabase(targetDb);
    try {
      await executeStagedBackupImport(targetDb, parsed.payload, 'replace', {
        batchSize: 50,
        stagingDbName,
        notifier,
      });

      const targetSessions = createCookingSessionsRepository(targetDb, notifier);
      const importedActive = await targetSessions.getById(activeWithTimer.sessionId);
      expect(importedActive?.timerStates['tmr-labeled-1']?.label).toBe('Boil tomatoes 5m');
      expect(importedActive?.timerStates['tmr-labeled-1']?.remainingSeconds).toBe(240);

      const targetHistory = createCookingHistoryRepository(targetDb, notifier);
      const targetNotes = createSessionNotesRepository(targetDb, notifier);
      const restoredHistory = await targetHistory.listActiveNewestFirst();
      expect(restoredHistory).toHaveLength(1);
      expect(restoredHistory[0]?.historyId).toBe(completed.history.historyId);
      expect(restoredHistory[0]?.personalRating).toBe(5);
      const restoredNotes = await targetNotes.listAllActiveLinkedToHistory();
      expect(restoredNotes).toHaveLength(1);
      expect(restoredNotes[0]?.content).toBe('Simmered gently until thick.');
      expect(await historyRepo.listActiveNewestFirst()).toHaveLength(1);
    } finally {
      targetDb.close();
      await targetDb.delete();
    }
  });
});
