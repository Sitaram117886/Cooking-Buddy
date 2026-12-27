import { Play, PlusCircle } from 'lucide-react';
import { Button, Container, Surface } from '@/components/ui';
import type { CookingSessionRecord } from '@/database/types';

export interface ActiveSessionConflictDialogProps {
  readonly existingSession: CookingSessionRecord;
  readonly onResumeExisting: () => void;
  readonly onPauseAndStartNew: () => void;
  readonly onBackToRecipe: () => void;
}

/**
 * S7-D5 Non-destructive resolution screen when a recipe already has an Active cooking session.
 */
export function ActiveSessionConflictDialog({
  existingSession,
  onResumeExisting,
  onPauseAndStartNew,
  onBackToRecipe,
}: ActiveSessionConflictDialogProps) {
  return (
    <Container className="py-8">
      <Surface variant="elevated" className="mx-auto max-w-xl space-y-5 p-6">
        <div className="space-y-1.5">
          <h1 className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[var(--color-text-primary)]">
            Active Cooking Session Found
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            You already have an active session for{' '}
            <strong>{existingSession.recipeSnapshot.name}</strong> ({existingSession.servings}{' '}
            {existingSession.servings === 1 ? 'serving' : 'servings'}). Choose how you would like to
            continue without losing progress.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button type="button" variant="primary" size="lg" onClick={onResumeExisting}>
            <Play className="h-4 w-4" aria-hidden="true" />
            Resume Existing Session
          </Button>
          <Button type="button" variant="secondary" size="lg" onClick={onPauseAndStartNew}>
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Pause Existing Session and Start New
          </Button>
        </div>

        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBackToRecipe}>
            Back to Recipe Details
          </Button>
        </div>
      </Surface>
    </Container>
  );
}
