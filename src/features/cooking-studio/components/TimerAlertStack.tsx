import { AlarmClock, Bell, BellOff, Eye, Volume2, X } from 'lucide-react';
import { Button } from '@/components/ui';
import type {
  BrowserNotificationPermission,
  SnapshotStep,
  TimerStateRecord,
} from '@/database/types';
import {
  formatTimerDuration,
  getTimerDisplayLabel,
  type TimerAudioStatus,
} from '@/services/cooking';

export interface TimerAlertStackProps {
  readonly expiredTimers: readonly TimerStateRecord[];
  readonly steps: readonly SnapshotStep[];
  readonly snoozeDurationSeconds: number;
  readonly isOwner: boolean;
  readonly audioStatus: TimerAudioStatus;
  readonly browserNotificationPermission: BrowserNotificationPermission;
  readonly onDismissTimer: (timerId: string) => void;
  readonly onSnoozeTimer: (timerId: string) => void;
  readonly onViewStep: (stepId: string) => void;
  readonly onUnlockAudio: () => void;
  readonly onOptInBrowserNotifications: () => void;
}

/**
 * D10 / S7-D3 Dedicated simultaneous timer alert layer (strictly separate from Sonner AppToaster).
 * Displays an independent visible alert card for every expired timer with isolated Dismiss, Snooze,
 * and View Step controls. Timer expiry never auto-completes an instruction or recipe.
 */
export function TimerAlertStack({
  expiredTimers,
  steps,
  snoozeDurationSeconds,
  isOwner,
  audioStatus,
  browserNotificationPermission,
  onDismissTimer,
  onSnoozeTimer,
  onViewStep,
  onUnlockAudio,
  onOptInBrowserNotifications,
}: TimerAlertStackProps) {
  const showPermissionPrompt =
    isOwner && expiredTimers.length > 0 && browserNotificationPermission === 'default';

  if (expiredTimers.length === 0) {
    return null;
  }

  const snoozeMins = Math.max(1, Math.round(snoozeDurationSeconds / 60));

  return (
    <section
      aria-label="Expired timer alerts"
      data-testid="timer-alert-stack"
      className="space-y-2.5"
    >
      {(audioStatus.audioBlocked || audioStatus.audioUnavailable) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] px-3.5 py-2.5 text-xs text-[var(--color-status-warning-hover)]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <BellOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            {audioStatus.audioUnavailable
              ? 'Browser audio synthesis is unavailable — showing visual timer alerts.'
              : 'Alert sound was blocked by browser autoplay policy — visual alerts are active.'}
          </span>
          {audioStatus.audioBlocked && (
            <Button type="button" variant="secondary" size="sm" onClick={onUnlockAudio}>
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Enable Alert Sound
            </Button>
          )}
        </div>
      )}

      {expiredTimers.map((timer) => {
        const originStep = steps.find((s) => s.stepId === timer.taskId);
        const timerLabel = getTimerDisplayLabel(timer, steps);
        const stepBadge = originStep ? `Step ${originStep.order}` : null;

        return (
          <div
            key={timer.timerId}
            role="alert"
            data-testid={`timer-alert-${timer.timerId}`}
            className="cb-task-expired-glow flex flex-col gap-3 rounded-[var(--radius-md)] border-2 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--cb-timer-expired-blue)] text-white">
                <AlarmClock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[var(--color-text-primary)]">
                  Timer finished — {timerLabel}
                  {stepBadge && timer.label ? ` (${stepBadge})` : ''}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Original duration {formatTimerDuration(timer.totalDurationSeconds)}
                  {timer.snoozeCount > 0
                    ? ` · Snoozed ${timer.snoozeCount} ${timer.snoozeCount === 1 ? 'time' : 'times'}`
                    : ''}{' '}
                  · Instruction remains open until you mark it finished.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onViewStep(timer.taskId)}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                View Step
              </Button>
              <Button
                type="button"
                variant="caution"
                size="sm"
                disabled={!isOwner}
                onClick={() => onSnoozeTimer(timer.timerId)}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                Snooze +{snoozeMins}m
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!isOwner}
                onClick={() => onDismissTimer(timer.timerId)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Dismiss
              </Button>
            </div>
          </div>
        );
      })}

      {showPermissionPrompt && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]">
          <span>
            Optional: enable browser notifications for active tabs (closed or suspended tabs cannot
            fire alerts in V1.0).
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onOptInBrowserNotifications}>
            Enable Browser Notifications
          </Button>
        </div>
      )}
    </section>
  );
}
