import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  ListChecks,
  Pause,
  Play,
  RefreshCw,
  StickyNote,
  Sun,
} from 'lucide-react';
import { Badge, Button, Surface } from '@/components/ui';
import type { CookingSessionStatus } from '@/database/types';
import type { SaveUiState } from '@/hooks/useCookingSession';
import type { SessionProgressSummary } from '@/services/cooking';
import { ChefHatProgressBar } from './ChefHatProgressBar';

export const BROWSER_CLOSE_PAUSE_NOTICE =
  "Closing your browser or locking your phone will pause your cooking progress and timers. Resume when you're ready.";

export interface CookingStudioHeaderProps {
  readonly recipeName: string;
  readonly originalRecipeName?: string | null;
  readonly status: CookingSessionStatus;
  readonly servings: number;
  readonly progress: SessionProgressSummary;
  readonly activeClocksCount: number;
  readonly singleTaskInstructionProgress?: {
    readonly current: number;
    readonly total: number;
  } | null;
  readonly isOwner: boolean;
  readonly saveState: SaveUiState;
  readonly saveErrorMessage: string | null;
  readonly wakeLockActive: boolean;
  readonly sessionNotesCount: number;
  readonly onPauseSession: () => void;
  readonly onResumeSession: () => void;
  readonly onExitCooking: () => void;
  readonly onRetrySave: () => void;
  readonly onOpenIngredients: () => void;
  readonly onOpenSteps: () => void;
  readonly onOpenNotes: () => void;
}

export function CookingStudioHeader({
  recipeName,
  originalRecipeName,
  status,
  servings,
  progress,
  activeClocksCount,
  singleTaskInstructionProgress,
  isOwner,
  saveState,
  saveErrorMessage,
  wakeLockActive,
  sessionNotesCount,
  onPauseSession,
  onResumeSession,
  onExitCooking,
  onRetrySave,
  onOpenIngredients,
  onOpenSteps,
  onOpenNotes,
}: CookingStudioHeaderProps) {
  return (
    <div className="space-y-3">
      <Surface variant="elevated" className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={status === 'Paused' ? 'warning' : 'green'}>
                {status === 'Paused' ? 'Paused' : 'Cooking'}
              </Badge>
              <Badge tone="neutral">
                {servings} {servings === 1 ? 'serving' : 'servings'}
              </Badge>
              {activeClocksCount > 0 && (
                <Badge tone="terracotta" className="gap-1" data-testid="active-clocks-indicator">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {activeClocksCount} {activeClocksCount === 1 ? 'clock' : 'clocks'} running
                </Badge>
              )}
              {wakeLockActive && (
                <Badge tone="neutral" className="gap-1">
                  <Sun className="h-3 w-3" aria-hidden="true" />
                  Screen awake
                </Badge>
              )}
              {saveState === 'saving' && (
                <span className="text-xs text-[var(--color-text-muted)]">Saving…</span>
              )}
              {saveState === 'saved' && isOwner && (
                <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-[var(--cb-sage-600)]"
                    aria-hidden="true"
                  />
                  Saved locally
                </span>
              )}
            </div>

            <h1 className="font-[family-name:var(--font-heading)] text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl">
              {recipeName}
            </h1>
            {originalRecipeName && (
              <p className="text-sm text-[var(--color-text-muted)]" lang="hi">
                {originalRecipeName}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner && status === 'Active' && (
              <Button type="button" variant="secondary" size="sm" onClick={onPauseSession}>
                <Pause className="h-4 w-4" aria-hidden="true" />
                Pause Session
              </Button>
            )}
            {isOwner && status === 'Paused' && (
              <Button type="button" variant="primary" size="sm" onClick={onResumeSession}>
                <Play className="h-4 w-4" aria-hidden="true" />
                Resume Session
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={onExitCooking}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Exit Cooking
            </Button>
          </div>
        </div>

        {/* Distinctive Golden Chef-Hat Cooking Progress Indicator (S7-UX-D1 Option C) */}
        <ChefHatProgressBar
          progress={progress}
          singleTaskInstructionProgress={singleTaskInstructionProgress}
        />

        {/* Preserved Ingredients, Instructions, and Notes Drawers (never interrupt active timers) */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border-subtle)] pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onOpenIngredients}>
            <ListChecks className="h-4 w-4" aria-hidden="true" />
            Ingredients
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenSteps}>
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Instructions
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenNotes}>
            <StickyNote className="h-4 w-4" aria-hidden="true" />
            Notes{sessionNotesCount > 0 ? ` (${sessionNotesCount})` : ''}
          </Button>
        </div>
      </Surface>

      {/* Autosave failure retry banner retaining latest in-memory state */}
      {saveState === 'error' && saveErrorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--cb-error-border)] bg-[var(--cb-error-bg)] px-4 py-3 text-sm text-[var(--cb-error-text)]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{saveErrorMessage}</span>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onRetrySave}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry Save
          </Button>
        </div>
      )}

      {/* Persistent verbatim Blueprint §8.4 browser-close / device-lock notice */}
      <p
        data-testid="browser-close-notice"
        className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]"
      >
        {BROWSER_CLOSE_PAUSE_NOTICE}
      </p>
    </div>
  );
}
