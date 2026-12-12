import { useState } from 'react';
import { Pause, Play, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import type { SnapshotTask, TimerStateRecord } from '@/database/types';
import {
  formatTimerDuration,
  getTaskDisplayTitle,
  MAX_TIMER_DURATION_SECONDS,
} from '@/services/cooking';

export interface TaskTimerControlsProps {
  readonly task: SnapshotTask;
  readonly linkedTimers: readonly TimerStateRecord[];
  readonly isSessionActive: boolean;
  readonly isOwner: boolean;
  readonly onCreateAndStartTimer: (taskId: string, durationSeconds: number) => void;
  readonly onStartTimer: (timerId: string) => void;
  readonly onPauseTimer: (timerId: string) => void;
  readonly onResumeTimer: (timerId: string) => void;
  readonly onResetTimer: (timerId: string) => void;
  readonly onCancelTimer: (timerId: string) => void;
}

/**
 * S7-D1, D13 & UX-D4 Optional Task-Linked Countdown Controls:
 * - Strictly linked to `task.taskId` (zero standalone timers).
 * - Never pre-fills invented or sentence-extracted countdowns on segmented prose (UX-D4).
 * - Stays quiet and collapsed as a single "Add optional countdown" trigger when no timers
 *   exist on the task, avoiding empty timer clutter.
 */
export function TaskTimerControls({
  task,
  linkedTimers,
  isSessionActive,
  isOwner,
  onCreateAndStartTimer,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onCancelTimer,
}: TaskTimerControlsProps) {
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [minutesInput, setMinutesInput] = useState('');
  const [secondsInput, setSecondsInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const canMutate = isOwner && isSessionActive;

  const handleSubmitCustom = (event: React.FormEvent) => {
    event.preventDefault();
    const mins = minutesInput.trim() === '' ? 0 : Number.parseInt(minutesInput.trim(), 10);
    const secs = secondsInput.trim() === '' ? 0 : Number.parseInt(secondsInput.trim(), 10);
    if (Number.isNaN(mins) || Number.isNaN(secs) || mins < 0 || secs < 0 || secs > 59) {
      setFormError('Enter valid non-negative minutes and 0–59 seconds.');
      return;
    }
    const total = mins * 60 + secs;
    if (total <= 0 || total > MAX_TIMER_DURATION_SECONDS) {
      setFormError('Enter a timer duration between 1 second and 24 hours.');
      return;
    }
    setFormError(null);
    setMinutesInput('');
    setSecondsInput('');
    setShowCustomForm(false);
    onCreateAndStartTimer(task.taskId, total);
  };

  // Compact quiet trigger when no countdown timers exist and no authored duration is present
  if (linkedTimers.length === 0 && task.durationSeconds === null && !showCustomForm) {
    return (
      <div className="flex items-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!canMutate}
          onClick={() => {
            setFormError(null);
            setShowCustomForm(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add optional countdown
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-[var(--cb-saffron-600)]" aria-hidden="true" />
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">
            Optional Countdown
          </span>
          {task.durationSeconds !== null && (
            <Badge tone="neutral">
              Recipe duration: {formatTimerDuration(task.durationSeconds)}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {task.durationSeconds !== null && linkedTimers.length === 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!canMutate}
              onClick={() => onCreateAndStartTimer(task.taskId, task.durationSeconds!)}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Start {formatTimerDuration(task.durationSeconds)} Timer
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!canMutate}
            onClick={() => {
              setFormError(null);
              setShowCustomForm((prev) => !prev);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showCustomForm ? 'Cancel' : 'Add optional countdown'}
          </Button>
        </div>
      </div>

      {showCustomForm && (
        <form
          onSubmit={handleSubmitCustom}
          className="space-y-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3"
        >
          <p className="text-xs text-[var(--color-text-secondary)]">
            Set an optional countdown for {getTaskDisplayTitle(task)} (does not auto-complete the
            task).
          </p>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--color-text-primary)]">
              Minutes
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={1440}
                value={minutesInput}
                onChange={(e) => setMinutesInput(e.target.value)}
                placeholder="0"
                aria-label="Timer minutes"
                className="min-h-11 w-24 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-text-primary)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--color-text-primary)]">
              Seconds
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                value={secondsInput}
                onChange={(e) => setSecondsInput(e.target.value)}
                placeholder="0"
                aria-label="Timer seconds"
                className="min-h-11 w-24 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-text-primary)]"
              />
            </label>
            <Button type="submit" variant="primary" size="sm" disabled={!canMutate}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Start Countdown
            </Button>
          </div>
          {formError && (
            <p role="alert" className="text-xs font-medium text-[var(--cb-error-text)]">
              {formError}
            </p>
          )}
        </form>
      )}

      {linkedTimers.length > 0 && (
        <ul className="space-y-2">
          {linkedTimers.map((timer) => (
            <li
              key={timer.timerId}
              data-testid={`task-timer-${timer.timerId}`}
              className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
                  {formatTimerDuration(timer.remainingSeconds)}
                </span>
                <div className="space-y-0.5">
                  <Badge
                    tone={
                      timer.status === 'Running'
                        ? 'green'
                        : timer.status === 'Expired'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {timer.status}
                  </Badge>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Total {formatTimerDuration(timer.totalDurationSeconds)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {timer.status === 'Running' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!isOwner}
                    onClick={() => onPauseTimer(timer.timerId)}
                  >
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    Pause
                  </Button>
                )}
                {timer.status === 'Paused' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!canMutate}
                    onClick={() => onResumeTimer(timer.timerId)}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Resume
                  </Button>
                )}
                {timer.status === 'Idle' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!canMutate}
                    onClick={() => onStartTimer(timer.timerId)}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Start
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!isOwner}
                  onClick={() => onResetTimer(timer.timerId)}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!isOwner}
                  onClick={() => onCancelTimer(timer.timerId)}
                  aria-label="Cancel timer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
