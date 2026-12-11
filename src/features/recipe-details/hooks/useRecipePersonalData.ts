import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createCollectionsRepository,
  createCookingSessionsRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  db,
  dbChangeNotifier,
  initializeDatabase,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  type CollectionRecipeRecord,
  type CollectionRecord,
  type CookingBuddyDatabase,
  type CookingSessionRecord,
  type CrossTabChangeNotifier,
  type PersonalNoteRecord,
  type PersonalRatingRecord,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';

export interface UseRecipePersonalDataOptions {
  readonly database?: CookingBuddyDatabase;
  readonly notifier?: CrossTabChangeNotifier;
}

export interface CreateCollectionResult {
  readonly ok: boolean;
  readonly collection?: CollectionRecord;
  readonly error?: string;
}

export interface NoteMutationResult {
  readonly ok: boolean;
  readonly conflict?: boolean;
  readonly error?: string;
}

export interface UseRecipePersonalDataResult {
  readonly isLoading: boolean;
  readonly collections: readonly CollectionRecord[];
  readonly memberships: readonly CollectionRecipeRecord[];
  readonly membershipByCollectionId: ReadonlyMap<string, CollectionRecipeRecord>;
  readonly pendingCollectionIds: ReadonlySet<string>;
  readonly notes: readonly PersonalNoteRecord[];
  /** Private overall rating displayed strictly read-only in Stage 6 (S6-D9). */
  readonly personalRating: PersonalRatingRecord | null;
  /** Highest-priority non-deleted resumable session (Active first, then latest Paused; S6-D10). */
  readonly resumableSession: CookingSessionRecord | null;
  readonly toggleCollectionMembership: (
    collectionId: string,
    collectionName?: string,
  ) => Promise<void>;
  readonly createAndAssignCollection: (
    name: string,
    description?: string,
  ) => Promise<CreateCollectionResult>;
  readonly createNote: (content: string) => Promise<NoteMutationResult>;
  readonly updateNote: (
    noteId: string,
    expectedRevision: number,
    content: string,
  ) => Promise<NoteMutationResult>;
  readonly deleteNote: (noteId: string, expectedRevision: number) => Promise<NoteMutationResult>;
  readonly refresh: () => Promise<void>;
}

const RELEVANT_TABLES = new Set([
  'collections',
  'collectionRecipes',
  'personalNotes',
  'personalRatings',
  'cookingSessions',
  'recentlyDeleted',
]);

/**
 * Manages per-recipe IndexedDB personal data for Recipe Details (S6-D8, S6-D9, S6-D10):
 * - Independent collection assignments (never auto-favourites) + inline collection creation.
 * - Multiple plain-text personal notes with Undo and D05 optimistic revision safety.
 * - Read-only private personal rating display.
 * - Deterministic resumable cooking session detection.
 * - Live cross-tab refresh via `dbChangeNotifier`.
 */
export function useRecipePersonalData(
  recipeId: string,
  options?: UseRecipePersonalDataOptions,
): UseRecipePersonalDataResult {
  const database = options?.database ?? db;
  const notifier = options?.notifier ?? dbChangeNotifier;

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
  const sessionsRepo = useMemo(
    () => createCookingSessionsRepository(database, notifier),
    [database, notifier],
  );

  const trimmedRecipeId = recipeId.trim();
  const [loadedRecipeId, setLoadedRecipeId] = useState<string | null>(null);
  const [collections, setCollections] = useState<readonly CollectionRecord[]>([]);
  const [memberships, setMemberships] = useState<readonly CollectionRecipeRecord[]>([]);
  const [pendingCollectionIds, setPendingCollectionIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [notes, setNotes] = useState<readonly PersonalNoteRecord[]>([]);
  const [personalRating, setPersonalRating] = useState<PersonalRatingRecord | null>(null);
  const [resumableSession, setResumableSession] = useState<CookingSessionRecord | null>(null);

  const loadAll = useCallback(async () => {
    if (!trimmedRecipeId) {
      return;
    }

    await initializeDatabase(database);
    const [activeCollections, recipeMemberships, recipeNotes, rating, sessions] = await Promise.all(
      [
        collectionsRepo.listActive(),
        collectionsRepo.listMembershipsByRecipeId(trimmedRecipeId),
        notesRepo.listByRecipeId(trimmedRecipeId),
        ratingsRepo.getActiveByRecipeId(trimmedRecipeId),
        sessionsRepo.listActiveOrPausedByRecipeId(trimmedRecipeId),
      ],
    );

    setCollections(activeCollections);
    setMemberships(recipeMemberships);
    setNotes(recipeNotes);
    setPersonalRating(rating ?? null);
    setResumableSession(sessions[0] ?? null);
    setLoadedRecipeId(trimmedRecipeId);
  }, [database, trimmedRecipeId, collectionsRepo, notesRepo, ratingsRepo, sessionsRepo]);

  useEffect(() => {
    if (!trimmedRecipeId) {
      return;
    }

    let active = true;

    void (async () => {
      try {
        await loadAll();
      } catch {
        if (active) {
          setLoadedRecipeId(trimmedRecipeId);
        }
      }
    })();

    const unsubscribe = notifier.subscribe((event) => {
      if (RELEVANT_TABLES.has(event.table)) {
        void loadAll().catch(() => {
          // Cross-tab refresh failure must not break active UI
        });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadAll, notifier, trimmedRecipeId]);

  const isLoading = Boolean(trimmedRecipeId) && loadedRecipeId !== trimmedRecipeId;

  const membershipByCollectionId = useMemo(
    () => new Map<string, CollectionRecipeRecord>(memberships.map((m) => [m.collectionId, m])),
    [memberships],
  );

  const toggleCollectionMembership = useCallback(
    async (collectionId: string, collectionName?: string) => {
      const trimmedId = recipeId.trim();
      if (!trimmedId) return;

      setPendingCollectionIds((prev) => {
        const next = new Set(prev);
        next.add(collectionId);
        return next;
      });

      const label = collectionName ? `"${collectionName}"` : 'collection';

      try {
        const existing = membershipByCollectionId.get(collectionId);
        if (existing) {
          const { deletedRecordId } = await collectionsRepo.removeRecipeFromCollection(
            existing.id,
            existing.revision,
          );
          await loadAll();
          showUndoToast(`Removed recipe from ${label}`, {
            onUndo: async () => {
              try {
                await restoreRecentlyDeletedRecord(database, deletedRecordId, { notifier });
                await loadAll();
                showSuccessToast(`Restored recipe to ${label}`);
              } catch {
                showErrorToast('Could not restore collection assignment. Please try again.');
              }
            },
          });
        } else {
          await collectionsRepo.addRecipeToCollection(collectionId, trimmedId);
          await loadAll();
          showSuccessToast(`Added recipe to ${label}`);
        }
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          showWarningToast('Collection membership changed in another tab. Refreshed latest state.');
        } else {
          showErrorToast('Could not update collection membership. Your saved data is unchanged.');
        }
      } finally {
        setPendingCollectionIds((prev) => {
          const next = new Set(prev);
          next.delete(collectionId);
          return next;
        });
      }
    },
    [recipeId, membershipByCollectionId, collectionsRepo, database, notifier, loadAll],
  );

  const createAndAssignCollection = useCallback(
    async (name: string, description?: string): Promise<CreateCollectionResult> => {
      const trimmedId = recipeId.trim();
      const trimmedName = name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Collection name is required.' };
      }

      try {
        const created = await collectionsRepo.createCollection({
          name: trimmedName,
          description: description?.trim() ? description.trim() : null,
        });
        if (trimmedId) {
          await collectionsRepo.addRecipeToCollection(created.collectionId, trimmedId);
        }
        await loadAll();
        showSuccessToast(`Created "${created.name}" and added recipe`);
        return { ok: true, collection: created };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Could not create collection. Please check the name and try again.';
        return { ok: false, error: message };
      }
    },
    [recipeId, collectionsRepo, loadAll],
  );

  const createNote = useCallback(
    async (content: string): Promise<NoteMutationResult> => {
      const trimmedId = recipeId.trim();
      const trimmedContent = content.trim();
      if (!trimmedId || !trimmedContent) {
        return { ok: false, error: 'Note text cannot be empty.' };
      }

      try {
        await notesRepo.createNote(trimmedId, trimmedContent);
        await loadAll();
        showSuccessToast('Personal note saved');
        return { ok: true };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Could not save note. Please try again.';
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [recipeId, notesRepo, loadAll],
  );

  const updateNote = useCallback(
    async (
      noteId: string,
      expectedRevision: number,
      content: string,
    ): Promise<NoteMutationResult> => {
      const trimmedContent = content.trim();
      if (!trimmedContent) {
        return { ok: false, error: 'Note text cannot be empty.' };
      }

      try {
        await notesRepo.updateNote(noteId, expectedRevision, trimmedContent);
        await loadAll();
        showSuccessToast('Personal note updated');
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const conflictMessage =
            'This note was updated in another tab. Latest saved text has been loaded; review before saving again.';
          showWarningToast(conflictMessage);
          return { ok: false, conflict: true, error: conflictMessage };
        }
        const message =
          error instanceof Error ? error.message : 'Could not update note. Please try again.';
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [notesRepo, loadAll],
  );

  const deleteNote = useCallback(
    async (noteId: string, expectedRevision: number): Promise<NoteMutationResult> => {
      try {
        const { deletedRecordId } = await notesRepo.softDeleteNote(noteId, expectedRevision);
        await loadAll();
        showUndoToast('Personal note deleted', {
          onUndo: async () => {
            try {
              await restoreRecentlyDeletedRecord(database, deletedRecordId, { notifier });
              await loadAll();
              showSuccessToast('Personal note restored');
            } catch {
              showErrorToast('Could not restore personal note. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          await loadAll();
          const conflictMessage =
            'This note changed in another tab before deletion. Refreshed latest version.';
          showWarningToast(conflictMessage);
          return { ok: false, conflict: true, error: conflictMessage };
        }
        const message =
          error instanceof Error ? error.message : 'Could not delete note. Please try again.';
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [notesRepo, database, notifier, loadAll],
  );

  return {
    isLoading,
    collections,
    memberships,
    membershipByCollectionId,
    pendingCollectionIds,
    notes,
    personalRating,
    resumableSession,
    toggleCollectionMembership,
    createAndAssignCollection,
    createNote,
    updateNote,
    deleteNote,
    refresh: loadAll,
  };
}
