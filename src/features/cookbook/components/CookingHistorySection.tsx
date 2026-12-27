import { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Star,
  StickyNote,
  Trash2,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common';
import { Badge, Button, ConfirmDialog, Surface } from '@/components/ui';
import {
  buildMyRecipeDetailPath,
  buildRecipeDetailsPath,
  isPersonalRecipeId,
  ROUTES,
} from '@/constants/routes';
import type { CookingHistoryRecord, PersonalRecipeRecord, SessionNoteRecord } from '@/database';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { CookbookMutationResult } from '../hooks/useCookbookData';

export interface CookingHistorySectionProps {
  readonly history: readonly CookingHistoryRecord[];
  readonly sessionNotesByHistoryId: ReadonlyMap<string, readonly SessionNoteRecord[]>;
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly allPersonalRecipesById?: ReadonlyMap<string, PersonalRecipeRecord>;
  readonly sessionRecipeNameBySessionId?: ReadonlyMap<string, string>;
  readonly onDeleteHistoryEntry: (entry: CookingHistoryRecord) => Promise<CookbookMutationResult>;
}

function formatCompletedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatActiveDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) {
    return `${safe} sec`;
  }
  const totalMinutes = Math.floor(safe / 60);
  const remSeconds = safe % 60;
  if (totalMinutes < 60) {
    return remSeconds > 0 ? `${totalMinutes} min ${remSeconds} sec` : `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  return remMinutes > 0 ? `${hours} hr ${remMinutes} min` : `${hours} hr`;
}

/**
 * Cooking History tab panel inside My Cookbook (Blueprint §5.5, §9, §13.2):
 * - Displays completed cooking sessions newest first with date, recipe link, servings,
 *   active duration, session-specific rating (separate from overall personal rating),
 *   and expandable linked session notes (strictly plain text).
 * - Deleting an entry removes only the history entry and its linked session notes atomically
 *   with Undo recovery, leaving personal notes, overall ratings, favourites, and collections intact.
 */
export function CookingHistorySection({
  history,
  sessionNotesByHistoryId,
  recipeById,
  allPersonalRecipesById,
  sessionRecipeNameBySessionId,
  onDeleteHistoryEntry,
}: CookingHistorySectionProps) {
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [deletingEntry, setDeletingEntry] = useState<CookingHistoryRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const toggleNotesExpanded = (historyId: string) => {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(historyId)) {
        next.delete(historyId);
      } else {
        next.add(historyId);
      }
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    const deletedId = deletingEntry.historyId;
    setIsDeleting(true);
    try {
      await onDeleteHistoryEntry(deletingEntry);
      setExpandedHistoryIds((prev) => {
        if (!prev.has(deletedId)) return prev;
        const next = new Set(prev);
        next.delete(deletedId);
        return next;
      });
      setDeletingEntry(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
          Cooking History ({history.length})
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Your completed cooking sessions ordered newest first, including session-specific notes and
          ratings recorded when finishing a cook.
        </p>
      </div>

      {history.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" aria-hidden="true" />}
          title="No completed cooking sessions yet"
          description="When you complete a dish in Cooking Studio, your session date, duration, servings, and session notes will appear here automatically."
          action={
            <Link
              to={ROUTES.EXPLORE}
              className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
            >
              Browse Recipes
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3" aria-label="Cooking history">
          {history.map((entry) => {
            const isPersonal = isPersonalRecipeId(entry.recipeId);
            const personalRecipe = isPersonal
              ? allPersonalRecipesById?.get(entry.recipeId)
              : undefined;
            const isActivePersonal = Boolean(personalRecipe && personalRecipe.deletedAt === null);
            const personalLastKnownName = isPersonal
              ? (personalRecipe?.name ??
                entry.recipeNameSnapshot ??
                sessionRecipeNameBySessionId?.get(entry.sessionId) ??
                'Personal Recipe')
              : null;
            const recipe = !isPersonal ? recipeById.get(entry.recipeId) : undefined;
            const detailPath = isPersonal
              ? buildMyRecipeDetailPath(entry.recipeId)
              : buildRecipeDetailsPath(entry.recipeId);
            const linkedNotes = sessionNotesByHistoryId.get(entry.historyId) ?? [];
            const isExpanded = expandedHistoryIds.has(entry.historyId);
            const accessibleRecipeLabel = isPersonal
              ? (personalLastKnownName ?? 'Personal Recipe')
              : recipe
                ? recipe.name
                : `Recipe ${entry.recipeId}`;

            return (
              <li key={entry.historyId}>
                <Surface
                  variant="card"
                  padding="md"
                  radius="lg"
                  className="space-y-3"
                  data-testid={`history-entry-${entry.historyId}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {isPersonal ? (
                          isActivePersonal && personalRecipe ? (
                            <>
                              <h3 className="font-[family-name:var(--font-heading)] text-base font-semibold sm:text-lg">
                                <Link
                                  to={detailPath}
                                  className="text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
                                >
                                  {personalRecipe.name}
                                </Link>
                                {personalRecipe.previousName &&
                                personalRecipe.previousName !== personalRecipe.name ? (
                                  <span
                                    data-testid="history-previous-recipe-name"
                                    className="ml-1.5 font-sans text-sm font-normal text-[var(--color-text-muted)]"
                                  >
                                    ({personalRecipe.previousName})
                                  </span>
                                ) : null}
                              </h3>
                              <Badge tone="neutral">My Recipe</Badge>
                            </>
                          ) : (
                            <>
                              <h3 className="font-[family-name:var(--font-heading)] text-base font-semibold text-[var(--color-text-primary)] sm:text-lg">
                                {personalLastKnownName}
                              </h3>
                              <Badge tone="warning">My Recipe (Deleted)</Badge>
                            </>
                          )
                        ) : recipe ? (
                          <h3 className="font-[family-name:var(--font-heading)] text-base font-semibold sm:text-lg">
                            <Link
                              to={detailPath}
                              className="text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
                            >
                              {recipe.name}
                            </Link>
                          </h3>
                        ) : (
                          <>
                            <AlertCircle
                              className="h-4 w-4 text-[var(--color-status-warning)]"
                              aria-hidden="true"
                            />
                            <h3 className="font-[family-name:var(--font-heading)] text-base font-semibold">
                              <Link
                                to={detailPath}
                                className="text-[var(--color-text-primary)] no-underline hover:underline"
                              >
                                Recipe Unavailable
                              </Link>
                            </h3>
                            <Badge tone="warning">ID: {entry.recipeId}</Badge>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-secondary)]">
                        <span>Cooked {formatCompletedAt(entry.completedAt)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {entry.servings} {entry.servings === 1 ? 'serving' : 'servings'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatActiveDuration(entry.activeDurationSeconds)}
                        </span>
                        {entry.personalRating !== null && (
                          <Badge tone="terracotta" className="gap-1">
                            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                            <span>Session rating: {entry.personalRating}/5 (Private)</span>
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {linkedNotes.length > 0 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          aria-expanded={isExpanded}
                          onClick={() => toggleNotesExpanded(entry.historyId)}
                          className="gap-1.5"
                        >
                          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {linkedNotes.length}{' '}
                            {linkedNotes.length === 1 ? 'session note' : 'session notes'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete cooking history entry for ${accessibleRecipeLabel}`}
                        onClick={() => setDeletingEntry(entry)}
                        className="min-h-11 gap-1 px-3 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span className="hidden sm:inline">Delete</span>
                      </Button>
                    </div>
                  </div>

                  {isExpanded && linkedNotes.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-3">
                      <p className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                        Session Notes (linked to this cook)
                      </p>
                      <ul className="space-y-2">
                        {linkedNotes.map((note) => (
                          <li
                            key={note.noteId}
                            className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-[var(--color-text-primary)]"
                          >
                            {note.content}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </Surface>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        isOpen={deletingEntry !== null}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title="Delete cooking history entry?"
        description="Deleting this history entry also removes any session notes linked to this cook. Your recipe-wide personal notes, overall private rating, favourites, and collections remain untouched, and you can undo right away."
        confirmLabel="Delete Entry"
      />
    </div>
  );
}
