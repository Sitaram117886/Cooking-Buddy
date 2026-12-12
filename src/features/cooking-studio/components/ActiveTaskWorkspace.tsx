import {
  AlarmClock,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { Badge, Button, Surface } from '@/components/ui';
import type {
  SnapshotStep,
  SnapshotTask,
  TaskStateRecord,
  TimerStateRecord,
} from '@/database/types';
import {
  formatTimerDuration,
  getTaskDisplayTitle,
  isTaskStopwatchEligible,
} from '@/services/cooking';
import { TaskTimerControls } from './TaskTimerControls';

export interface ActiveTaskWorkspaceProps {
  readonly task: SnapshotTask;
  readonly taskSteps: readonly SnapshotStep[];
  readonly taskState: TaskStateRecord;
  readonly totalTasks: number;
  readonly blockingDependencyLabels: readonly string[];
  readonly linkedTimers: readonly TimerStateRecord[];
  readonly hasExpiredTimer: boolean;
  readonly tips: readonly string[];
  readonly warnings: readonly string[];
  readonly isSessionActive: boolean;
  readonly isOwner: boolean;
  readonly canGoPreviousTask: boolean;
  readonly canGoNextAvailableTask: boolean;
  readonly undoBlockedReason: string | null;
  readonly onStartTask: (taskId: string) => void;
  readonly onPauseStopwatch: (taskId: string) => void;
  readonly onResumeStopwatch: (taskId: string) => void;
  readonly onPrevInstruction: (taskId: string) => void;
  readonly onNextInstruction: (taskId: string) => void;
  readonly onCompleteTask: (taskId: string) => void;
  readonly onRequestSkipTask: (taskId: string) => void;
  readonly onUndoTask: (taskId: string) => void;
  readonly onPreviousTask: () => void;
  readonly onNextAvailableTask: () => void;
  readonly onCreateAndStartTimer: (taskId: string, durationSeconds: number) => void;
  readonly onStartTimer: (timerId: string) => void;
  readonly onPauseTimer: (timerId: string) => void;
  readonly onResumeTimer: (timerId: string) => void;
  readonly onResetTimer: (timerId: string) => void;
  readonly onCancelTimer: (timerId: string) => void;
}

const STATUS_BADGE_TONE = {
  Active: 'green',
  Ready: 'terracotta',
  Waiting: 'warning',
  Completed: 'green',
  Skipped: 'neutral',
} as const;

export function ActiveTaskWorkspace({
  task,
  taskSteps,
  taskState,
  totalTasks,
  blockingDependencyLabels,
  linkedTimers,
  hasExpiredTimer,
  tips,
  warnings,
  isSessionActive,
  isOwner,
  canGoPreviousTask,
  canGoNextAvailableTask,
  undoBlockedReason,
  onStartTask,
  onPauseStopwatch,
  onResumeStopwatch,
  onPrevInstruction,
  onNextInstruction,
  onCompleteTask,
  onRequestSkipTask,
  onUndoTask,
  onPreviousTask,
  onNextAvailableTask,
  onCreateAndStartTimer,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onCancelTimer,
}: ActiveTaskWorkspaceProps) {
  const isReady = taskState.status === 'Ready';
  const isActive = taskState.status === 'Active';
  const isTerminal = taskState.status === 'Completed' || taskState.status === 'Skipped';
  const canMutate = isOwner && isSessionActive;
  const stopwatchEligible = isTaskStopwatchEligible(task);

  const stepCount = taskSteps.length;
  const safeIdx =
    stepCount > 0
      ? Math.min(Math.max(0, taskState.currentInstructionIndex ?? 0), stepCount - 1)
      : 0;
  const activeStep = taskSteps[safeIdx];
  const isFirstInstruction = safeIdx === 0;
  const isLastInstruction = stepCount <= 1 || safeIdx === stepCount - 1;
  const elapsedSec = taskState.stopwatchElapsedSeconds ?? 0;

  return (
    <Surface
      key={task.taskId}
      variant="elevated"
      data-testid="main-task-workspace"
      data-task-id={task.taskId}
      data-timer-expired={hasExpiredTimer ? 'true' : 'false'}
      className={`cb-studio-panel-enter space-y-5 border-2 p-5 sm:p-7 ${
        hasExpiredTimer ? 'cb-task-expired-glow' : 'border-transparent'
      }`}
    >
      {/* Task Heading & Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {totalTasks > 1 ? (
              <span className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                Step {task.order} of {totalTasks}
              </span>
            ) : (
              <span className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                Guided Cooking
              </span>
            )}
            <Badge tone={STATUS_BADGE_TONE[taskState.status]}>{taskState.status}</Badge>
            {hasExpiredTimer && (
              <span
                role="status"
                data-testid="main-task-expired-badge"
                className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--cb-timer-expired-blue)] bg-[var(--cb-timer-expired-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--cb-timer-expired-text)]"
              >
                <AlarmClock className="h-3.5 w-3.5" aria-hidden="true" />
                Timer Finished — Action Needed
              </span>
            )}
          </div>
          <h2 className="font-[family-name:var(--font-heading)] text-xl font-bold text-[var(--color-text-primary)] sm:text-2xl">
            {getTaskDisplayTitle(task)}
          </h2>
        </div>

        {/* UX-D3 Automatic Monotonic Stopwatch (ONLY for Active stopwatch-eligible tasks!) */}
        {isActive && stopwatchEligible && (
          <div
            data-testid="task-stopwatch"
            className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--cb-sage-300)] bg-[var(--cb-success-bg)] px-3.5 py-2"
          >
            <Clock className="h-4 w-4 text-[var(--cb-sage-700)]" aria-hidden="true" />
            <div className="leading-tight">
              <span className="block text-[10px] font-semibold tracking-wide text-[var(--cb-sage-700)] uppercase">
                {taskState.stopwatchRunning ? 'Elapsed' : 'Paused'}
              </span>
              <span
                data-testid="task-stopwatch-value"
                className="font-mono text-xl font-bold text-[var(--color-text-primary)] tabular-nums"
              >
                {formatTimerDuration(elapsedSec)}
              </span>
            </div>
            {canMutate && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={taskState.stopwatchRunning ? 'Pause stopwatch' : 'Resume stopwatch'}
                onClick={() =>
                  taskState.stopwatchRunning
                    ? onPauseStopwatch(task.taskId)
                    : onResumeStopwatch(task.taskId)
                }
              >
                {taskState.stopwatchRunning ? (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Waiting dependency blocker */}
      {taskState.status === 'Waiting' && blockingDependencyLabels.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--cb-warning-border)] bg-[var(--cb-warning-bg)] px-3.5 py-2.5 text-sm text-[var(--cb-warning-text)]"
        >
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Waiting for prerequisite{blockingDependencyLabels.length > 1 ? 's' : ''}:{' '}
            <strong>{blockingDependencyLabels.join(', ')}</strong>.
          </span>
        </div>
      )}

      {/* Focused Single-Instruction Reading Surface (UX-D2) */}
      <div
        data-testid="active-instruction-card"
        className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-5 sm:p-6"
      >
        {stepCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              data-testid="instruction-counter"
              className="text-xs font-semibold tracking-wider text-[var(--cb-terracotta-700)] uppercase"
            >
              Instruction {safeIdx + 1} of {stepCount}
            </span>
            {stepCount > 1 && (
              <div className="flex items-center gap-1" aria-hidden="true">
                {taskSteps.map((s, idx) => (
                  <span
                    key={s.stepId}
                    className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                      idx === safeIdx
                        ? 'w-5 bg-[var(--cb-saffron-600)]'
                        : idx < safeIdx
                          ? 'w-2 bg-[var(--cb-sage-500)]'
                          : 'w-2 bg-[var(--cb-beige-300)]'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <p
          data-testid="active-instruction-text"
          className="text-lg leading-relaxed font-medium text-[var(--color-text-primary)] sm:text-[1.35rem] sm:leading-[1.65]"
        >
          {activeStep?.text ?? 'Follow this recipe task carefully.'}
        </p>

        {/* Per-Task Instruction Prev / Next controls when this task has > 1 instruction */}
        {stepCount > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3.5">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isFirstInstruction}
              onClick={() => onPrevInstruction(task.taskId)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous Instruction
            </Button>

            {!isLastInstruction ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => onNextInstruction(task.taskId)}
              >
                Next Instruction
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <span className="text-xs font-medium text-[var(--cb-sage-700)]">
                Final instruction in this task
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tips & Warnings if authored */}
      {warnings.length > 0 && (
        <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--cb-warning-border)] bg-[var(--cb-warning-bg)] p-3 text-sm text-[var(--cb-warning-text)]">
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
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cb-saffron-600)]"
                aria-hidden="true"
              />
              <span>{tip}</span>
            </p>
          ))}
        </div>
      )}

      {/* Optional Countdown Timer Controls — ONLY for stopwatch-eligible tasks (UX-D3 + UX-D4) */}
      {!isTerminal && stopwatchEligible && (isActive || linkedTimers.length > 0) && (
        <TaskTimerControls
          task={task}
          linkedTimers={linkedTimers}
          isSessionActive={isSessionActive}
          isOwner={isOwner}
          onCreateAndStartTimer={onCreateAndStartTimer}
          onStartTimer={onStartTimer}
          onPauseTimer={onPauseTimer}
          onResumeTimer={onResumeTimer}
          onResetTimer={onResetTimer}
          onCancelTimer={onCancelTimer}
        />
      )}

      {/* Undo blocked explanation */}
      {isTerminal && undoBlockedReason && (
        <p
          role="status"
          data-testid="undo-blocked-reason"
          className="rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-3 py-2 text-xs text-[var(--color-text-secondary)]"
        >
          {undoBlockedReason}
        </p>
      )}

      {/* Primary Task Lifecycle Actions (UX-D1 & UX-D3) */}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--color-border-subtle)] pt-4">
        {isReady && (
          <>
            <Button
              type="button"
              variant="primary"
              size="lg"
              data-testid="start-task-button"
              disabled={!canMutate}
              onClick={() => onStartTask(task.taskId)}
              className="flex-1 sm:flex-none"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Start Task
            </Button>
            {totalTasks > 1 && canGoNextAvailableTask && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                data-testid="next-task-button"
                onClick={onNextAvailableTask}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            <Button
              type="button"
              variant="caution"
              size="lg"
              disabled={!canMutate}
              onClick={() => onRequestSkipTask(task.taskId)}
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
              Skip Task
            </Button>
          </>
        )}

        {isActive && (
          <>
            <Button
              type="button"
              variant="positive"
              size="lg"
              data-testid="finish-task-button"
              disabled={!canMutate}
              onClick={() => onCompleteTask(task.taskId)}
              className="flex-1 sm:flex-none"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Complete Task
            </Button>
            {totalTasks > 1 && canGoNextAvailableTask && (
              <Button
                type="button"
                variant="primary"
                size="lg"
                data-testid="next-task-button"
                onClick={onNextAvailableTask}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            <Button
              type="button"
              variant="caution"
              size="lg"
              disabled={!canMutate}
              onClick={() => onRequestSkipTask(task.taskId)}
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
              Skip Task
            </Button>
          </>
        )}

        {isTerminal && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={!canMutate || Boolean(undoBlockedReason)}
            onClick={() => onUndoTask(task.taskId)}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Undo {taskState.status}
          </Button>
        )}
      </div>

      {/* Multi-task Previous / Next Available navigation (hidden on single-task recipes) */}
      {totalTasks > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={!canGoPreviousTask}
            onClick={onPreviousTask}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous Task
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={!canGoNextAvailableTask}
            onClick={onNextAvailableTask}
          >
            Next Available Task
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </Surface>
  );
}
