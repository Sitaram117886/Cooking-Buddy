import { AlertCircle, Bookmark, StickyNote } from 'lucide-react';
import { Link } from 'react-router';
import { FavouriteButton } from '@/components/recipe';
import { Badge, Button, Container, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import type { LocalRecipeRecordCounts } from '../hooks/useRecipeDetails';

export interface RecipeUnavailableStateProps {
  readonly recipeId: string;
  readonly localRecords: LocalRecipeRecordCounts;
  readonly isFavourite: boolean;
  readonly isFavouritePending: boolean;
  readonly onToggleFavourite: () => void;
  readonly collectionCount: number;
  readonly onOpenCollections: () => void;
  readonly notesCount: number;
  readonly onOpenNotes: () => void;
}

/**
 * Recipe Unavailable state for valid catalogue IDs missing from the current catalogue (Blueprint §13.2, S6-D7).
 * Preserves all active, historical, and soft-deleted local personal records with zero orphan cleanup.
 */
export function RecipeUnavailableState({
  recipeId,
  localRecords,
  isFavourite,
  isFavouritePending,
  onToggleFavourite,
  collectionCount,
  onOpenCollections,
  notesCount,
  onOpenNotes,
}: RecipeUnavailableStateProps) {
  const displayedCollectionsCount = Math.max(collectionCount, localRecords.activeCollectionsCount);
  const displayedNotesCount = Math.max(notesCount, localRecords.activeNotesCount);
  const hasAnySavedData =
    isFavourite ||
    displayedCollectionsCount > 0 ||
    displayedNotesCount > 0 ||
    localRecords.totalRecordsCount > 0;

  return (
    <Container className="py-8 sm:py-12">
      <Surface variant="elevated" className="mx-auto max-w-2xl space-y-5 p-6 sm:p-8">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-status-warning-soft)] text-[var(--color-status-warning)]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <Badge tone="warning">Recipe Unavailable</Badge>
            <h1 className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[var(--color-text-primary)]">
              This recipe is currently unavailable
            </h1>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Recipe ID <code className="font-mono text-xs">{recipeId}</code> is not present in the
              currently loaded catalogue. If it returns in a future catalogue update with the same
              ID, your personal records will reconnect automatically.
            </p>
          </div>
        </div>

        {hasAnySavedData && (
          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Your Saved Personal Data Is Preserved
            </h2>
            <ul className="flex flex-wrap gap-2 text-xs">
              {isFavourite && <Badge tone="terracotta">Saved in Favourites</Badge>}
              {displayedCollectionsCount > 0 && (
                <Badge tone="neutral">
                  {displayedCollectionsCount}{' '}
                  {displayedCollectionsCount === 1 ? 'Collection' : 'Collections'}
                </Badge>
              )}
              {displayedNotesCount > 0 && (
                <Badge tone="neutral">
                  {displayedNotesCount} Personal {displayedNotesCount === 1 ? 'Note' : 'Notes'}
                </Badge>
              )}
              {localRecords.activeRating !== null && (
                <Badge tone="neutral">Your rating: {localRecords.activeRating}/5 (Private)</Badge>
              )}
              {localRecords.activeHistoryCount > 0 && (
                <Badge tone="neutral">
                  {localRecords.activeHistoryCount} Cooking History{' '}
                  {localRecords.activeHistoryCount === 1 ? 'Entry' : 'Entries'}
                </Badge>
              )}
              {localRecords.activeOrPausedSessionsCount > 0 && (
                <Badge tone="neutral">
                  {localRecords.activeOrPausedSessionsCount} Saved Cooking{' '}
                  {localRecords.activeOrPausedSessionsCount === 1 ? 'Session' : 'Sessions'}
                </Badge>
              )}
              {localRecords.softDeletedRecordsCount > 0 && (
                <Badge tone="neutral">
                  {localRecords.softDeletedRecordsCount} Recoverable in Recently Deleted
                </Badge>
              )}
            </ul>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <FavouriteButton
                recipeName={recipeId}
                isFavourite={isFavourite}
                isPending={isFavouritePending}
                onToggle={onToggleFavourite}
              />
              <Button type="button" variant="secondary" size="sm" onClick={onOpenCollections}>
                <Bookmark className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Manage Collections ({collectionCount})
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={onOpenNotes}>
                <StickyNote className="mr-1.5 h-4 w-4" aria-hidden="true" />
                View Personal Notes ({notesCount})
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            to={ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
          >
            Back to Explore
          </Link>
          <Link
            to={ROUTES.COOKBOOK}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--color-text-primary)] no-underline hover:bg-[var(--cb-beige-200)]"
          >
            Open My Cookbook
          </Link>
        </div>
      </Surface>
    </Container>
  );
}
