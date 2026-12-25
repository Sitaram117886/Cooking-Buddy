import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  ConstraintViolationError,
  createSettingsRepository,
  initializeDatabase,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  type AddAllergyPreferenceInput,
  type AllergyPreferenceRecord,
  type BrowserNotificationPermission,
  type DislikedIngredientEntry,
  type NotificationSettingsRecord,
  type PreferencesRecord,
  type UpdateAllergyPreferenceInput,
  type UpdateNotificationSettingsInput,
  type UpdatePreferencesInput,
} from '@/database';
import { notifySameTabMealPlannerChange } from '@/services/meal-planner';
import {
  getLiveBrowserNotificationPermission,
  requestBrowserNotificationPermissionWithStatus,
  subscribeToBrowserNotificationPermission,
} from '@/services/notifications';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';

export interface SettingsMutationResult {
  readonly ok: boolean;
  readonly conflict?: boolean;
  readonly error?: string;
}

export type BrowserPermissionFeedbackState = 'idle' | 'requesting' | 'dismissed' | 'failed';

export interface UseSettingsDataResult {
  readonly isLoading: boolean;
  readonly loadError: Error | null;
  readonly preferences: PreferencesRecord | null;
  readonly allergies: readonly AllergyPreferenceRecord[];
  readonly allergyByAllergenId: ReadonlyMap<string, AllergyPreferenceRecord>;
  readonly notificationSettings: NotificationSettingsRecord | null;
  readonly browserPermission: BrowserNotificationPermission;
  readonly browserPermissionFeedback: BrowserPermissionFeedbackState;
  readonly updatePreferences: (input: UpdatePreferencesInput) => Promise<SettingsMutationResult>;
  readonly addAllergy: (
    input: AddAllergyPreferenceInput,
    allergenLabel?: string,
  ) => Promise<SettingsMutationResult>;
  readonly updateAllergy: (
    allergyId: string,
    expectedRevision: number,
    input: UpdateAllergyPreferenceInput,
    allergenLabel?: string,
  ) => Promise<SettingsMutationResult>;
  readonly removeAllergy: (
    record: AllergyPreferenceRecord,
    allergenLabel?: string,
  ) => Promise<SettingsMutationResult>;
  readonly addDislikedIngredient: (
    entry: DislikedIngredientEntry,
  ) => Promise<SettingsMutationResult>;
  readonly removeDislikedIngredient: (id: string) => Promise<SettingsMutationResult>;
  readonly updateNotificationSettings: (
    input: UpdateNotificationSettingsInput,
  ) => Promise<SettingsMutationResult>;
  readonly requestBrowserPermission: () => Promise<BrowserNotificationPermission>;
  readonly recheckBrowserPermission: () => Promise<BrowserNotificationPermission>;
  readonly refresh: () => Promise<void>;
}

const RELEVANT_TABLES = new Set([
  'preferences',
  'allergyPreferences',
  'notificationSettings',
  'databaseMetadata',
  'recentlyDeleted',
]);

/**
 * Manages persisted local Settings data (Preferences D04, Allergies & Dislikes D02,
 * Timer-only Notification Settings D03/D10) with D05 optimistic revision protection,
 * cross-tab BroadcastChannel sync, and same-tab DatabaseProvider refresh.
 */
export function useSettingsData(): UseSettingsDataResult {
  const { database, notifier, refreshDiscoveryState } = useDatabaseContext();
  const settingsRepo = useMemo(
    () => createSettingsRepository(database, notifier),
    [database, notifier],
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [preferences, setPreferences] = useState<PreferencesRecord | null>(null);
  const [allergies, setAllergies] = useState<readonly AllergyPreferenceRecord[]>([]);
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettingsRecord | null>(null);
  const [browserPermission, setBrowserPermission] = useState<BrowserNotificationPermission>(() =>
    getLiveBrowserNotificationPermission(),
  );
  const browserPermissionRef = useRef<BrowserNotificationPermission>(browserPermission);
  const [browserPermissionFeedback, setBrowserPermissionFeedback] =
    useState<BrowserPermissionFeedbackState>('idle');

  const updateBrowserPermissionState = useCallback((next: BrowserNotificationPermission) => {
    browserPermissionRef.current = next;
    setBrowserPermission(next);
  }, []);

  const loadAll = useCallback(async () => {
    await initializeDatabase(database);
    const [prefs, activeAllergies, notif] = await Promise.all([
      settingsRepo.getPreferences(),
      settingsRepo.listActiveAllergies(),
      settingsRepo.getNotificationSettings(),
    ]);

    const livePerm = getLiveBrowserNotificationPermission();

    setPreferences(prefs);
    setAllergies(activeAllergies);
    setNotificationSettings(notif);
    updateBrowserPermissionState(livePerm);
    setLoadError(null);
    setIsLoading(false);
  }, [database, settingsRepo, updateBrowserPermissionState]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await loadAll();
      } catch (err: unknown) {
        if (!active) return;
        setLoadError(err instanceof Error ? err : new Error('Could not load Settings.'));
        setIsLoading(false);
      }
    })();

    const unsub = notifier.subscribe((event) => {
      if (RELEVANT_TABLES.has(event.table)) {
        void loadAll().catch(() => {
          // Cross-tab refresh errors must not crash active UI.
        });
      }
    });

    const unsubPermission = subscribeToBrowserNotificationPermission((nextPermission) => {
      if (!active || nextPermission === browserPermissionRef.current) return;
      updateBrowserPermissionState(nextPermission);
      setBrowserPermissionFeedback('idle');
      void settingsRepo.setBrowserNotificationPermission(nextPermission).catch(() => {
        // Ignore persistence failure on passive live-permission sync.
      });
    });

    return () => {
      active = false;
      unsub();
      unsubPermission();
    };
  }, [loadAll, notifier, settingsRepo, updateBrowserPermissionState]);

  const allergyByAllergenId = useMemo(
    () => new Map<string, AllergyPreferenceRecord>(allergies.map((a) => [a.allergenId, a])),
    [allergies],
  );

  const updatePreferences = useCallback(
    async (input: UpdatePreferencesInput): Promise<SettingsMutationResult> => {
      if (!preferences) {
        return { ok: false, error: 'Preferences are still loading.' };
      }
      try {
        const updated = await settingsRepo.updatePreferences(preferences.revision, input);
        setPreferences(updated);
        await refreshDiscoveryState();
        if (input.defaultServings !== undefined) {
          notifySameTabMealPlannerChange();
        }
        showSuccessToast('Preferences saved');
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          await refreshDiscoveryState();
          const msg = 'Preferences were updated in another tab. Loaded latest saved settings.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not save preferences.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [preferences, settingsRepo, refreshDiscoveryState, loadAll],
  );

  const addAllergy = useCallback(
    async (
      input: AddAllergyPreferenceInput,
      allergenLabel?: string,
    ): Promise<SettingsMutationResult> => {
      try {
        await settingsRepo.addAllergy(input);
        await loadAll();
        await refreshDiscoveryState();
        showSuccessToast(`Saved allergy preference${allergenLabel ? ` for ${allergenLabel}` : ''}`);
        return { ok: true };
      } catch (err) {
        if (err instanceof ConstraintViolationError) {
          await loadAll();
          const msg = 'This allergy preference is already active.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not save allergy preference.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [settingsRepo, loadAll, refreshDiscoveryState],
  );

  const updateAllergy = useCallback(
    async (
      allergyId: string,
      expectedRevision: number,
      input: UpdateAllergyPreferenceInput,
      allergenLabel?: string,
    ): Promise<SettingsMutationResult> => {
      try {
        await settingsRepo.updateAllergy(allergyId, expectedRevision, input);
        await loadAll();
        await refreshDiscoveryState();
        showSuccessToast(
          `Updated allergy preference${allergenLabel ? ` for ${allergenLabel}` : ''}`,
        );
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          await refreshDiscoveryState();
          const msg = 'This allergy preference changed in another tab. Loaded latest version.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not update allergy preference.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [settingsRepo, loadAll, refreshDiscoveryState],
  );

  const removeAllergy = useCallback(
    async (
      record: AllergyPreferenceRecord,
      allergenLabel?: string,
    ): Promise<SettingsMutationResult> => {
      const label = allergenLabel ?? record.allergenId;
      try {
        const { deletedRecordId } = await settingsRepo.softDeleteAllergy(
          record.allergyId,
          record.revision,
        );
        await loadAll();
        await refreshDiscoveryState();
        showUndoToast(`Removed ${label} from your allergies`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              await loadAll();
              await refreshDiscoveryState();
              if (res.restored.length > 0) {
                showSuccessToast(`Restored ${label} allergy preference`);
              } else if (res.skippedDependents.length > 0) {
                showWarningToast(`${label} allergy preference is already active.`);
              }
            } catch (undoErr) {
              if (undoErr instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or allergy preference was already restored.');
                return;
              }
              showErrorToast('Could not restore allergy preference.');
            }
          },
        });
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          await refreshDiscoveryState();
          const msg = 'This allergy preference changed in another tab before removal.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not remove allergy preference.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [settingsRepo, database, notifier, loadAll, refreshDiscoveryState],
  );

  const addDislikedIngredient = useCallback(
    async (entry: DislikedIngredientEntry): Promise<SettingsMutationResult> => {
      if (!preferences) {
        return { ok: false, error: 'Preferences are still loading.' };
      }
      const alreadyPresent = preferences.dislikedIngredients.some(
        (existing) =>
          (entry.kind === 'canonical' &&
            existing.kind === 'canonical' &&
            existing.ingredientId === entry.ingredientId) ||
          existing.normalizedKey.toLowerCase() === entry.normalizedKey.toLowerCase(),
      );
      if (alreadyPresent) {
        const msg = `"${entry.displayName}" is already on your disliked ingredients list.`;
        showWarningToast(msg);
        return { ok: false, error: msg };
      }

      return updatePreferences({
        dislikedIngredients: [...preferences.dislikedIngredients, entry],
      });
    },
    [preferences, updatePreferences],
  );

  const removeDislikedIngredient = useCallback(
    async (id: string): Promise<SettingsMutationResult> => {
      if (!preferences) {
        return { ok: false, error: 'Preferences are still loading.' };
      }
      const next = preferences.dislikedIngredients.filter((item) => item.id !== id);
      return updatePreferences({ dislikedIngredients: next });
    },
    [preferences, updatePreferences],
  );

  const updateNotificationSettings = useCallback(
    async (input: UpdateNotificationSettingsInput): Promise<SettingsMutationResult> => {
      if (!notificationSettings) {
        return { ok: false, error: 'Timer settings are still loading.' };
      }
      try {
        const updated = await settingsRepo.updateNotificationSettings(
          notificationSettings.revision,
          input,
        );
        setNotificationSettings(updated);
        showSuccessToast('Timer notification settings saved');
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'Timer settings changed in another tab. Loaded latest values.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not save timer settings.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [notificationSettings, settingsRepo, loadAll],
  );

  const requestBrowserPermission = useCallback(async (): Promise<BrowserNotificationPermission> => {
    setBrowserPermissionFeedback('requesting');
    const result = await requestBrowserNotificationPermissionWithStatus();
    await settingsRepo.setBrowserNotificationPermission(result.permission).catch(() => {});
    updateBrowserPermissionState(result.permission);

    if (result.status === 'granted') {
      setBrowserPermissionFeedback('idle');
      showSuccessToast('Browser notifications enabled for timer alerts');
    } else if (result.status === 'denied') {
      setBrowserPermissionFeedback('idle');
      showWarningToast(
        'Browser notifications are blocked. Cooking Buddy will continue showing in-app visual alerts.',
      );
    } else if (result.status === 'default') {
      setBrowserPermissionFeedback('dismissed');
    } else if (result.status === 'unsupported') {
      setBrowserPermissionFeedback('idle');
      showWarningToast('This browser does not support system notifications.');
    } else {
      setBrowserPermissionFeedback('failed');
      showErrorToast('Could not complete the browser notification permission request.');
    }
    return result.permission;
  }, [settingsRepo, updateBrowserPermissionState]);

  const recheckBrowserPermission = useCallback(async (): Promise<BrowserNotificationPermission> => {
    const live = getLiveBrowserNotificationPermission();
    updateBrowserPermissionState(live);
    setBrowserPermissionFeedback('idle');
    await settingsRepo.setBrowserNotificationPermission(live).catch(() => {});

    if (live === 'granted') {
      showSuccessToast('Browser notifications are now allowed');
    } else if (live === 'denied') {
      showWarningToast(
        'Browser notifications are still blocked. Update notifications to Allow in your browser site settings, then check again.',
      );
    } else if (live === 'default') {
      showSuccessToast('Browser notification permission was reset — you can enable it now');
    }
    return live;
  }, [settingsRepo, updateBrowserPermissionState]);

  return {
    isLoading,
    loadError,
    preferences,
    allergies,
    allergyByAllergenId,
    notificationSettings,
    browserPermission,
    browserPermissionFeedback,
    updatePreferences,
    addAllergy,
    updateAllergy,
    removeAllergy,
    addDislikedIngredient,
    removeDislikedIngredient,
    updateNotificationSettings,
    requestBrowserPermission,
    recheckBrowserPermission,
    refresh: loadAll,
  };
}
