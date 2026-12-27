import { useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Star } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, Button, Container, Surface } from '@/components/ui';
import {
  buildCookbookPath,
  isPersonalRecipeId,
  resolveRecipeDetailPath,
  ROUTES,
} from '@/constants/routes';
import type { CookingHistoryRecord, CookingSessionRecord } from '@/database/types';
import {
  computeInstructionProgress,
  formatTimerDuration,
  normalizeSessionToInstructionModel,
} from '@/services/cooking';
import { CompletionCelebration } from './CompletionCelebration';

export interface SessionRecoveryErrorStateProps {
  readonly variant:
    'invalid_session' | 'recipe_unavailable' | 'corrupted_snapshot' | 'storage_unavailable';
  readonly recipeId: string;
  readonly details?: readonly string[];
  readonly onStartFresh?: () => void;
  readonly onDiscardAndStartFresh?: () => void;
}

export function SessionRecoveryErrorState({
  variant,
  recipeId,
  details = [],
  onStartFresh,
  onDiscardAndStartFresh,
}: SessionRecoveryErrorStateProps) {
  const isPersonal = isPersonalRecipeId(recipeId);
  const recipeUrl = resolveRecipeDetailPath(recipeId);

  const copy = {
    invalid_session: {
      title: 'Session Cannot Be Resumed',
      body: 'The requested cooking session could not be found, belongs to a different recipe, or has already finished.',
    },
    recipe_unavailable: {
      title: 'Recipe Unavailable',
      body: isPersonal
        ? 'This personal recipe is no longer available (it may have been deleted), so a new cooking session cannot be started.'
        : 'This recipe is not available in the current catalogue, so a new cooking session cannot be started.',
    },
    corrupted_snapshot: {
      title: 'Saved Session Snapshot Is Invalid',
      body: 'This saved cooking session snapshot could not be validated. Your other recipes and saved data are unaffected.',
    },
    storage_unavailable: {
      title: 'Local Storage Unavailable',
      body: 'Cooking Studio requires IndexedDB local storage to safely track ownership and save cooking progress. Please verify browser storage permissions and retry.',
    },
  }[variant];

  return (
    <Container className="py-8">
      <Surface variant="elevated" className="mx-auto max-w-xl space-y-4 p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-1 h-6 w-6 shrink-0 text-[var(--color-status-warning-hover)]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h1 className="font-[family-name:var(--font-heading)] text-xl font-bold text-[var(--color-text-primary)]">
              {copy.title}
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)]">{copy.body}</p>
          </div>
        </div>

        {details.length > 0 && (
          <ul className="list-disc rounded-[var(--radius-sm)] bg-[var(--cb-beige-100)] py-2 pr-3 pl-7 text-xs text-[var(--color-text-muted)]">
            {details.slice(0, 5).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2.5 pt-2">
          {variant === 'invalid_session' && onStartFresh && (
            <Button type="button" variant="primary" size="md" onClick={onStartFresh}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Start Fresh Cooking Session
            </Button>
          )}
          {variant === 'corrupted_snapshot' && onDiscardAndStartFresh && (
            <Button type="button" variant="caution" size="md" onClick={onDiscardAndStartFresh}>
              Discard Corrupted Session &amp; Start Fresh
            </Button>
          )}
          {variant !== 'recipe_unavailable' && (
            <Link
              to={recipeUrl}
              className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 text-sm font-semibold text-[var(--color-text-primary)] no-underline hover:bg-[var(--cb-beige-100)]"
            >
              Back to {isPersonal ? 'My Recipe' : 'Recipe Details'}
            </Link>
          )}
          <Link
            to={isPersonal ? buildCookbookPath('my-recipes') : ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-pill)] px-4 text-sm font-semibold text-[var(--color-text-secondary)] no-underline hover:bg-[var(--cb-beige-100)]"
          >
            {isPersonal ? 'Go to My Recipes' : 'Go to Explore'}
          </Link>
        </div>
      </Surface>
    </Container>
  );
}

export interface SessionCompletedViewProps {
  readonly session: CookingSessionRecord;
  readonly history: CookingHistoryRecord;
  readonly onEnrichHistory?: (params: {
    personalRating?: number | null;
    noteContent?: string;
  }) => Promise<boolean>;
}

/**
 * Finalized Cooking Completion Summary:
 * Rendered strictly after explicit Finish Cooking confirmation persists exactly one
 * `cookingHistory` entry. Plays the one-shot CompletionCelebration and offers optional
 * post-cooking 1-5 rating and session-note enrichment without exposing post-finalization Undo.
 */
export function SessionCompletedView({
  session,
  history,
  onEnrichHistory,
}: SessionCompletedViewProps) {
  const normalized = normalizeSessionToInstructionModel(session);
  const progress = computeInstructionProgress(normalized.orderedSteps, normalized.stepStates);
  const [selectedRating, setSelectedRating] = useState<number | null>(history.personalRating);
  const [noteInput, setNoteInput] = useState('');
  const [savingEnrichment, setSavingEnrichment] = useState(false);
  const [savedEnrichment, setSavedEnrichment] = useState(false);

  const handleSaveEnrichment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onEnrichHistory) return;
    setSavingEnrichment(true);
    setSavedEnrichment(false);
    try {
      const ok = await onEnrichHistory({
        personalRating: selectedRating,
        noteContent: noteInput,
      });
      if (ok) {
        setNoteInput('');
        setSavedEnrichment(true);
      }
    } finally {
      setSavingEnrichment(false);
    }
  };

  return (
    <Container className="py-8">
      <CompletionCelebration key={history.historyId} historyId={history.historyId} />
      <Surface
        variant="elevated"
        data-testid="session-completed-view"
        className="mx-auto max-w-xl space-y-6 p-6 sm:p-8"
      >
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-status-success-soft)] text-[var(--color-status-success)]">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[var(--color-text-primary)]">
              Cooking Complete!
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)]">
              <strong>{session.recipeSnapshot.name}</strong> ({history.servings}{' '}
              {history.servings === 1 ? 'serving' : 'servings'}) has been saved to your local
              Cooking History.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Badge tone="green">
              {progress.completedCount} completed
              {progress.skippedCount > 0 ? ` · ${progress.skippedCount} skipped` : ''}
              {progress.pendingCount > 0 ? ` · ${progress.pendingCount} unfinished` : ''}
            </Badge>
            <Badge tone="neutral">
              Active time: {formatTimerDuration(history.activeDurationSeconds)}
            </Badge>
            {history.personalRating !== null && (
              <Badge tone="terracotta">Rating: {history.personalRating} / 5</Badge>
            )}
          </div>
        </div>

        {/* Optional Post-Completion Rating & Session Note Enrichment */}
        {onEnrichHistory && (
          <form
            onSubmit={handleSaveEnrichment}
            className="space-y-4 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-4 text-left"
          >
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Optional session summary details
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Saved directly to this cooking history entry — does not alter recipe-wide notes or
                ratings.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--color-text-secondary)]">
                How did this batch turn out? (1–5)
              </span>
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Session rating"
              >
                {[1, 2, 3, 4, 5].map((value) => {
                  const active = selectedRating === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-label={`Rate ${value} out of 5`}
                      aria-pressed={active}
                      onClick={() => setSelectedRating(active ? null : value)}
                      className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-2.5 text-sm font-semibold transition-colors ${
                        active
                          ? 'border-[var(--color-accent-primary-hover)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                          : 'border-[var(--color-border-strong)] bg-white text-[var(--color-text-primary)] hover:bg-[var(--cb-cream-100)]'
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
              Add a session note (optional)
              <textarea
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="e.g., Reduced sugar slightly, simmered 3 extra minutes…"
                className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm text-[var(--color-text-primary)]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={
                  savingEnrichment ||
                  (selectedRating === history.personalRating && noteInput.trim().length === 0)
                }
              >
                {savingEnrichment ? 'Saving…' : 'Save Summary Details'}
              </Button>
              {savedEnrichment && (
                <span className="text-xs font-medium text-[var(--cb-sage-700)]" role="status">
                  Saved to Cooking History
                </span>
              )}
            </div>
          </form>
        )}

        <div className="flex flex-wrap justify-center gap-3 border-t border-[var(--color-border-subtle)] pt-4">
          <Link
            to={resolveRecipeDetailPath(session.recipeId, { servings: session.servings })}
            className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-accent-primary)] px-5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
          >
            {isPersonalRecipeId(session.recipeId) ? 'Back to My Recipe' : 'Back to Recipe Details'}
          </Link>
          <Link
            to={
              isPersonalRecipeId(session.recipeId)
                ? buildCookbookPath('my-recipes')
                : ROUTES.EXPLORE
            }
            className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-5 text-sm font-semibold text-[var(--color-text-primary)] no-underline hover:bg-[var(--cb-beige-100)]"
          >
            {isPersonalRecipeId(session.recipeId) ? 'Back to My Recipes' : 'Explore More Recipes'}
          </Link>
        </div>
      </Surface>
    </Container>
  );
}
