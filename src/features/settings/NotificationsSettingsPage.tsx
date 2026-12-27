import { useState } from 'react';
import { Bell, RefreshCw, Volume2 } from 'lucide-react';
import { ErrorState, PageSkeleton } from '@/components/common';
import { Badge, Button, Surface } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  isWebAudioSupported,
  playTimerSoundPreviewWithStatus,
  TIMER_SOUND_OPTIONS,
  type TimerSoundPreviewStatus,
} from '@/services/notifications';
import { CapabilityStatusNotice } from './components/CapabilityStatusNotice';
import { SettingsSubpageLayout } from './components/SettingsSubpageLayout';
import { useSettingsData } from './hooks/useSettingsData';

const SNOOZE_PRESETS = [
  { seconds: 30, label: '30 sec' },
  { seconds: 60, label: '1 min (Default)' },
  { seconds: 120, label: '2 mins' },
  { seconds: 300, label: '5 mins' },
] as const;

/**
 * Notifications & Timers subpage (`/settings/notifications`) (Blueprint §8.3, §11, §14.3; D03, D05, D10):
 * - Cooking Studio timer alerts ONLY (meal reminders explicitly deferred from V1.0 per D03).
 * - Web Audio sound preview (`classic_bell`, `gentle_chime`, `kitchen_buzzer`).
 * - Browser Notification permission displayed separately and requested ONLY on explicit user click.
 */
export function NotificationsSettingsPage() {
  useDocumentTitle('Notifications & Timers — Settings');
  const settings = useSettingsData();
  const [isSaving, setIsSaving] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewStatus, setPreviewStatus] = useState<TimerSoundPreviewStatus | null>(null);
  const webAudioSupported = isWebAudioSupported();

  if (settings.isLoading || !settings.notificationSettings) {
    return <PageSkeleton />;
  }

  if (settings.loadError) {
    return (
      <SettingsSubpageLayout
        title="Notifications & Timers"
        description="Manage Cooking Studio timer alert settings."
      >
        <ErrorState
          title="Could not load timer settings"
          message={settings.loadError.message}
          onRetry={() => {
            void settings.refresh();
          }}
        />
      </SettingsSubpageLayout>
    );
  }

  const notif = settings.notificationSettings;

  const runSave = async (patch: Parameters<typeof settings.updateNotificationSettings>[0]) => {
    setIsSaving(true);
    try {
      await settings.updateNotificationSettings(patch);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreviewSound = async () => {
    setIsPreviewing(true);
    try {
      const result = await playTimerSoundPreviewWithStatus(notif.selectedSound, notif.volume);
      setPreviewStatus(result.ok ? null : result.status);
    } finally {
      setIsPreviewing(false);
    }
  };

  const permissionTone =
    settings.browserPermissionFeedback === 'failed'
      ? 'danger'
      : settings.browserPermission === 'granted'
        ? 'green'
        : settings.browserPermission === 'denied'
          ? 'warning'
          : 'neutral';

  const permissionLabel =
    settings.browserPermissionFeedback === 'failed'
      ? 'Request failed'
      : settings.browserPermission === 'granted'
        ? 'Allowed'
        : settings.browserPermission === 'denied'
          ? 'Blocked in browser'
          : settings.browserPermission === 'unsupported'
            ? 'Not supported in this browser'
            : 'Not requested yet';

  return (
    <SettingsSubpageLayout
      title="Notifications & Timers"
      description="Configure Cooking Studio timer sound and visual alerts. V1.0 notifications apply to Cooking Studio timers only."
    >
      {/* 1. Alert Modes & Repeat */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
          Timer Alert Behaviour
        </h2>

        <div className="space-y-3">
          <label
            htmlFor="notif-timer-sound"
            className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-4 py-3"
          >
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
              Timer Sound Alerts
              <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                Play an audio chime when a Cooking Studio timer reaches zero.
              </span>
            </span>
            <input
              id="notif-timer-sound"
              type="checkbox"
              checked={notif.timerSoundEnabled}
              disabled={isSaving}
              onChange={(e) => void runSave({ timerSoundEnabled: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[var(--color-accent-primary)]"
            />
          </label>

          <label
            htmlFor="notif-visual-alerts"
            className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-4 py-3"
          >
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
              Visual Timer Alerts
              <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                Show a prominent in-app visual alert banner when a timer completes.
              </span>
            </span>
            <input
              id="notif-visual-alerts"
              type="checkbox"
              checked={notif.visualAlertsEnabled}
              disabled={isSaving}
              onChange={(e) => void runSave({ visualAlertsEnabled: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[var(--color-accent-primary)]"
            />
          </label>

          <label
            htmlFor="notif-repeat-alert"
            className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-4 py-3"
          >
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
              Repeat Alert Until Acknowledged
              <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                Keep alerting until you dismiss or snooze the expired timer.
              </span>
            </span>
            <input
              id="notif-repeat-alert"
              type="checkbox"
              checked={notif.repeatUntilAcknowledged}
              disabled={isSaving}
              onChange={(e) => void runSave({ repeatUntilAcknowledged: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[var(--color-accent-primary)]"
            />
          </label>
        </div>
      </Surface>

      {/* 2. Sound Selection, Volume & Web Audio Preview */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Alert Sound &amp; Volume
          </h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={isPreviewing}
            disabled={!webAudioSupported}
            onClick={() => void handlePreviewSound()}
            className="gap-1.5"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>Preview Sound</span>
          </Button>
        </div>

        <div className="space-y-2" role="radiogroup" aria-label="Timer alert sound">
          {TIMER_SOUND_OPTIONS.map((sound) => {
            const selected = notif.selectedSound === sound.id;
            return (
              <label
                key={sound.id}
                htmlFor={`timer-sound-${sound.id}`}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border px-4 py-2.5 transition-colors ${
                  selected
                    ? 'border-[var(--color-accent-primary)] bg-[var(--cb-cream-100)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] hover:bg-[var(--cb-cream-100)]'
                }`}
              >
                <input
                  id={`timer-sound-${sound.id}`}
                  type="radio"
                  name="selectedSound"
                  value={sound.id}
                  checked={selected}
                  disabled={isSaving}
                  onChange={() => void runSave({ selectedSound: sound.id })}
                  className="h-4 w-4 accent-[var(--color-accent-primary)]"
                />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {sound.label}
                  <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                    {sound.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-sm">
            <label
              htmlFor="timer-volume-slider"
              className="font-semibold text-[var(--color-text-primary)]"
            >
              Alert Volume
            </label>
            <span className="font-medium text-[var(--color-text-secondary)]">{notif.volume}%</span>
          </div>
          <input
            id="timer-volume-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={notif.volume}
            disabled={isSaving}
            onChange={(e) => {
              const nextVol = Number.parseInt(e.target.value, 10);
              if (nextVol > 0 && previewStatus === 'muted') {
                setPreviewStatus(null);
              }
              void runSave({ volume: nextVol });
            }}
            className="h-2 w-full cursor-pointer accent-[var(--color-accent-primary)]"
          />
        </div>

        {!webAudioSupported && (
          <CapabilityStatusNotice
            tone="info"
            categoryLabel="Browser Capability"
            title="Timer sound playback is not supported in this browser"
            description="Your browser does not support the Web Audio API needed for timer chimes. Visual Timer Alerts continue working normally in Cooking Studio."
            testId="web-audio-unsupported-notice"
          />
        )}

        {webAudioSupported && previewStatus === 'muted' && (
          <CapabilityStatusNotice
            tone="info"
            categoryLabel="Cooking Buddy Preference"
            title="Alert volume is muted (0%)"
            description="Raise the Alert Volume slider above 0% to preview the selected timer sound."
            testId="web-audio-muted-notice"
          />
        )}

        {webAudioSupported && previewStatus === 'temporarily_unavailable' && (
          <CapabilityStatusNotice
            tone="warning"
            categoryLabel="Browser Capability"
            title="Browser paused audio playback"
            description="Your browser temporarily restricted audio playback for this tab. This is a browser audio policy rather than a blocked permission — check that the tab and device are unmuted, then try again."
            testId="web-audio-suspended-notice"
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isPreviewing}
                onClick={() => void handlePreviewSound()}
              >
                Try Preview Again
              </Button>
            }
          />
        )}

        {webAudioSupported && previewStatus === 'failed' && (
          <CapabilityStatusNotice
            tone="danger"
            categoryLabel="Browser Capability"
            title="Could not play sound preview"
            description="Your browser encountered a temporary error while starting audio playback. Visual Timer Alerts still work normally."
            testId="web-audio-failed-notice"
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isPreviewing}
                onClick={() => void handlePreviewSound()}
              >
                Try Preview Again
              </Button>
            }
          />
        )}
      </Surface>

      {/* 3. Snooze Duration (D03, D10) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Snooze Duration
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            How long an expired Cooking Studio timer pauses when you tap Snooze (default: 1 minute).
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Snooze duration">
          {SNOOZE_PRESETS.map((preset) => {
            const selected = notif.snoozeDurationSeconds === preset.seconds;
            return (
              <button
                key={preset.seconds}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSaving}
                onClick={() => void runSave({ snoozeDurationSeconds: preset.seconds })}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </Surface>

      {/* 4. Browser Notification Permission (Explicit-click only, stored separately per D10 & §14.3) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[var(--color-accent-primary)]" aria-hidden="true" />
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Browser Notification Permission
            </h2>
          </div>
          <Badge tone={permissionTone}>{permissionLabel}</Badge>
        </div>

        <p className="text-sm text-[var(--color-text-secondary)]">
          Optional browser notifications help surface Cooking Studio timer completion alerts if you
          switch tabs while cooking. Your browser or operating system always controls this
          permission, and Cooking Buddy never requests it automatically.
        </p>

        {settings.browserPermission === 'default' &&
          settings.browserPermissionFeedback !== 'failed' && (
            <div className="space-y-3">
              <Button
                type="button"
                variant="secondary"
                isLoading={settings.browserPermissionFeedback === 'requesting'}
                onClick={() => void settings.requestBrowserPermission()}
              >
                Allow Browser Timer Notifications
              </Button>

              {settings.browserPermissionFeedback === 'dismissed' && (
                <CapabilityStatusNotice
                  tone="info"
                  categoryLabel="Browser Permission"
                  title="Permission prompt closed without a choice"
                  description="No changes were made. Click Allow Browser Timer Notifications above whenever you are ready, or continue using in-app visual and sound timer alerts."
                  testId="notification-permission-dismissed-notice"
                />
              )}
            </div>
          )}

        {settings.browserPermission === 'granted' && (
          <CapabilityStatusNotice
            tone="info"
            categoryLabel="Browser Permission"
            title="Browser timer notifications are active"
            description="Cooking Studio can surface system alerts when timers finish while you are in another tab. You can revoke this anytime in your browser's site settings, and this status updates automatically."
            testId="notification-permission-granted-notice"
          />
        )}

        {settings.browserPermission === 'denied' && (
          <CapabilityStatusNotice
            tone="warning"
            categoryLabel="Browser Permission"
            title="Notifications are blocked in your browser"
            description="Your browser or operating system is currently blocking notifications for Cooking Buddy, and the website cannot override a blocked permission. In-app visual and sound timer alerts continue working normally whenever Cooking Buddy is open."
            steps={[
              'Open your browser site settings (click the lock or settings icon next to the address bar).',
              'Find Notifications and change the setting from Block to Allow.',
              'If alerts still do not appear, check that your device Focus or Do Not Disturb settings allow browser notifications.',
            ]}
            testId="notification-permission-denied-notice"
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void settings.recheckBrowserPermission()}
                className="gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Re-check Permission</span>
              </Button>
            }
          />
        )}

        {settings.browserPermission === 'unsupported' && (
          <CapabilityStatusNotice
            tone="info"
            categoryLabel="Browser Capability"
            title="System notifications are not supported here"
            description="This browser or device environment does not provide the Web Notifications API. In-app visual and sound timer alerts work normally while Cooking Buddy is open."
            testId="notification-permission-unsupported-notice"
          />
        )}

        {settings.browserPermissionFeedback === 'failed' && (
          <CapabilityStatusNotice
            tone="danger"
            categoryLabel="Browser Permission"
            title="Permission request could not be completed"
            description="Your browser encountered an error while opening the notification permission prompt. You can try again, or continue using in-app timer alerts."
            testId="notification-permission-failed-notice"
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void settings.requestBrowserPermission()}
              >
                Try Again
              </Button>
            }
          />
        )}
      </Surface>
    </SettingsSubpageLayout>
  );
}
