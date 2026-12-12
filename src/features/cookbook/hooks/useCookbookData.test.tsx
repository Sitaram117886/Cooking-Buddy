import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import {
  createCollectionsRepository,
  createCookingSessionsRepository,
  createDatabase,
  createFavouritesRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  createSessionNotesRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  type CookingBuddyDatabase,
  type CookingSessionRecipeSnapshot,
} from '@/database';
import * as toastUtils from '@/utils/toast';
import { useCollectionDetail } from './useCollectionDetail';
import { useCookbookData } from './useCookbookData';

function sampleSnapshot(recipeId: string): CookingSessionRecipeSnapshot {
  return {
    snapshotVersion: 1,
    catalogueVersion: '1.0.0',
    recipeId,
    name: 'Test Dish',
    description: null,
    cuisineDisplay: 'Indian',
    courseDisplay: 'Lunch',
    baseServings: 4,
    selectedServings: 4,
    ingredients: [
      {
        position: 1,
        ingredientId: 'ing-salt',
        displayName: 'Salt',
        originalText: '1 tsp Salt',
        quantity: 1,
        quantityMax: null,
        unit: 'tsp',
        unitNormalized: 'tsp',
        quantityType: 'exact',
        prepNote: null,
        role: 'essential',
      },
    ],
    allergenInfo: {
      verifiedAllergenIds: [],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
      canGuaranteeAllergySafety: false,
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
  };
}

describe('Unit 2 My Cookbook Hooks (useCookbookData & useCollectionDetail)', () => {
  let database: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    database = createDatabase(`cb-unit2-${crypto.randomUUID()}`);
    notifier = new CrossTabChangeNotifier({ channelName: `cb-chan-${crypto.randomUUID()}` });
    await initializeDatabase(database);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    notifier.close();
    database.close();
    await database.delete();
  });

  function createWrapper() {
    return function Wrapper({ children }: { children: ReactNode }) {
      return (
        <DatabaseProvider database={database} notifier={notifier}>
          {children}
        </DatabaseProvider>
      );
    };
  }

  it('loads all My Cookbook datasets in a batch with deterministic sorting, note grouping, and history/sessionNote linkage', async () => {
    const favRepo = createFavouritesRepository(database, notifier);
    const colRepo = createCollectionsRepository(database, notifier);
    const notesRepo = createPersonalNotesRepository(database, notifier);
    const ratingsRepo = createPersonalRatingsRepository(database, notifier);
    const sessionsRepo = createCookingSessionsRepository(database, notifier);
    const sNotesRepo = createSessionNotesRepository(database, notifier);

    await favRepo.addFavourite('cb-in-00001', { now: '2026-12-11T09:00:00.000Z' });
    await favRepo.addFavourite('cb-in-00002', { now: '2026-12-11T10:00:00.000Z' });

    const col = await colRepo.createCollection(
      { name: 'Weeknight Dinners', description: 'Quick meals' },
      { now: '2026-12-11T09:00:00.000Z' },
    );
    await colRepo.addRecipeToCollection(col.collectionId, 'cb-in-00001', {
      now: '2026-12-11T09:05:00.000Z',
    });

    await notesRepo.createNote('cb-in-00001', 'First note', { now: '2026-12-11T08:00:00.000Z' });
    await notesRepo.createNote('cb-in-00002', 'Newer recipe note', {
      now: '2026-12-11T11:00:00.000Z',
    });
    await notesRepo.createNote('cb-in-00001', 'Second note on first recipe', {
      now: '2026-12-11T10:00:00.000Z',
    });

    await ratingsRepo.setRating('cb-in-00001', 4, { now: '2026-12-11T09:00:00.000Z' });

    // Seed one active unlinked session note and one completed history entry with a linked session note
    const activeSess = await sessionsRepo.startSession(
      { recipeId: 'cb-in-00001', servings: 2, recipeSnapshot: sampleSnapshot('cb-in-00001') },
      { now: '2026-12-11T09:00:00.000Z' },
    );
    await sNotesRepo.createNote(
      { sessionId: activeSess.sessionId, content: 'Active session note (not history)' },
      { now: '2026-12-11T09:01:00.000Z' },
    );

    const doneSess = await sessionsRepo.startSession(
      { recipeId: 'cb-in-00002', servings: 4, recipeSnapshot: sampleSnapshot('cb-in-00002') },
      { now: '2026-12-11T10:00:00.000Z' },
    );
    await sNotesRepo.createNote(
      { sessionId: doneSess.sessionId, content: 'Simmered 5 mins longer' },
      { now: '2026-12-11T10:05:00.000Z' },
    );
    const { history } = await sessionsRepo.completeSession(
      doneSess.sessionId,
      doneSess.revision,
      { activeDurationSeconds: 1200, personalRating: 5 },
      { now: '2026-12-11T10:20:00.000Z' },
    );

    const { result } = renderHook(() => useCookbookData(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.favourites.map((f) => f.recipeId)).toEqual([
      'cb-in-00002',
      'cb-in-00001',
    ]);
    expect(result.current.collections).toHaveLength(1);
    expect(result.current.membershipsByCollectionId.get(col.collectionId)).toHaveLength(1);

    // S8-D5: grouped by recipe, sorted by each recipe's newest active note updatedAt desc
    expect(result.current.noteGroups.map((g) => g.recipeId)).toEqual([
      'cb-in-00002',
      'cb-in-00001',
    ]);
    expect(result.current.noteGroups[1]?.notes).toHaveLength(2);

    // S8-D3: overall rating separate from session rating
    expect(result.current.ratingByRecipeId.get('cb-in-00001')?.rating).toBe(4);
    expect(result.current.ratingByRecipeId.get('cb-in-00002')).toBeUndefined();

    // History & linked session notes (unlinked active session note excluded)
    expect(result.current.history).toHaveLength(1);
    expect(result.current.history[0]?.historyId).toBe(history.historyId);
    expect(
      result.current.sessionNotesByHistoryId.get(history.historyId)?.map((n) => n.content),
    ).toEqual(['Simmered 5 mins longer']);
  });

  it('handles D05 revision conflict on stale updateNote, cross-tab refresh, and honest stale Undo for cleared ratings', async () => {
    const warnSpy = vi.spyOn(toastUtils, 'showWarningToast');
    let capturedUndo: (() => void | Promise<void>) | undefined;
    vi.spyOn(toastUtils, 'showUndoToast').mockImplementation((_msg, opts) => {
      capturedUndo = opts.onUndo;
      return 'toast-id';
    });

    const notesRepo = createPersonalNotesRepository(database, notifier);
    const note = await notesRepo.createNote('cb-in-00001', 'Initial note');

    const { result } = renderHook(() => useCookbookData(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Simulate another tab updating the same note first
    await notesRepo.updateNote(note.noteId, note.revision, 'Updated in another tab');

    // Attempt stale update with revision 1 -> D05 conflict detected cleanly
    let updateRes: Awaited<ReturnType<typeof result.current.updateNote>> | undefined;
    await act(async () => {
      updateRes = await result.current.updateNote(note.noteId, 1, 'Stale edit');
    });
    expect(updateRes?.ok).toBe(false);
    expect(updateRes?.conflict).toBe(true);
    expect(result.current.notes[0]?.content).toBe('Updated in another tab');

    // Rate cb-in-00001 -> clear -> re-rate -> click stale Undo -> warning, no duplicate active rating
    await act(async () => {
      await result.current.setRating('cb-in-00001', 5, 'Paneer Dish');
    });
    const savedRating = result.current.ratingByRecipeId.get('cb-in-00001');
    expect(savedRating?.rating).toBe(5);

    await act(async () => {
      await result.current.clearRating(savedRating!.ratingId, savedRating!.revision, 'Paneer Dish');
    });
    expect(result.current.ratingByRecipeId.get('cb-in-00001')).toBeUndefined();

    // User sets a new rating before clicking Undo on the old cleared rating
    await act(async () => {
      await result.current.setRating('cb-in-00001', 2, 'Paneer Dish');
    });
    expect(result.current.ratingByRecipeId.get('cb-in-00001')?.rating).toBe(2);

    // Click stale Undo -> must report conflict warning honestly and keep rating 2
    await act(async () => {
      await capturedUndo?.();
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('A newer private rating already exists'),
    );
    expect(result.current.ratingByRecipeId.get('cb-in-00001')?.rating).toBe(2);
    expect(result.current.ratings).toHaveLength(1);
  });

  it('useCollectionDetail supports multi-add skipping duplicates, removal + honest stale Undo, and missing collection state', async () => {
    let capturedUndo: (() => void | Promise<void>) | undefined;
    vi.spyOn(toastUtils, 'showUndoToast').mockImplementation((_msg, opts) => {
      capturedUndo = opts.onUndo;
      return 'toast-id';
    });
    const warnSpy = vi.spyOn(toastUtils, 'showWarningToast');

    const colRepo = createCollectionsRepository(database, notifier);
    const col = await colRepo.createCollection({ name: 'Sunday Brunch' });

    const { result } = renderHook(() => useCollectionDetail(col.collectionId), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    // Multi-add including a duplicate within same call & subsequent duplicate
    await act(async () => {
      const batch1 = await result.current.addRecipes(['cb-in-00001', 'cb-in-00002', 'cb-in-00001']);
      expect(batch1.addedCount).toBe(2);
      expect(batch1.skippedDuplicateCount).toBe(0);
    });
    expect(result.current.memberships).toHaveLength(2);

    await act(async () => {
      const batch2 = await result.current.addRecipes(['cb-in-00002', 'cb-in-00003']);
      expect(batch2.addedCount).toBe(1);
      expect(batch2.skippedDuplicateCount).toBe(1);
    });
    expect(result.current.memberships).toHaveLength(3);

    // Remove cb-in-00001, re-add cb-in-00001, then click stale Undo -> honest warning, zero duplicates
    const m0 = result.current.memberships[0]!;
    await act(async () => {
      await result.current.removeRecipe(m0, 'Recipe One');
    });
    expect(result.current.memberships).toHaveLength(2);

    await act(async () => {
      await result.current.addRecipes([m0.recipeId]);
    });
    expect(result.current.memberships).toHaveLength(3);

    await act(async () => {
      await capturedUndo?.();
    });
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('already in this collection'));
    expect(result.current.memberships).toHaveLength(3);

    // Non-existent collection returns not_found
    const missing = renderHook(() => useCollectionDetail('col-does-not-exist'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(missing.result.current.status).toBe('not_found'));
  });
});
