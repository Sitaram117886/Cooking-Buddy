import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  ConstraintViolationError,
  createCollectionsRepository,
  createCookingHistoryRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  createPersonalRecipesRepository,
  createSessionNotesRepository,
  initializeDatabase,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  StorageQuotaError,
  type CollectionRecipeRecord,
  type CollectionRecord,
  type CookingHistoryRecord,
  type CreateCollectionInput,
  type FavouriteRecord,
  type PersonalNoteRecord,
  type PersonalRatingRecord,
  type PersonalRecipeRecord,
  type SessionNoteRecord,
  type UpdateCollectionInput,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';
import { notifySameTabCookbookChange, subscribeSameTabCookbookChange } from './sameTabSync';

export interface CookbookMutationResult<T = void> {
  readonly ok: boolean;
  readonly data?: T;
  readonly conflict?: boolean;
  readonly quotaExceeded?: boolean;
  readonly error?: string;
}

export interface PersonalNoteGroup {
  readonly recipeId: string;
  readonly notes: readonly PersonalNoteRecord[];
  readonly latestUpdatedAt: string;
}

export interface UseCookbookDataResult {
  readonly isLoading: boolean;
  readonly loadError: Error | null;
  readonly favourites: readonly FavouriteRecord[];
  readonly pendingFavouriteIds: ReadonlySet<string>;
  readonly toggleFavourite: (recipeId: string, recipeName?: string) => Promise<void>;
  readonly collections: readonly CollectionRecord[];
  readonly personalRecipes: readonly PersonalRecipeRecord[];
  readonly allPersonalRecipesById: ReadonlyMap<string, PersonalRecipeRecord>;
  readonly sessionRecipeNameBySessionId: ReadonlyMap<string, string>;
  readonly membershipsByCollectionId: ReadonlyMap<string, readonly CollectionRecipeRecord[]>;
  readonly notes: readonly PersonalNoteRecord[];
  readonly noteGroups: readonly PersonalNoteGroup[];
  readonly ratings: readonly PersonalRatingRecord[];
  readonly ratingByRecipeId: ReadonlyMap<string, PersonalRatingRecord>;
  readonly history: readonly CookingHistoryRecord[];
  readonly sessionNotesByHistoryId: ReadonlyMap<string, readonly SessionNoteRecord[]>;
  readonly createCollection: (
    input: CreateCollectionInput,
  ) => Promise<CookbookMutationResult<CollectionRecord>>;
  readonly updateCollection: (
    collectionId: string,
    expectedRevision: number,
    input: UpdateCollectionInput,
  ) => Promise<CookbookMutationResult<CollectionRecord>>;
  readonly deleteCollection: (collection: CollectionRecord) => Promise<CookbookMutationResult>;
  readonly createNote: (
    recipeId: string,
    content: string,
  ) => Promise<CookbookMutationResult<PersonalNoteRecord>>;
  readonly updateNote: (
    noteId: string,
    expectedRevision: number,
    content: string,
  ) => Promise<CookbookMutationResult<PersonalNoteRecord>>;
  readonly deleteNote: (
    noteId: string,
    expectedRevision: number,
  ) => Promise<CookbookMutationResult>;
  readonly setRating: (
    recipeId: string,
    rating: number,
    recipeName?: string,
  ) => Promise<CookbookMutationResult<PersonalRatingRecord>>;
  readonly clearRating: (
    ratingId: string,
    expectedRevision: number,
    recipeName?: string,
  ) => Promise<CookbookMutationResult>;
  readonly deleteHistoryEntry: (entry: CookingHistoryRecord) => Promise<CookbookMutationResult>;
  readonly deletePersonalRecipe: (recipe: PersonalRecipeRecord) => Promise<CookbookMutationResult>;
  readonly refresh: () => Promise<void>;
}

const RELEVANT_TABLES = new Set([
  'collections',
  'collectionRecipes',
  'personalRecipes',
  'personalNotes',
  'personalRatings',
  'cookingHistory',
  'sessionNotes',
  'recentlyDeleted',
]);

function isWebKitEphemeralBlobError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /Error preparing Blob\/File data to be stored in object store/i.test(error.message);
}

function formatErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof StorageQuotaError) {
    return 'Browser storage is full. Free some space or use a smaller cover image and try again.';
  }
  if (isWebKitEphemeralBlobError(error)) {
    return "Your browser's Private Browsing mode does not support storing custom cover images locally. Switch to a regular browser window or use Revert to Auto Collage instead.";
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/**
 * Loads all My Cookbook personal data in a single parallel IndexedDB batch (zero N+1 queries)
 * and provides persistence-first, revision-safe CRUD actions with honest Undo recovery
 * and cross-tab BroadcastChannel synchronization (Stage 8, Blueprint §5.5, §13).
 */
export function useCookbookData(): UseCookbookDataResult {
  const { database, notifier, favouritesByRecipeId, pendingFavouriteIds, toggleFavourite } =
    useDatabaseContext();

  const collectionsRepo = useMemo(
    () => createCollectionsRepository(database, notifier),
    [database, notifier],
  );
  const notesRepo = useMemo(
    () => createPersonalNotesRepository(database, notifier),
    [database, notifier],
  );
  const ratingsRepo = useMemo(
    () => createPersonalRatingsRepository(database, notifier),
    [database, notifier],
  );
  const historyRepo = useMemo(
    () => createCookingHistoryRepository(database, notifier),
    [database, notifier],
  );
  const sessionNotesRepo = useMemo(
    () => createSessionNotesRepository(database, notifier),
    [database, notifier],
  );
  const personalRecipesRepo = useMemo(
    () => createPersonalRecipesRepository(database, notifier),
    [database, notifier],
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [collections, setCollections] = useState<readonly CollectionRecord[]>([]);
  const [allPersonalRecipes, setAllPersonalRecipes] = useState<readonly PersonalRecipeRecord[]>([]);
  const [sessionRecipeNameBySessionId, setSessionRecipeNameBySessionId] = useState<
    ReadonlyMap<string, string>
  >(() => new Map());
  const [allMemberships, setAllMemberships] = useState<readonly CollectionRecipeRecord[]>([]);
  const [notes, setNotes] = useState<readonly PersonalNoteRecord[]>([]);
  const [ratings, setRatings] = useState<readonly PersonalRatingRecord[]>([]);
  const [history, setHistory] = useState<readonly CookingHistoryRecord[]>([]);
  const [linkedSessionNotes, setLinkedSessionNotes] = useState<readonly SessionNoteRecord[]>([]);

  const ratingsRef = useRef(ratings);
  useEffect(() => {
    ratingsRef.current = ratings;
  }, [ratings]);

  const loadAll = useCallback(async () => {
    await initializeDatabase(database);
    const [
      activeCollections,
      activeMemberships,
      activeNotes,
      activeRatings,
      activeHistory,
      activeLinkedSessionNotes,
      personalRecipesAllRows,
      allSessions,
    ] = await Promise.all([
      collectionsRepo.listActive(),
      collectionsRepo.listAllActiveMemberships(),
      notesRepo.listAllActive(),
      ratingsRepo.listAllActive(),
      historyRepo.listActiveNewestFirst(),
      sessionNotesRepo.listAllActiveLinkedToHistory(),
      personalRecipesRepo.listAllIncludingDeleted(),
      database.cookingSessions.toArray(),
    ]);

    const sessionNames = new Map<string, string>();
    for (const s of allSessions) {
      if (s.recipeSnapshot?.name) {
        sessionNames.set(s.sessionId, s.recipeSnapshot.name);
      }
    }

    setCollections(activeCollections);
    setAllMemberships(activeMemberships);
    setNotes(activeNotes);
    setRatings(activeRatings);
    setHistory(activeHistory);
    setLinkedSessionNotes(activeLinkedSessionNotes);
    setAllPersonalRecipes(personalRecipesAllRows);
    setSessionRecipeNameBySessionId(sessionNames);
    setLoadError(null);
    setIsLoading(false);
  }, [
    database,
    collectionsRepo,
    notesRepo,
    ratingsRepo,
    historyRepo,
    sessionNotesRepo,
    personalRecipesRepo,
  ]);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        await loadAll();
      } catch (error: unknown) {
        if (!active) return;
        setLoadError(
          error instanceof Error ? error : new Error('Failed to load My Cookbook data.'),
        );
        setIsLoading(false);
      }
    })();

    const unsubscribeCrossTab = notifier.subscribe((event) => {
      if (RELEVANT_TABLES.has(event.table)) {
        void loadAll().catch(() => {
          // Cross-tab refresh failure must not crash active UI.
        });
      }
    });

    const unsubscribeSameTab = subscribeSameTabCookbookChange(() => {
      void loadAll().catch(() => {
        // Same-tab refresh failure must not crash active UI.
      });
    });

    return () => {
      active = false;
      unsubscribeCrossTab();
      unsubscribeSameTab();
    };
  }, [loadAll, notifier]);

  // S8-D7: Favourites sorted by updatedAt descending, tie-broken deterministically by recipeId.
  const favourites = useMemo<readonly FavouriteRecord[]>(() => {
    return Array.from(favouritesByRecipeId.values()).sort(
      (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.recipeId.localeCompare(b.recipeId),
    );
  }, [favouritesByRecipeId]);

  const personalRecipes = useMemo<readonly PersonalRecipeRecord[]>(
    () => allPersonalRecipes.filter((recipe) => recipe.deletedAt === null),
    [allPersonalRecipes],
  );

  const allPersonalRecipesById = useMemo<ReadonlyMap<string, PersonalRecipeRecord>>(
    () => new Map(allPersonalRecipes.map((recipe) => [recipe.recipeId, recipe])),
    [allPersonalRecipes],
  );

  const membershipsByCollectionId = useMemo<
    ReadonlyMap<string, readonly CollectionRecipeRecord[]>
  >(() => {
    const map = new Map<string, CollectionRecipeRecord[]>();
    for (const membership of allMemberships) {
      const list = map.get(membership.collectionId);
      if (list) {
        list.push(membership);
      } else {
        map.set(membership.collectionId, [membership]);
      }
    }
    return map;
  }, [allMemberships]);

  // S8-D5: Group personal notes by recipeId, sorted by each recipe's newest active note updatedAt desc.
  const noteGroups = useMemo<readonly PersonalNoteGroup[]>(() => {
    const grouped = new Map<string, PersonalNoteRecord[]>();
    for (const note of notes) {
      const existing = grouped.get(note.recipeId);
      if (existing) {
        existing.push(note);
      } else {
        grouped.set(note.recipeId, [note]);
      }
    }
    const result: PersonalNoteGroup[] = [];
    for (const [recipeId, groupNotes] of grouped.entries()) {
      const sortedNotes = [...groupNotes].sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.noteId.localeCompare(b.noteId),
      );
      result.push({
        recipeId,
        notes: sortedNotes,
        latestUpdatedAt: sortedNotes[0]?.updatedAt ?? '',
      });
    }
    return result.sort(
      (a, b) =>
        b.latestUpdatedAt.localeCompare(a.latestUpdatedAt) || a.recipeId.localeCompare(b.recipeId),
    );
  }, [notes]);

  const ratingByRecipeId = useMemo<ReadonlyMap<string, PersonalRatingRecord>>(
    () => new Map(ratings.map((r) => [r.recipeId, r])),
    [ratings],
  );

  const sessionNotesByHistoryId = useMemo<ReadonlyMap<string, readonly SessionNoteRecord[]>>(() => {
    const map = new Map<string, SessionNoteRecord[]>();
    for (const note of linkedSessionNotes) {
      if (!note.historyId) continue;
      const list = map.get(note.historyId);
      if (list) {
        list.push(note);
      } else {
        map.set(note.historyId, [note]);
      }
    }
    return map;
  }, [linkedSessionNotes]);

  const createCollection = useCallback(
    async (input: CreateCollectionInput): Promise<CookbookMutationResult<CollectionRecord>> => {
      const trimmedName = input.name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Collection name is required.' };
      }

      try {
        const created = await collectionsRepo.createCollection({
          name: trimmedName,
          description: input.description?.trim() ? input.description.trim() : null,
          coverType: input.coverType ?? 'auto',
          customCover: input.customCover ?? null,
        });
        await loadAll();
        showSuccessToast(`Created collection "${created.name}"`);
        return { ok: true, data: created };
      } catch (error) {
        const isQuota = error instanceof StorageQuotaError;
        const message = formatErrorMessage(
          error,
          'Could not create collection. Your saved data is unchanged.',
        );
        showErrorToast(message);
        return { ok: false, quotaExceeded: isQuota, error: message };
      }
    },
    [collectionsRepo, loadAll],
  );

  const updateCollection = useCallback(
    async (
      collectionId: string,
      expectedRevision: number,
      input: UpdateCollectionInput,
    ): Promise<CookbookMutationResult<CollectionRecord>> => {
      if (input.name !== undefined && input.name.trim().length === 0) {
        return { ok: false, error: 'Collection name is required.' };
      }

      try {
        const normalizedInput: UpdateCollectionInput = {
          ...input,
          name: input.name !== undefined ? input.name.trim() : undefined,
          description:
            input.description !== undefined
              ? input.description && input.description.trim().length > 0
                ? input.description.trim()
                : null
              : undefined,
        };
        const updated = await collectionsRepo.updateCollection(
          collectionId,
          expectedRevision,
          normalizedInput,
        );
        await loadAll();
        showSuccessToast(`Updated collection "${updated.name}"`);
        return { ok: true, data: updated };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg =
            'This collection was updated in another tab. Latest details have been loaded.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const isQuota = error instanceof StorageQuotaError;
        const message = formatErrorMessage(
          error,
          'Could not update collection. Your saved data is unchanged.',
        );
        showErrorToast(message);
        return { ok: false, quotaExceeded: isQuota, error: message };
      }
    },
    [collectionsRepo, loadAll],
  );

  const deleteCollection = useCallback(
    async (collection: CollectionRecord): Promise<CookbookMutationResult> => {
      try {
        const { deletedRecordId } = await collectionsRepo.softDeleteCollection(
          collection.collectionId,
          collection.revision,
        );
        await loadAll();
        showUndoToast(`Deleted collection "${collection.name}"`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              await loadAll();
              if (res.restored.length > 0 && res.skippedDependents.length === 0) {
                showSuccessToast(`Restored collection "${collection.name}"`);
              } else if (res.restored.length > 0) {
                showWarningToast(
                  `Restored "${collection.name}", but ${res.skippedDependents.length} conflicting link(s) could not be restored.`,
                );
              } else {
                showWarningToast(`Could not restore "${collection.name}" because of a conflict.`);
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or collection was already restored.');
                return;
              }
              showErrorToast('Could not restore collection. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This collection changed in another tab before deletion. Refreshed list.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not delete collection.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [collectionsRepo, database, notifier, loadAll],
  );

  const createNote = useCallback(
    async (
      recipeId: string,
      content: string,
    ): Promise<CookbookMutationResult<PersonalNoteRecord>> => {
      const trimmed = content.trim();
      if (!recipeId.trim() || !trimmed) {
        return { ok: false, error: 'Note text cannot be empty.' };
      }

      try {
        const created = await notesRepo.createNote(recipeId.trim(), trimmed);
        await loadAll();
        showSuccessToast('Personal note saved');
        return { ok: true, data: created };
      } catch (error) {
        const message = formatErrorMessage(error, 'Could not save personal note.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [notesRepo, loadAll],
  );

  const updateNote = useCallback(
    async (
      noteId: string,
      expectedRevision: number,
      content: string,
    ): Promise<CookbookMutationResult<PersonalNoteRecord>> => {
      const trimmed = content.trim();
      if (!trimmed) {
        return { ok: false, error: 'Note text cannot be empty.' };
      }

      try {
        const updated = await notesRepo.updateNote(noteId, expectedRevision, trimmed);
        await loadAll();
        showSuccessToast('Personal note updated');
        return { ok: true, data: updated };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg =
            'This note was updated in another tab. Latest saved text has been loaded; review before saving again.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not update personal note.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [notesRepo, loadAll],
  );

  const deleteNote = useCallback(
    async (noteId: string, expectedRevision: number): Promise<CookbookMutationResult> => {
      try {
        const { deletedRecordId } = await notesRepo.softDeleteNote(noteId, expectedRevision);
        await loadAll();
        showUndoToast('Personal note deleted', {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              await loadAll();
              if (res.restored.length > 0) {
                showSuccessToast('Personal note restored');
              } else {
                showWarningToast('Could not restore personal note due to a conflict.');
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or note was already restored.');
                return;
              }
              showErrorToast('Could not restore personal note. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This note changed in another tab before deletion. Refreshed latest version.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not delete personal note.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [notesRepo, database, notifier, loadAll],
  );

  const setRating = useCallback(
    async (
      recipeId: string,
      rating: number,
      recipeName?: string,
    ): Promise<CookbookMutationResult<PersonalRatingRecord>> => {
      const trimmedId = recipeId.trim();
      if (!trimmedId) {
        return { ok: false, error: 'Recipe ID is required.' };
      }

      const existing = ratingsRef.current.find((r) => r.recipeId === trimmedId);
      const label = recipeName ? `"${recipeName}"` : 'recipe';

      try {
        const saved = await ratingsRepo.setRating(
          trimmedId,
          rating,
          existing ? { expectedRevision: existing.revision } : undefined,
        );
        await loadAll();
        showSuccessToast(`Saved private rating (${rating}/5) for ${label}`);
        return { ok: true, data: saved };
      } catch (error) {
        if (error instanceof RevisionConflictError || error instanceof ConstraintViolationError) {
          await loadAll();
          const msg =
            'Your rating for this recipe changed in another tab. Refreshed the latest rating.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not save personal rating.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [ratingsRepo, loadAll],
  );

  const clearRating = useCallback(
    async (
      ratingId: string,
      expectedRevision: number,
      recipeName?: string,
    ): Promise<CookbookMutationResult> => {
      const label = recipeName ? `"${recipeName}"` : 'recipe';
      try {
        const { deletedRecordId } = await ratingsRepo.softDeleteRating(ratingId, expectedRevision);
        await loadAll();
        showUndoToast(`Cleared private rating for ${label}`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              await loadAll();
              if (res.restored.length > 0) {
                showSuccessToast(`Restored private rating for ${label}`);
              } else if (res.skippedDependents.length > 0) {
                showWarningToast(
                  `A newer private rating already exists for ${label}; previous rating was not restored.`,
                );
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or rating was already restored.');
                return;
              }
              showErrorToast('Could not restore personal rating. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This rating changed in another tab. Refreshed latest rating.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not clear personal rating.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [ratingsRepo, database, notifier, loadAll],
  );

  const deleteHistoryEntry = useCallback(
    async (entry: CookingHistoryRecord): Promise<CookbookMutationResult> => {
      try {
        const { deletedRecordId } = await historyRepo.softDeleteHistoryEntry(
          entry.historyId,
          entry.revision,
        );
        await loadAll();
        showUndoToast('Cooking history entry deleted', {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              await loadAll();
              if (res.restored.length > 0 && res.skippedDependents.length === 0) {
                showSuccessToast('Cooking history entry restored');
              } else if (res.restored.length > 0) {
                showWarningToast(
                  'Restored cooking history entry, though some linked session notes could not be restored.',
                );
              } else {
                showWarningToast('Could not restore cooking history entry due to a conflict.');
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or history entry was already restored.');
                return;
              }
              showErrorToast('Could not restore cooking history entry. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This history entry changed in another tab. Refreshed latest list.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not delete cooking history entry.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [historyRepo, database, notifier, loadAll],
  );

  const deletePersonalRecipe = useCallback(
    async (recipe: PersonalRecipeRecord): Promise<CookbookMutationResult> => {
      try {
        const { deletedRecordId } = await personalRecipesRepo.softDeleteRecipe(
          recipe.recipeId,
          recipe.revision,
        );
        await loadAll();
        notifySameTabCookbookChange();
        showUndoToast(`Deleted "${recipe.name}"`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              await loadAll();
              if (res.restored.length > 0) {
                showSuccessToast(`Restored "${recipe.name}"`);
              } else {
                showWarningToast(`Could not restore "${recipe.name}" because of a conflict.`);
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or recipe was already restored.');
                return;
              }
              showErrorToast('Could not restore personal recipe. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const msg =
            'This personal recipe changed in another tab before deletion. Refreshed latest list.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatErrorMessage(error, 'Could not delete personal recipe.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [personalRecipesRepo, database, notifier, loadAll],
  );

  return {
    isLoading,
    loadError,
    favourites,
    pendingFavouriteIds,
    toggleFavourite,
    collections,
    personalRecipes,
    allPersonalRecipesById,
    sessionRecipeNameBySessionId,
    membershipsByCollectionId,
    notes,
    noteGroups,
    ratings,
    ratingByRecipeId,
    history,
    sessionNotesByHistoryId,
    createCollection,
    updateCollection,
    deleteCollection,
    createNote,
    updateNote,
    deleteNote,
    setRating,
    clearRating,
    deleteHistoryEntry,
    deletePersonalRecipe,
    refresh: loadAll,
  };
}
