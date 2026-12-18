import { useState } from 'react';
import { Play, Timer } from 'lucide-react';
import { Button } from '@/components/ui';
import type { SnapshotStep } from '@/database/types';
import {
  DEFAULT_TIMER_MINUTES,
  MAX_TIMER_DURATION_SECONDS,
  TIMER_PRESET_MINUTES,
} from '@/services/cooking';

export interface StepTimerCreatorProps {
  readonly step: SnapshotStep;
  readonly isSessionActive: boolean;
  readonly isOwner: boolean;
  readonly onCreateAndStartTimer: (stepId: string, durationSeconds: number, label?: string) => void;
}

/**
 * Manual instruction-linked timer creation section (`Need a timer for this step?`):
 * - Default selected duration: 5 minutes (05:00).
 * - Quick presets: 5, 10, 15, 20, 30, 45 minutes (selecting a preset updates editable draft
 *   duration ONLY; timer creation always requires an explicit click on Start Timer).
 * - Custom editable minutes and seconds plus optional concise timer label.
 * - Strictly manual in V1 (zero voice-assisted controls or speech recognition).
 */
export function StepTimerCreator({
  step,
  isSessionActive,
  isOwner,
  onCreateAndStartTimer,
}: StepTimerCreatorProps) {
  const [minutesInput, setMinutesInput] = useState<string>(String(DEFAULT_TIMER_MINUTES));
  const [secondsInput, setSecondsInput] = useState<string>('0');
  const [labelInput, setLabelInput] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const canMutate = isOwner && isSessionActive;

  const parsedMinutes = minutesInput.trim() === '' ? 0 : Number.parseInt(minutesInput.trim(), 10);
  const parsedSeconds = secondsInput.trim() === '' ? 0 : Number.parseInt(secondsInput.trim(), 10);

  const handleSelectPreset = (minutes: number) => {
    setFormError(null);
    setMinutesInput(String(minutes));
    setSecondsInput('0');
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canMutate) return;

    const mins = minutesInput.trim() === '' ? 0 : Number.parseInt(minutesInput.trim(), 10);
    const secs = secondsInput.trim() === '' ? 0 : Number.parseInt(secondsInput.trim(), 10);

    if (Number.isNaN(mins) || Number.isNaN(secs) || mins < 0 || secs < 0 || secs > 59) {
      setFormError('Enter valid non-negative minutes and 0–59 seconds.');
      return;
    }

    const totalSeconds = mins * 60 + secs;
    if (totalSeconds <= 0 || totalSeconds > MAX_TIMER_DURATION_SECONDS) {
      setFormError('Enter a timer duration between 1 second and 24 hours.');
      return;
    }

    setFormError(null);
    const customLabel = labelInput.trim() || undefined;
    onCreateAndStartTimer(step.stepId, totalSeconds, customLabel);
    // Reset cleanly back to the 5-minute default so the user can create another timer if needed
    setMinutesInput(String(DEFAULT_TIMER_MINUTES));
    setSecondsInput('0');
    setLabelInput('');
  };

  return (
    <section
      aria-labelledby="step-timer-creator-heading"
      data-testid="step-timer-creator"
      className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-[var(--color-accent-highlight)]" aria-hidden="true" />
          <h3
            id="step-timer-creator-heading"
            className="text-sm font-semibold text-[var(--color-text-primary)]"
          >
            Need a timer for this step?
          </h3>
        </div>
        <span className="text-xs text-[var(--color-text-muted)]">
          Linked to Step {step.order} · runs while you navigate
        </span>
      </div>

      {/* Quick duration presets: 5, 10, 15, 20, 30, 45 minutes (explicit Start Timer still required) */}
      <div
        role="group"
        aria-label="Quick timer duration presets"
        className="flex flex-wrap items-center gap-1.5"
      >
        {TIMER_PRESET_MINUTES.map((mins) => {
          const isSelected = parsedMinutes === mins && parsedSeconds === 0;
          return (
            <button
              key={mins}
              type="button"
              data-testid={`timer-preset-${mins}m`}
              aria-pressed={isSelected}
              disabled={!canMutate}
              onClick={() => handleSelectPreset(mins)}
              className={`min-h-10 cursor-pointer rounded-[var(--radius-pill)] border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 ${
                isSelected
                  ? 'border-[var(--color-accent-primary-hover)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] shadow-xs'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-cream-100)]'
              }`}
            >
              {mins} min
            </button>
          );
        })}
      </div>

      {/* Editable custom duration (Minutes & Seconds), optional timer name, and explicit Start Timer */}
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1 text-xs font-medium text-[var(--color-text-primary)]">
            Minutes
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={1440}
              value={minutesInput}
              disabled={!canMutate}
              onChange={(e) => {
                setFormError(null);
                setMinutesInput(e.target.value);
              }}
              aria-label="Timer minutes"
              className="min-h-11 w-22 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm tabular-nums text-[var(--color-text-primary)] disabled:opacity-60"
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
              disabled={!canMutate}
              onChange={(e) => {
                setFormError(null);
                setSecondsInput(e.target.value);
              }}
              aria-label="Timer seconds"
              className="min-h-11 w-22 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm tabular-nums text-[var(--color-text-primary)] disabled:opacity-60"
            />
          </label>

          <label className="flex min-w-[140px] flex-1 flex-col gap-1 text-xs font-medium text-[var(--color-text-primary)]">
            Timer name (optional)
            <input
              type="text"
              maxLength={80}
              value={labelInput}
              disabled={!canMutate}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder={`Step ${step.order} Timer`}
              aria-label="Timer name"
              className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-text-primary)] disabled:opacity-60"
            />
          </label>

          <Button
            type="submit"
            variant="primary"
            size="md"
            data-testid="start-step-timer-button"
            disabled={!canMutate}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Start Timer
          </Button>
        </div>

        {formError && (
          <p role="alert" className="text-xs font-medium text-[var(--color-status-danger-hover)]">
            {formError}
          </p>
        )}
      </form>
    </section>
  );
}
