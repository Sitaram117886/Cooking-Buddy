import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabase,
  createFavouritesRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { useRecipePersonalData } from './useRecipePersonalData';

describe('useRecipePersonalData (S6-D8, S6-D9, S6-D10)', () => {
  let database: CookingBuddyDatabase;

  beforeEach(async () => {
    database = createDatabase(`test_recipe_personal_${Math.random().toString(36).slice(2)}`);
    await initializeDatabase(database);
  });

  afterEach(async () => {
    await database.delete();
  });

  it('keeps collections independent from favourites, supports inline collection creation, plain-text notes with D05 conflict detection, and read-only private ratings', async () => {
    const favRepo = createFavouritesRepository(database);
    const ratingsRepo = createPersonalRatingsRepository(database);
    const notesRepo = createPersonalNotesRepository(database);

    await ratingsRepo.setRating('cb-in-00001', 5);

    const { result } = renderHook(() => useRecipePersonalData('cb-in-00001', { database }));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.personalRating?.rating).toBe(5);
    expect(result.current.collections).toHaveLength(0);

    // Create collection inline and assign recipe -> MUST NOT auto-favourite (S6-D8)
    await act(async () => {
      const created = await result.current.createAndAssignCollection(
        'Weeknight Curries',
        'Quick dinners',
      );
      expect(created.ok).toBe(true);
    });
    expect(result.current.collections).toHaveLength(1);
    expect(result.current.memberships).toHaveLength(1);
    expect(await favRepo.getByRecipeId('cb-in-00001')).toBeUndefined();

    // Create note, edit note, and verify D05 stale-revision conflict protection (S6-D9)
    await act(async () => {
      const res = await result.current.createNote('Use less oil next time.');
      expect(res.ok).toBe(true);
    });
    expect(result.current.notes).toHaveLength(1);
    const savedNote = result.current.notes[0]!;

    // Simulate another tab updating the note to revision 2
    await notesRepo.updateNote(savedNote.noteId, 1, 'Updated in another tab');

    // Attempt stale write with revision 1 -> must reject with conflict: true and refresh latest
    await act(async () => {
      const stale = await result.current.updateNote(savedNote.noteId, 1, 'Stale overwrite attempt');
      expect(stale.ok).toBe(false);
      expect(stale.conflict).toBe(true);
    });
    expect(result.current.notes[0]?.content).toBe('Updated in another tab');
    expect(result.current.notes[0]?.revision).toBe(2);

    // Delete note with current revision 2
    await act(async () => {
      const del = await result.current.deleteNote(savedNote.noteId, 2);
      expect(del.ok).toBe(true);
    });
    expect(result.current.notes).toHaveLength(0);
  });
});
