import { useCallback, useEffect, useState } from 'react';
import { db, type CookingBuddyDatabase } from '@/database';
import { isValidCatalogueRecipeId } from '@/constants/routes';
import {
  loadAllergenMappings,
  loadDiscoveryBundle,
  loadRecipeById,
  loadSubstitutions,
  type CatalogueLoaderOptions,
} from '@/services/catalogue';
import type {
  CatalogueAllergenMappingsFile,
  CatalogueDiscoveryBundle,
  CatalogueSubstitutionsFile,
  FullCatalogueRecipe,
} from '@/types/catalogue';

export interface LocalRecipeRecordCounts {
  readonly activeFavourite: boolean;
  readonly activeCollectionsCount: number;
  readonly activeNotesCount: number;
  readonly activeRating: number | null;
  readonly activeHistoryCount: number;
  readonly activeOrPausedSessionsCount: number;
  /** Count of soft-deleted/historical local records preserved for this recipeId (S6-D7). */
  readonly softDeletedRecordsCount: number;
  readonly totalRecordsCount: number;
}

export type RecipeDetailsLoadState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly recipe: FullCatalogueRecipe;
      readonly discoveryBundle: CatalogueDiscoveryBundle;
      readonly allergenMappings: CatalogueAllergenMappingsFile;
      readonly substitutions: CatalogueSubstitutionsFile;
    }
  | {
      readonly status: 'unavailable';
      readonly recipeId: string;
      readonly localRecords: LocalRecipeRecordCounts;
    }
  | {
      readonly status: 'not_found';
      readonly recipeId: string;
    }
  | {
      readonly status: 'error';
      readonly error: Error;
    };

/**
 * Inspects all local personal-data tables for active AND soft-deleted records referencing
 * `recipeId` without mutating or cleaning up any records (Blueprint §13.2, S6-D7).
 */
export async function inspectLocalPersonalRecordsForRecipe(
  database: CookingBuddyDatabase,
  recipeId: string,
): Promise<LocalRecipeRecordCounts> {
  const [favRow, colRows, noteRows, ratingRows, historyRows, sessionRows] = await Promise.all([
    database.favourites.get(recipeId),
    database.collectionRecipes.where('recipeId').equals(recipeId).toArray(),
    database.personalNotes.where('recipeId').equals(recipeId).toArray(),
    database.personalRatings.where('recipeId').equals(recipeId).toArray(),
    database.cookingHistory.where('recipeId').equals(recipeId).toArray(),
    database.cookingSessions.where('recipeId').equals(recipeId).toArray(),
  ]);

  const activeFavourite = Boolean(favRow && favRow.deletedAt === null);
  const softDeletedFav = favRow && favRow.deletedAt !== null ? 1 : 0;

  const activeCollectionsCount = colRows.filter((r) => r.deletedAt === null).length;
  const softDeletedCols = colRows.length - activeCollectionsCount;

  const activeNotesCount = noteRows.filter((r) => r.deletedAt === null).length;
  const softDeletedNotes = noteRows.length - activeNotesCount;

  const activeRatingRow = ratingRows.find((r) => r.deletedAt === null);
  const softDeletedRatings = ratingRows.filter((r) => r.deletedAt !== null).length;

  const activeHistoryCount = historyRows.filter((r) => r.deletedAt === null).length;
  const softDeletedHistory = historyRows.length - activeHistoryCount;

  const activeOrPausedSessionsCount = sessionRows.filter(
    (s) => s.deletedAt === null && (s.status === 'Active' || s.status === 'Paused'),
  ).length;
  const completedOrOtherSessions = sessionRows.filter(
    (s) => s.deletedAt === null && s.status !== 'Active' && s.status !== 'Paused',
  ).length;
  const softDeletedSessions = sessionRows.filter((s) => s.deletedAt !== null).length;

  const softDeletedRecordsCount =
    softDeletedFav +
    softDeletedCols +
    softDeletedNotes +
    softDeletedRatings +
    softDeletedHistory +
    softDeletedSessions;

  const totalRecordsCount =
    (favRow ? 1 : 0) +
    colRows.length +
    noteRows.length +
    ratingRows.length +
    historyRows.length +
    sessionRows.length +
    (completedOrOtherSessions > 0 ? 0 : 0);

  return {
    activeFavourite,
    activeCollectionsCount,
    activeNotesCount,
    activeRating: activeRatingRow?.rating ?? null,
    activeHistoryCount,
    activeOrPausedSessionsCount,
    softDeletedRecordsCount,
    totalRecordsCount,
  };
}

export interface UseRecipeDetailsOptions {
  readonly database?: CookingBuddyDatabase;
  readonly loaderOptions?: CatalogueLoaderOptions;
}

export type UseRecipeDetailsResult = RecipeDetailsLoadState & {
  readonly retry: () => void;
};

/**
 * Lazily loads a single recipe chunk + allergen mappings + substitutions for Recipe Details,
 * never downloading `matching-index.json`, and distinguishes Invalid/Not Found from
 * Recipe Unavailable while preserving all local personal records (S6-D7).
 */
export function useRecipeDetails(
  recipeId: string,
  options?: UseRecipeDetailsOptions,
): UseRecipeDetailsResult {
  const database = options?.database ?? db;
  const baseUrl = options?.loaderOptions?.baseUrl;
  const fetchFn = options?.loaderOptions?.fetchFn;

  const trimmedId = recipeId.trim();
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${trimmedId}::${attempt}`;

  const [resolved, setResolved] = useState<{
    readonly key: string;
    readonly state: RecipeDetailsLoadState;
  } | null>(null);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!trimmedId) {
      return;
    }

    let active = true;
    const resolvedLoaderOptions: CatalogueLoaderOptions | undefined =
      baseUrl !== undefined || fetchFn !== undefined ? { baseUrl, fetchFn } : undefined;

    void (async () => {
      try {
        const discoveryBundle = await loadDiscoveryBundle(resolvedLoaderOptions);
        if (!active) return;

        const recipe = await loadRecipeById(trimmedId, resolvedLoaderOptions);
        if (!active) return;

        if (!recipe) {
          // S6-D7: Valid catalogue IDs OR any ID holding local personal data -> Recipe Unavailable.
          // Invalid/malformed IDs with no local records -> Not Found.
          let localRecords: LocalRecipeRecordCounts = {
            activeFavourite: false,
            activeCollectionsCount: 0,
            activeNotesCount: 0,
            activeRating: null,
            activeHistoryCount: 0,
            activeOrPausedSessionsCount: 0,
            softDeletedRecordsCount: 0,
            totalRecordsCount: 0,
          };
          try {
            localRecords = await inspectLocalPersonalRecordsForRecipe(database, trimmedId);
          } catch {
            // Fall back safely to ID format check if IndexedDB read is unavailable
          }
          if (!active) return;

          if (isValidCatalogueRecipeId(trimmedId) || localRecords.totalRecordsCount > 0) {
            setResolved({
              key: requestKey,
              state: { status: 'unavailable', recipeId: trimmedId, localRecords },
            });
          } else {
            setResolved({
              key: requestKey,
              state: { status: 'not_found', recipeId: trimmedId },
            });
          }
          return;
        }

        const [allergenMappings, substitutions] = await Promise.all([
          loadAllergenMappings(resolvedLoaderOptions),
          loadSubstitutions(resolvedLoaderOptions),
        ]);
        if (!active) return;

        setResolved({
          key: requestKey,
          state: {
            status: 'ready',
            recipe,
            discoveryBundle,
            allergenMappings,
            substitutions,
          },
        });
      } catch (err) {
        if (!active) return;
        setResolved({
          key: requestKey,
          state: {
            status: 'error',
            error:
              err instanceof Error
                ? err
                : new Error('Unable to load recipe details right now. Please try again.'),
          },
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [trimmedId, requestKey, database, baseUrl, fetchFn]);

  if (!trimmedId) {
    return { status: 'not_found', recipeId: '', retry };
  }

  if (!resolved || resolved.key !== requestKey) {
    return { status: 'loading', retry };
  }

  return { ...resolved.state, retry };
}
