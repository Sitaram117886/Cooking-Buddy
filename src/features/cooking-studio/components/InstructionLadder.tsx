import { useEffect, useRef } from 'react';
import { Check, Slash } from 'lucide-react';
import type { SnapshotStep, TaskStateRecord, TimerStateRecord } from '@/database/types';
import { hasActiveTimerForStep, hasExpiredTimerForTask } from '@/services/cooking';

export interface InstructionLadderProps {
  readonly steps: readonly SnapshotStep[];
  readonly stepStates: Readonly<Record<string, TaskStateRecord>>;
  readonly timerStates: Readonly<Record<string, TimerStateRecord>>;
  readonly currentStepId: string;
  readonly onSelectStep: (stepId: string) => void;
}

type LadderVisualState = 'current' | 'completed' | 'skipped' | 'pending';

/**
 * Left-side numbered instruction navigation ladder (vertical connected stepper on desktop >=1024px,
 * horizontally scrollable numbered rail on tablet/mobile <1024px).
 * - Green: Completed instruction
 * - Highlighted Golden: Current instruction
 * - Muted: Upcoming / pending instruction
 * - Distinct dashed muted: Skipped instruction
 * Navigating through this ladder NEVER changes completion status or interrupts active timers.
 */
export function InstructionLadder({
  steps,
  stepStates,
  timerStates,
  currentStepId,
  onSelectStep,
}: InstructionLadderProps) {
  const activeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const el = activeButtonRef.current;
    if (!el || typeof el.scrollIntoView !== 'function') {
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [currentStepId]);

  const getVisualState = (stepId: string): LadderVisualState => {
    if (stepId === currentStepId) return 'current';
    const status = stepStates[stepId]?.status;
    if (status === 'Completed') return 'completed';
    if (status === 'Skipped') return 'skipped';
    return 'pending';
  };

  const getStatusDescriptor = (stepId: string): string => {
    const status = stepStates[stepId]?.status;
    if (status === 'Completed') return 'completed';
    if (status === 'Skipped') return 'skipped';
    return 'upcoming';
  };

  return (
    <nav
      aria-label="Instruction steps"
      data-testid="instruction-ladder"
      className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1"
    >
      <ol className="flex flex-row items-center gap-0 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-2 shadow-[var(--shadow-subtle)] lg:flex-col lg:items-center lg:overflow-x-visible lg:px-1.5 lg:py-3">
        {steps.map((step, index) => {
          const isCurrent = step.stepId === currentStepId;
          const persistedStatus = stepStates[step.stepId]?.status;
          const visualState = getVisualState(step.stepId);
          const hasExpiredTimer = hasExpiredTimerForTask(timerStates, step.stepId);
          const hasActiveTimer = hasActiveTimerForStep(timerStates, step.stepId);
          const isLast = index === steps.length - 1;

          const statusWord = getStatusDescriptor(step.stepId);
          const ariaLabel = isCurrent
            ? `Step ${step.order}, current step, ${statusWord}`
            : `Step ${step.order}, ${statusWord}`;

          // Node circle styling by exact 4 approved visual states
          const nodeClasses =
            visualState === 'current'
              ? 'border-2 border-[var(--cb-terracotta-600)] bg-[var(--cb-progress-gold-start)] text-[var(--color-text-primary)] ring-2 ring-[var(--cb-progress-gold-end)]/60 shadow-[var(--shadow-subtle)] font-bold'
              : visualState === 'completed'
                ? 'border-2 border-[var(--cb-sage-600)] bg-[var(--cb-sage-600)] text-white font-semibold hover:bg-[var(--cb-sage-700)]'
                : visualState === 'skipped'
                  ? 'border-2 border-dashed border-[var(--color-text-muted)] bg-[var(--cb-beige-100)] text-[var(--color-text-muted)] font-medium hover:bg-[var(--cb-beige-200)]'
                  : 'border border-[var(--color-border-strong)] bg-[var(--cb-beige-200)] text-[var(--color-text-secondary)] font-medium hover:bg-[var(--cb-cream-100)] hover:text-[var(--color-text-primary)]';

          // Connector stem color between node i and node i+1
          const connectorClasses =
            persistedStatus === 'Completed'
              ? 'bg-[var(--cb-sage-500)]'
              : persistedStatus === 'Skipped'
                ? 'border-t-2 border-dashed border-[var(--color-text-muted)]/60 lg:border-t-0 lg:border-l-2 bg-transparent'
                : 'bg-[var(--cb-beige-300)]';

          return (
            <li
              key={step.stepId}
              className="flex shrink-0 flex-row items-center lg:flex-col"
            >
              <button
                ref={isCurrent ? activeButtonRef : undefined}
                type="button"
                data-testid={`ladder-step-${step.order}`}
                data-step-state={visualState}
                data-persisted-status={statusWord}
                aria-label={ariaLabel}
                aria-current={isCurrent ? 'step' : undefined}
                title={ariaLabel}
                onClick={() => onSelectStep(step.stepId)}
                className="group relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
              >
                <span
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full text-xs tabular-nums transition-colors duration-150 motion-reduce:transition-none ${nodeClasses}`}
                >
                  <span>{step.order}</span>

                  {/* Subtle non-color micro-badge when current step is ALSO already completed or skipped */}
                  {isCurrent && persistedStatus === 'Completed' && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--cb-sage-600)] text-white shadow-xs"
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                  {persistedStatus === 'Skipped' && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--color-text-muted)] bg-[var(--cb-cream-100)] text-[var(--color-text-muted)]"
                    >
                      <Slash className="h-2.5 w-2.5" strokeWidth={2.5} />
                    </span>
                  )}

                  {/* Subtle timer presence pip (neon-blue if expired, terracotta if running/paused) */}
                  {hasExpiredTimer ? (
                    <span
                      data-testid={`ladder-timer-expired-dot-${step.order}`}
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[var(--cb-timer-expired-blue)]"
                    />
                  ) : hasActiveTimer ? (
                    <span
                      data-testid={`ladder-timer-dot-${step.order}`}
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[var(--cb-terracotta-500)]"
                    />
                  ) : null}
                </span>
              </button>

              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`h-0.5 w-3 shrink-0 lg:h-3 lg:w-0.5 ${connectorClasses}`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
