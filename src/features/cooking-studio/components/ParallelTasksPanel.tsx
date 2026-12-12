import { useState } from 'react';
import {
  AlarmClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Pause,
  Play,
  SkipForward,
  Timer,
} from 'lucide-react';
import { Badge, Button, Surface } from '@/components/ui';
import type {
  CookingSessionRecipeSnapshot,
  SnapshotTask,
  TaskStateRecord,
  TimerStateRecord,
} from '@/database/types';
import {
  formatTimerDuration,
  getTaskDisplayTitle,
  hasExpiredTimerForTask,
  isTaskStopwatchEligible,
} from '@/services/cooking';

export interface ParallelTasksPanelProps {
  readonly snapshot: CookingSessionRecipeSnapshot;
  readonly tasks: readonly SnapshotTask[];
  readonly taskStates: Readonly<Record<string, TaskStateRecord>>;
  readonly timerStates: Readonly<Record<string, TimerStateRecord>>;
  readonly currentTaskId: string | null;
  readonly isOwner: boolean;
  readonly isSessionActive: boolean;
  readonly onSelectTask: (taskId: string) => void;
  readonly onPauseTimer: (timerId: string) => void;
  readonly onResumeTimer: (timerId: string) => void;
  readonly onPauseStopwatch: (taskId: string) => void;
  readonly onResumeStopwatch: (taskId: string) => void;
}

/**
 * Dynamic Parallel Tasks Panel (Stage 7 UX Spec §2.4, §4; S7-UX-D3 Option A):
 * - Permanent single-task instruction sidebar removed completely.
 * - Shows ONLY non-focused parallel / workable tasks (Expired pinned first with independent
 *   neon-blue blinking glow, then Active, then Ready).
 * - Completed and Skipped tasks never clutter the active panel (accessible via collapsed disclosure).
 * - Provides one-tap switch-to-main AND compact accessible Pause/Resume controls.
 */
export function ParallelTasksPanel({
  tasks,
  taskStates,
  timerStates,
  currentTaskId,
  isOwner,
  isSessionActive,
  onSelectTask,
  onPauseTimer,
  onResumeTimer,
  onPauseStopwatch,
  onResumeStopwatch,
}: ParallelTasksPanelProps) {
  const [showFinished, setShowFinished] = useState(false);

  if (tasks.length <= 1) {
    return null;
  }

  const canMutate = isOwner && isSessionActive;

  const otherTasks = tasks.filter((t) => t.taskId !== currentTaskId);

  const parallelCards = otherTasks
    .filter((t) => {
      const status = taskStates[t.taskId]?.status ?? 'Waiting';
      return (
        status === 'Active' || status === 'Ready' || hasExpiredTimerForTask(timerStates, t.taskId)
      );
    })
    .sort((a, b) => {
      const aExp = hasExpiredTimerForTask(timerStates, a.taskId) ? 0 : 1;
      const bExp = hasExpiredTimerForTask(timerStates, b.taskId) ? 0 : 1;
      if (aExp !== bExp) return aExp - bExp;
      const aStatus = taskStates[a.taskId]?.status === 'Active' ? 0 : 1;
      const bStatus = taskStates[b.taskId]?.status === 'Active' ? 0 : 1;
      if (aStatus !== bStatus) return aStatus - bStatus;
      return a.order - b.order;
    });

  const finishedTasks = otherTasks.filter((t) => {
    const status = taskStates[t.taskId]?.status;
    return status === 'Completed' || status === 'Skipped';
  });

  if (parallelCards.length === 0 && finishedTasks.length === 0) {
    return null;
  }

  const activeCount = parallelCards.filter((t) => taskStates[t.taskId]?.status === 'Active').length;
  const expiredCount = parallelCards.filter((t) =>
    hasExpiredTimerForTask(timerStates, t.taskId),
  ).length;

  return (
    <aside
      aria-label="Parallel tasks panel"
      data-testid="parallel-tasks-panel"
      className="cb-studio-panel-enter space-y-3"
    >
      <Surface variant="card" className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[var(--color-text-primary)]">
            Parallel Tasks
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {expiredCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--cb-timer-expired-blue)] bg-[var(--cb-timer-expired-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--cb-timer-expired-text)]">
                <AlarmClock className="h-3 w-3" aria-hidden="true" />
                {expiredCount} expired
              </span>
            )}
            {activeCount > 0 && <Badge tone="green">{activeCount} active</Badge>}
          </div>
        </div>

        {parallelCards.length > 0 ? (
          <ul className="space-y-2.5" aria-label="Active and ready parallel tasks">
            {parallelCards.map((task) => {
              const state = taskStates[task.taskId];
              const status = state?.status ?? 'Ready';
              const isExpired = hasExpiredTimerForTask(timerStates, task.taskId);
              const stopwatchEligible = isTaskStopwatchEligible(task);
              const elapsedSec = state?.stopwatchElapsedSeconds ?? 0;

              const taskTimers = Object.values(timerStates).filter((t) => t.taskId === task.taskId);
              const primaryTimer =
                taskTimers.find((t) => t.status === 'Expired') ??
                taskTimers.find((t) => t.status === 'Running') ??
                taskTimers.find((t) => t.status === 'Paused') ??
                null;

              const statusLabel = isExpired
                ? 'Expired'
                : primaryTimer?.status === 'Running'
                  ? 'Running'
                  : primaryTimer?.status === 'Paused'
                    ? 'Paused'
                    : status === 'Active' && stopwatchEligible && state?.stopwatchRunning
                      ? 'Running'
                      : status === 'Active' && stopwatchEligible
                        ? 'Paused'
                        : status;

              return (
                <li
                  key={task.taskId}
                  data-testid={`parallel-task-card-${task.taskId}`}
                  data-timer-expired={isExpired ? 'true' : 'false'}
                  className={`cb-studio-panel-enter rounded-[var(--radius-md)] border-2 p-3 transition-colors ${
                    isExpired
                      ? 'cb-task-expired-glow'
                      : status === 'Active'
                        ? 'border-[var(--cb-sage-300)] bg-[var(--cb-cream-100)] shadow-[var(--shadow-subtle)]'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] hover:bg-[var(--cb-beige-100)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.taskId)}
                      aria-label={`Switch to Step ${task.order}: ${getTaskDisplayTitle(task)}`}
                      className="min-h-11 min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                    >
                      <span className="block text-[11px] font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                        Step {task.order}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
                        {isExpired ? (
                          <AlarmClock
                            className="h-4 w-4 shrink-0 text-[var(--cb-timer-expired-blue)]"
                            aria-hidden="true"
                          />
                        ) : status === 'Active' ? (
                          <Flame
                            className="h-4 w-4 shrink-0 text-[var(--cb-saffron-600)]"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="truncate">{getTaskDisplayTitle(task)}</span>
                      </span>
                    </button>

                    {isExpired ? (
                      <span className="shrink-0 rounded-[var(--radius-pill)] border border-[var(--cb-timer-expired-blue)] bg-[var(--cb-timer-expired-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--cb-timer-expired-text)]">
                        Expired
                      </span>
                    ) : (
                      <Badge
                        tone={
                          statusLabel === 'Running'
                            ? 'green'
                            : statusLabel === 'Paused'
                              ? 'warning'
                              : 'terracotta'
                        }
                      >
                        {statusLabel}
                      </Badge>
                    )}
                  </div>

                  {/* Live countdown / stopwatch row + compact Pause/Resume controls */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)]/70 pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {primaryTimer && (
                        <span
                          data-testid={`parallel-timer-${task.taskId}`}
                          className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                            primaryTimer.status === 'Expired'
                              ? 'bg-[var(--cb-timer-expired-blue)] text-white'
                              : 'bg-[var(--cb-beige-200)] text-[var(--color-text-primary)]'
                          }`}
                        >
                          <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatTimerDuration(primaryTimer.remainingSeconds)}
                        </span>
                      )}

                      {status === 'Active' && stopwatchEligible && (
                        <span
                          data-testid={`parallel-stopwatch-${task.taskId}`}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--cb-success-bg)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--cb-sage-700)] tabular-nums"
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatTimerDuration(elapsedSec)}
                        </span>
                      )}

                      {!primaryTimer && !(status === 'Active' && stopwatchEligible) && (
                        <span className="text-xs text-[var(--color-text-muted)]">
                          Tap to open in main workspace
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {primaryTimer && primaryTimer.status === 'Running' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!isOwner}
                          aria-label={`Pause timer for ${getTaskDisplayTitle(task)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPauseTimer(primaryTimer.timerId);
                          }}
                        >
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                      {primaryTimer && primaryTimer.status === 'Paused' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!canMutate}
                          aria-label={`Resume timer for ${getTaskDisplayTitle(task)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onResumeTimer(primaryTimer.timerId);
                          }}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                      {!primaryTimer && status === 'Active' && stopwatchEligible && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!canMutate}
                          aria-label={
                            state?.stopwatchRunning
                              ? `Pause stopwatch for ${getTaskDisplayTitle(task)}`
                              : `Resume stopwatch for ${getTaskDisplayTitle(task)}`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            if (state?.stopwatchRunning) {
                              onPauseStopwatch(task.taskId);
                            } else {
                              onResumeStopwatch(task.taskId);
                            }
                          }}
                        >
                          {state?.stopwatchRunning ? (
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-[var(--color-text-muted)]">No other active tasks right now.</p>
        )}

        {/* Decluttered collapsible finished tasks disclosure (for optional inspection/Undo) */}
        {finishedTasks.length > 0 && (
          <div className="border-t border-[var(--color-border-subtle)] pt-2">
            <button
              type="button"
              onClick={() => setShowFinished((prev) => !prev)}
              aria-expanded={showFinished}
              className="flex min-h-10 w-full cursor-pointer items-center justify-between text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              <span>Finished Tasks ({finishedTasks.length})</span>
              {showFinished ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            {showFinished && (
              <ul className="mt-2 space-y-1.5" aria-label="Finished tasks">
                {finishedTasks.map((task) => {
                  const status = taskStates[task.taskId]?.status;
                  return (
                    <li key={task.taskId}>
                      <button
                        type="button"
                        onClick={() => onSelectTask(task.taskId)}
                        className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-2.5 py-1.5 text-left text-xs text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)]"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          {status === 'Completed' ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 text-[var(--cb-sage-600)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <SkipForward
                              className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{getTaskDisplayTitle(task)}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">
                          {status}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </Surface>
    </aside>
  );
}
