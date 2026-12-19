// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPersonalRecipeId } from '@/constants/routes';
import { buildPersonalRecipeSnapshot } from '@/services/cooking';
import { CrossTabChangeNotifier } from '../concurrency';
import { createDatabase, type CookingBuddyDatabase } from '../db';
import { RecordNotFoundError, RevisionConflictError, StorageQuotaError } from '../errors';
import { initializeDatabase } from '../migrations';
import {
  purgeExpiredRecentlyDeleted,
  resetAllPersonalData,
  restoreRecentlyDeletedRecord,
} from '../recentlyDeleted';
import { createCookingHistoryRepository } from './cookingHistoryRepository';
import { createCookingSessionsRepository } from './cookingSessionsRepository';
import { createPersonalRecipesRepository } from './personalRecipesRepository';
import { createSessionNotesRepository } from './sessionNotesRepository';

describe('personalRecipesRepository', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    db = createDatabase(`cb-personal-recipes-${Date.now()}-${Math.random()}`);
    notifier = new CrossTabChangeNotifier();
    await initializeDatabase(db, { now: '2026-12-19T10:00:00.000Z' });
  });

  afterEach(async () => {
    notifier.close();
    db.close();
    await db.delete();
  });

  it('supports create, listActive sorting, single-step previousName retention (MR-D2), and revision checks', async () => {
    const repo = createPersonalRecipesRepository(db, notifier);
    const notifySpy = vi.spyOn(notifier, 'notify');

    const r1 = await repo.createRecipe(
      {
        name: '  Classic Lemon Rice  ',
        description: 'Quick lunch box staple',
        prepTimeMins: 10,
        cookTimeMins: 15,
        servings: 2,
        ingredients: [
          { name: 'Cooked rice', quantity: '2 cups' },
          { name: 'Lemon juice', quantity: '2 tbsp' },
          { name: 'Salt', quantity: '   ' },
        ],
        steps: [
          { text: 'Temper mustard seeds and peanuts in oil.' },
          { text: 'Toss cooked rice with turmeric, salt, and lemon juice.' },
        ],
      },
      { now: '2026-12-19T10:01:00.000Z' },
    );

    expect(isPersonalRecipeId(r1.recipeId)).toBe(true);
    expect(r1.name).toBe('Classic Lemon Rice');
    expect(r1.previousName).toBeNull();
    expect(r1.revision).toBe(1);
    expect(r1.ingredients.map((i) => [i.position, i.name, i.quantity])).toEqual([
      [0, 'Cooked rice', '2 cups'],
      [1, 'Lemon juice', '2 tbsp'],
      [2, 'Salt', null],
    ]);
    expect(r1.steps.map((s) => s.order)).toEqual([1, 2]);

    // Updating non-name fields leaves previousName untouched (still null)
    const editedDesc = await repo.updateRecipe(
      r1.recipeId,
      r1.revision,
      { description: 'Tangy lunch box staple' },
      { now: '2026-12-19T10:02:00.000Z' },
    );
    expect(editedDesc.previousName).toBeNull();
    expect(editedDesc.revision).toBe(2);

    // Rename A -> B sets previousName = A
    const renamed1 = await repo.updateRecipe(
      r1.recipeId,
      editedDesc.revision,
      { name: 'Tangy Lemon Rice' },
      { now: '2026-12-19T10:03:00.000Z' },
    );
    expect(renamed1.name).toBe('Tangy Lemon Rice');
    expect(renamed1.previousName).toBe('Classic Lemon Rice');

    // Editing ingredients after rename preserves previousName = A
    const editedIng = await repo.updateRecipe(
      r1.recipeId,
      renamed1.revision,
      {
        ingredients: [
          { name: 'Lemon juice', quantity: '3 tbsp' },
          { name: 'Cooked rice', quantity: '2 cups' },
        ],
      },
      { now: '2026-12-19T10:04:00.000Z' },
    );
    expect(editedIng.previousName).toBe('Classic Lemon Rice');
    expect(editedIng.ingredients.map((i) => [i.position, i.name])).toEqual([
      [0, 'Lemon juice'],
      [1, 'Cooked rice'],
    ]);

    // Rename B -> C retains ONLY immediately previous name (B), never A (MR-D2)
    const renamed2 = await repo.updateRecipe(
      r1.recipeId,
      editedIng.revision,
      { name: 'Sunday Lemon Rice' },
      { now: '2026-12-19T10:05:00.000Z' },
    );
    expect(renamed2.name).toBe('Sunday Lemon Rice');
    expect(renamed2.previousName).toBe('Tangy Lemon Rice');

    // Stale revision throws RevisionConflictError
    await expect(repo.updateRecipe(r1.recipeId, 1, { name: 'Stale Name' })).rejects.toThrow(
      RevisionConflictError,
    );

    // Second newer recipe appears first in listActive()
    const r2 = await repo.createRecipe(
      {
        name: 'Evening Filter Coffee',
        prepTimeMins: 5,
        cookTimeMins: 5,
        servings: 1,
        ingredients: [{ name: 'Coffee decoction', quantity: '1/4 cup' }],
        steps: [{ text: 'Mix with hot frothy milk.' }],
      },
      { now: '2026-12-19T10:06:00.000Z' },
    );

    const active = await repo.listActive();
    expect(active.map((r) => r.recipeId)).toEqual([r2.recipeId, r1.recipeId]);
    const emitted = notifySpy.mock.calls.map(([ev]) => `${ev.table}:${ev.operation}`);
    expect(emitted).toEqual(
      expect.arrayContaining(['personalRecipes:create', 'personalRecipes:update']),
    );
    notifySpy.mockRestore();
  });

  it('soft-deletes with 30-day recovery, preserves Cooking History & sessionNotes (MR-D1, MR-D2), and purges expired rows', async () => {
    const repo = createPersonalRecipesRepository(db, notifier);
    const sessionsRepo = createCookingSessionsRepository(db, notifier);
    const historyRepo = createCookingHistoryRepository(db, notifier);
    const sessionNotesRepo = createSessionNotesRepository(db, notifier);

    const recipe = await repo.createRecipe(
      {
        name: 'Homemade Poha',
        prepTimeMins: 10,
        cookTimeMins: 10,
        servings: 2,
        ingredients: [{ name: 'Flattened rice', quantity: '1.5 cups' }],
        steps: [{ text: 'Rinse poha and toss with spiced onions.' }],
      },
      { now: '2026-12-19T08:00:00.000Z' },
    );

    // Complete a Cooking Studio session for this personal recipe
    const snapshot = buildPersonalRecipeSnapshot({ recipe, selectedServings: 2 });
    const session = await sessionsRepo.startSession(
      {
        recipeId: recipe.recipeId,
        servings: 2,
        recipeSnapshot: snapshot,
        taskStates: {
          [snapshot.steps[0]!.stepId]: {
            taskId: snapshot.steps[0]!.stepId,
            status: 'Completed',
            completedAt: '2026-12-19T08:15:00.000Z',
            skippedAt: null,
          },
        },
        currentTaskId: snapshot.steps[0]!.stepId,
      },
      { now: '2026-12-19T08:10:00.000Z' },
    );
    await sessionNotesRepo.createNote(
      { sessionId: session.sessionId, content: 'Added extra curry leaves' },
      { now: '2026-12-19T08:12:00.000Z' },
    );
    const completed = await sessionsRepo.completeSession(
      session.sessionId,
      session.revision,
      {
        activeDurationSeconds: 600,
        taskStates: session.taskStates,
        timerStates: {},
        personalRating: 5,
      },
      { now: '2026-12-19T08:20:00.000Z' },
    );
    expect(completed.history.recipeNameSnapshot).toBe('Homemade Poha');

    // Soft-delete the personal recipe
    const deleted = await repo.softDeleteRecipe(recipe.recipeId, recipe.revision, {
      now: '2026-12-19T09:00:00.000Z',
    });
    expect(await repo.getById(recipe.recipeId)).toBeUndefined();
    expect(await repo.listActive()).toHaveLength(0);
    expect(await repo.listAllIncludingDeleted()).toHaveLength(1);

    // Cooking History and linked session notes MUST remain completely intact
    const historyRows = await historyRepo.listActiveNewestFirst();
    expect(historyRows).toHaveLength(1);
    expect(historyRows[0]?.recipeId).toBe(recipe.recipeId);
    expect(historyRows[0]?.recipeNameSnapshot).toBe('Homemade Poha');
    const linkedNotes = await sessionNotesRepo.listAllActiveLinkedToHistory();
    expect(linkedNotes).toHaveLength(1);
    expect(linkedNotes[0]?.content).toBe('Added extra curry leaves');

    // Restore from Recently Deleted
    const restored = await restoreRecentlyDeletedRecord(db, deleted.deletedRecordId, {
      now: '2026-12-19T09:05:00.000Z',
      notifier,
    });
    expect(restored.restored).toHaveLength(1);
    const activeAgain = await repo.getById(recipe.recipeId);
    expect(activeAgain?.name).toBe('Homemade Poha');
    expect(activeAgain?.deletedAt).toBeNull();

    // Soft-delete again and verify 30-day expiry purge permanently deletes personalRecipes row
    const deletedAgain = await repo.softDeleteRecipe(activeAgain!.recipeId, activeAgain!.revision, {
      now: '2026-12-19T10:00:00.000Z',
    });
    expect(deletedAgain.deletedRecordId).toBeTruthy();

    const purged = await purgeExpiredRecentlyDeleted(db, {
      now: '2027-02-01T00:00:00.000Z',
      notifier,
    });
    expect(purged.purgedDeletedRecordIds).toContain(deletedAgain.deletedRecordId);
    expect(await db.personalRecipes.get(recipe.recipeId)).toBeUndefined();
    // Even after permanent purge, history still keeps recipeNameSnapshot!
    expect((await historyRepo.listActiveNewestFirst())[0]?.recipeNameSnapshot).toBe(
      'Homemade Poha',
    );
  });

  it('enforces no artificial recipe-count cap, handles StorageQuotaError safely (MR-D10), and clears on resetAllPersonalData', async () => {
    const repo = createPersonalRecipesRepository(db, notifier);

    // Create 12 active recipes cleanly (no artificial cap)
    for (let i = 1; i <= 12; i += 1) {
      await repo.createRecipe({
        name: `Home Recipe ${i}`,
        prepTimeMins: 5,
        cookTimeMins: 10,
        servings: 2,
        ingredients: [{ name: 'Salt', quantity: 'to taste' }],
        steps: [{ text: 'Prepare carefully.' }],
      });
    }
    expect(await repo.listActive()).toHaveLength(12);

    // Simulate browser QuotaExceededError — existing records remain intact and typed error is thrown
    const quotaErr = new Error('QuotaExceededError');
    quotaErr.name = 'QuotaExceededError';
    const addSpy = vi.spyOn(db.personalRecipes, 'add').mockRejectedValueOnce(quotaErr);

    await expect(
      repo.createRecipe({
        name: 'Blocked By Quota',
        prepTimeMins: 5,
        cookTimeMins: 5,
        servings: 1,
        ingredients: [{ name: 'Water', quantity: '1 cup' }],
        steps: [{ text: 'Boil.' }],
      }),
    ).rejects.toThrow(StorageQuotaError);

    addSpy.mockRestore();
    expect(await repo.listActive()).toHaveLength(12);

    // Deleting non-existent ID throws RecordNotFoundError
    await expect(repo.softDeleteRecipe('myrec_missing_id', 1)).rejects.toThrow(RecordNotFoundError);

    // resetAllPersonalData wipes personalRecipes
    await resetAllPersonalData(db, { notifier });
    expect(await repo.listActive()).toHaveLength(0);
    expect(await db.personalRecipes.count()).toBe(0);
  });
});
