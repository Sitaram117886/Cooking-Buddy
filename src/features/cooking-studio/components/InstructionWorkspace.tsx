import {
  AlarmClock,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { Badge, Button, Surface } from '@/components/ui';
import type { SnapshotStep, TaskStateRecord } from '@/database/types';
import { StepTimerCreator } from './StepTimerCreator';

export interface InstructionWorkspaceProps {
  readonly step: SnapshotStep;
  readonly stepState: TaskStateRecord;
  readonly totalSteps: number;
  readonly hasExpiredTimer: boolean;
  readonly canFinishCooking: boolean;
  readonly allSkipped: boolean;
  readonly tips: readonly string[];
  readonly warnings: readonly string[];
  readonly isSessionActive: boolean;
  readonly isOwner: boolean;
  readonly canGoPrevious: boolean;
  readonly canGoNext: boolean;
  readonly onFinishStep: (stepId: string) => void;
  readonly onRequestSkipStep: (stepId: string) => void;
  readonly onUndoStep: (stepId: string) => void;
  readonly onCreateAndStartTimer: (stepId: string, durationSeconds: number, label?: string) => void;
  readonly onPreviousStep: () => void;
  readonly onNextStep: () => void;
  readonly onOpenFinishConfirmation: () => void;
}

/**
 * Focused instruction-driven main workspace adhering to the exact approved V1 control order:
 * 1. Instruction text & metadata
 * 2. Step actions left-to-right: `Finish This Step` / `Skip This Step` (or `Undo completion` / `Undo skip`)
 * 3. `Need a timer for this step?` manual timer creator
 * 4. Sequential navigation: `Previous` / `Next`
 *
 * No per-instruction stopwatch UI; finishing/skipping a step affects ONLY the current instruction.
 */
export function InstructionWorkspace({
  step,
  stepState,
  totalSteps,
  hasExpiredTimer,
  canFinishCooking,
  allSkipped,
  tips,
  warnings,
  isSessionActive,
  isOwner,
  canGoPrevious,
  canGoNext,
  onFinishStep,
  onRequestSkipStep,
  onUndoStep,
  onCreateAndStartTimer,
  onPreviousStep,
  onNextStep,
  onOpenFinishConfirmation,
}: InstructionWorkspaceProps) {
  const isCompleted = stepState.status === 'Completed';
  const isSkipped = stepState.status === 'Skipped';
  const isPending = !isCompleted && !isSkipped;
  const canMutate = isOwner && isSessionActive;

  const badgeTone = isCompleted ? 'green' : isSkipped ? 'neutral' : 'terracotta';
  const badgeLabel = isCompleted ? 'Completed' : isSkipped ? 'Skipped' : 'Current';

  return (
    <Surface
      key={step.stepId}
      variant="elevated"
      data-testid="main-instruction-workspace"
      data-step-id={step.stepId}
      data-timer-expired={hasExpiredTimer ? 'true' : 'false'}
      className={`cb-studio-panel-enter space-y-5 border-2 p-5 sm:p-6 ${
        hasExpiredTimer ? 'cb-task-expired-glow' : 'border-transparent'
      }`}
    >
      {/* Step Heading & Status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="step-counter"
            className="text-xs font-semibold tracking-wider text-[var(--color-accent-primary-hover)] uppercase"
          >
            Step {step.order} of {totalSteps}
          </span>
          <Badge tone={badgeTone}>{badgeLabel}</Badge>
          {hasExpiredTimer && (
            <span
              role="status"
              data-testid="main-step-expired-badge"
              className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--cb-timer-expired-blue)] bg-[var(--cb-timer-expired-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--cb-timer-expired-text)]"
            >
              <AlarmClock className="h-3.5 w-3.5" aria-hidden="true" />
              Timer Finished — Action Needed
            </span>
          )}
        </div>

        {/* Available after user chooses "Not Yet" on completion confirmation so they can finish when ready */}
        {canFinishCooking && canMutate && (
          <Button
            type="button"
            variant="positive"
            size="sm"
            data-testid="ready-finish-cooking-button"
            onClick={onOpenFinishConfirmation}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Finish Cooking
          </Button>
        )}
      </div>

      {/* Focused Single-Instruction Reading Surface */}
      <div
        data-testid="active-instruction-card"
        className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-5 sm:p-6"
      >
        <p
          data-testid="active-instruction-text"
          className="text-lg leading-relaxed font-medium text-[var(--color-text-primary)] sm:text-[1.3rem] sm:leading-[1.65]"
        >
          {step.text}
        </p>
      </div>

      {/* Calm guidance if every instruction has been skipped (session intentionally stays active) */}
      {allSkipped && (
        <p
          role="status"
          data-testid="all-skipped-notice"
          className="rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-status-warning-hover)]"
        >
          All instructions are currently skipped. Complete at least one step to finish cooking, or
          use Exit Cooking above.
        </p>
      )}

      {/* Authored recipe warnings & tips */}
      {warnings.length > 0 && (
        <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] p-3 text-sm text-[var(--color-status-warning-hover)]">
          {warnings.map((warning) => (
            <p key={warning} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{warning}</span>
            </p>
          ))}
        </div>
      )}

      {tips.length > 0 && (
        <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-3 text-sm text-[var(--color-text-secondary)]">
          {tips.map((tip) => (
            <p key={tip} className="flex items-start gap-2">
              <Lightbulb
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-highlight)]"
                aria-hidden="true"
              />
              <span>{tip}</span>
            </p>
          ))}
        </div>
      )}

      {/* 1. Primary Step Completion / Skip / Undo Controls (Left to Right) */}
      <div
        data-testid="step-status-controls"
        className="flex flex-wrap items-center gap-2.5 border-t border-[var(--color-border-subtle)] pt-4 max-sm:gap-2 max-sm:pt-3.5"
      >
        {isPending && (
          <>
            <Button
              type="button"
              variant="positive"
              size="lg"
              data-testid="finish-step-button"
              disabled={!canMutate}
              onClick={() => onFinishStep(step.stepId)}
              className="flex-1 sm:flex-none max-sm:min-h-10 max-sm:rounded-[var(--radius-md)] max-sm:px-2.5 max-sm:py-2 max-sm:text-[13px] max-sm:leading-tight max-sm:whitespace-nowrap max-sm:[&>span]:inline-flex max-sm:[&>span]:items-center max-sm:[&>span]:justify-center max-sm:[&>span]:gap-1.5"
            >
              <Check
                className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5 max-sm:shrink-0"
                aria-hidden="true"
              />
              Finish This Step
            </Button>
            <Button
              type="button"
              variant="caution"
              size="lg"
              data-testid="skip-step-button"
              disabled={!canMutate}
              onClick={() => onRequestSkipStep(step.stepId)}
              className="max-sm:min-h-10 max-sm:flex-1 max-sm:rounded-[var(--radius-md)] max-sm:px-2.5 max-sm:py-2 max-sm:text-[13px] max-sm:leading-tight max-sm:whitespace-nowrap max-sm:[&>span]:inline-flex max-sm:[&>span]:items-center max-sm:[&>span]:justify-center max-sm:[&>span]:gap-1.5"
            >
              <SkipForward
                className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5 max-sm:shrink-0"
                aria-hidden="true"
              />
              Skip This Step
            </Button>
          </>
        )}

        {isCompleted && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            data-testid="undo-completion-button"
            disabled={!canMutate}
            onClick={() => onUndoStep(step.stepId)}
            className="max-sm:min-h-10 max-sm:flex-none max-sm:rounded-[var(--radius-md)] max-sm:px-3 max-sm:py-2 max-sm:text-[13px] max-sm:leading-tight max-sm:whitespace-nowrap max-sm:[&>span]:inline-flex max-sm:[&>span]:items-center max-sm:[&>span]:justify-center max-sm:[&>span]:gap-1.5"
          >
            <RotateCcw
              className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5 max-sm:shrink-0"
              aria-hidden="true"
            />
            Undo completion
          </Button>
        )}

        {isSkipped && (
          <>
            <Button
              type="button"
              variant="positive"
              size="lg"
              data-testid="finish-step-button"
              disabled={!canMutate}
              onClick={() => onFinishStep(step.stepId)}
              className="max-sm:min-h-10 max-sm:flex-1 max-sm:rounded-[var(--radius-md)] max-sm:px-2.5 max-sm:py-2 max-sm:text-[13px] max-sm:leading-tight max-sm:whitespace-nowrap max-sm:[&>span]:inline-flex max-sm:[&>span]:items-center max-sm:[&>span]:justify-center max-sm:[&>span]:gap-1.5"
            >
              <Check
                className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5 max-sm:shrink-0"
                aria-hidden="true"
              />
              Finish This Step
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="undo-skip-button"
              disabled={!canMutate}
              onClick={() => onUndoStep(step.stepId)}
              className="max-sm:min-h-10 max-sm:flex-1 max-sm:rounded-[var(--radius-md)] max-sm:px-2.5 max-sm:py-2 max-sm:text-[13px] max-sm:leading-tight max-sm:whitespace-nowrap max-sm:[&>span]:inline-flex max-sm:[&>span]:items-center max-sm:[&>span]:justify-center max-sm:[&>span]:gap-1.5"
            >
              <RotateCcw
                className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5 max-sm:shrink-0"
                aria-hidden="true"
              />
              Undo skip
            </Button>
          </>
        )}
      </div>

      {/* 2. Manual Instruction-Linked Timer Creator ("Need a timer for this step?") */}
      <StepTimerCreator
        key={step.stepId}
        step={step}
        isSessionActive={isSessionActive}
        isOwner={isOwner}
        onCreateAndStartTimer={onCreateAndStartTimer}
      />

      {/* 3. Pure Sequential Instruction Navigation (Previous / Next — never mutates status or timers) */}
      <div
        data-testid="step-navigation-controls"
        className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3"
      >
        <Button
          type="button"
          variant="secondary"
          size="md"
          data-testid="previous-step-button"
          disabled={!canGoPrevious}
          onClick={onPreviousStep}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>

        <Button
          type="button"
          variant="primary"
          size="md"
          data-testid="next-step-button"
          disabled={!canGoNext}
          onClick={onNextStep}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </Surface>
  );
}
