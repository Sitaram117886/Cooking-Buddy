import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import {
  createDefaultNotificationSettings,
  createDefaultPreferences,
  db,
  generateRecordId,
  nowIsoTimestamp,
  type CookingBuddyDatabase,
} from '../db';
import { ConstraintViolationError, normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import {
  allergyPreferenceRecordSchema,
  browserNotificationPermissionSchema,
  nonEmptyIdSchema,
  notificationSettingsRecordSchema,
  preferencesRecordSchema,
  validateOrThrow,
} from '../schemas';
import {
  BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
  NOTIFICATION_SETTINGS_SINGLETON_ID,
  PREFERENCES_SINGLETON_ID,
  type AllergyPreferenceRecord,
  type AllergySeverity,
  type BrowserNotificationPermission,
  type CookingTimePreference,
  type DifficultyPreference,
  type DislikedIngredientEntry,
  type IsoTimestamp,
  type MeasurementSystem,
  type NotificationSettingsRecord,
  type NotificationSound,
  type PreferencesRecord,
  type SpiceLevel,
} from '../types';

export interface UpdatePreferencesInput {
  preferredCuisines?: string[];
  spiceLevel?: SpiceLevel;
  defaultServings?: number;
  measurementSystem?: MeasurementSystem;
  preferredDifficulty?: DifficultyPreference;
  cookingTimePreference?: CookingTimePreference;
  dislikedIngredients?: DislikedIngredientEntry[];
}

export interface UpdateNotificationSettingsInput {
  timerSoundEnabled?: boolean;
  visualAlertsEnabled?: boolean;
  selectedSound?: NotificationSound;
  volume?: number;
  repeatUntilAcknowledged?: boolean;
  snoozeDurationSeconds?: number;
}

export interface AddAllergyPreferenceInput {
  allergenId: string;
  severity?: AllergySeverity | null;
  notes?: string | null;
}

export interface UpdateAllergyPreferenceInput {
  severity?: AllergySeverity | null;
  notes?: string | null;
}

export function createSettingsRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Reads global singleton preferences, bootstrapping defaults if absent. */
    async getPreferences(options?: { now?: IsoTimestamp }): Promise<PreferencesRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      try {
        return await database.transaction('rw', database.preferences, async () => {
          const existing = await database.preferences.get(PREFERENCES_SINGLETON_ID);
          if (existing) {
            return existing;
          }
          const defaults = validateOrThrow(
            preferencesRecordSchema,
            createDefaultPreferences(now),
            'preferences.default',
          );
          await database.preferences.add(defaults);
          return defaults;
        });
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updatePreferences(
      expectedRevision: number,
      input: UpdatePreferencesInput,
      options?: { now?: IsoTimestamp },
    ): Promise<PreferencesRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      try {
        const updated = await database.transaction('rw', database.preferences, async () => {
          const existing = await database.preferences.get(PREFERENCES_SINGLETON_ID);
          if (!existing) {
            throw new RecordNotFoundError('preferences', PREFERENCES_SINGLETON_ID);
          }
          assertExpectedRevision(
            'preferences',
            PREFERENCES_SINGLETON_ID,
            expectedRevision,
            existing.revision,
          );

          const candidate = validateOrThrow(
            preferencesRecordSchema,
            {
              ...existing,
              preferredCuisines: input.preferredCuisines ?? existing.preferredCuisines,
              spiceLevel: input.spiceLevel ?? existing.spiceLevel,
              defaultServings: input.defaultServings ?? existing.defaultServings,
              measurementSystem: input.measurementSystem ?? existing.measurementSystem,
              preferredDifficulty: input.preferredDifficulty ?? existing.preferredDifficulty,
              cookingTimePreference: input.cookingTimePreference ?? existing.cookingTimePreference,
              dislikedIngredients: input.dislikedIngredients ?? existing.dislikedIngredients,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'preferences.update',
          );
          await database.preferences.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'preferences',
          recordId: updated.preferenceId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Reads global singleton timer notification settings (D03, D10). */
    async getNotificationSettings(options?: {
      now?: IsoTimestamp;
    }): Promise<NotificationSettingsRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      try {
        return await database.transaction('rw', database.notificationSettings, async () => {
          const existing = await database.notificationSettings.get(
            NOTIFICATION_SETTINGS_SINGLETON_ID,
          );
          if (existing) {
            return existing;
          }
          const defaults = validateOrThrow(
            notificationSettingsRecordSchema,
            createDefaultNotificationSettings(now),
            'notificationSettings.default',
          );
          await database.notificationSettings.add(defaults);
          return defaults;
        });
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updateNotificationSettings(
      expectedRevision: number,
      input: UpdateNotificationSettingsInput,
      options?: { now?: IsoTimestamp },
    ): Promise<NotificationSettingsRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      try {
        const updated = await database.transaction(
          'rw',
          database.notificationSettings,
          async () => {
            const existing = await database.notificationSettings.get(
              NOTIFICATION_SETTINGS_SINGLETON_ID,
            );
            if (!existing) {
              throw new RecordNotFoundError(
                'notificationSettings',
                NOTIFICATION_SETTINGS_SINGLETON_ID,
              );
            }
            assertExpectedRevision(
              'notificationSettings',
              NOTIFICATION_SETTINGS_SINGLETON_ID,
              expectedRevision,
              existing.revision,
            );

            const candidate = validateOrThrow(
              notificationSettingsRecordSchema,
              {
                ...existing,
                timerSoundEnabled: input.timerSoundEnabled ?? existing.timerSoundEnabled,
                visualAlertsEnabled: input.visualAlertsEnabled ?? existing.visualAlertsEnabled,
                selectedSound: input.selectedSound ?? existing.selectedSound,
                volume: input.volume ?? existing.volume,
                repeatUntilAcknowledged:
                  input.repeatUntilAcknowledged ?? existing.repeatUntilAcknowledged,
                snoozeDurationSeconds:
                  input.snoozeDurationSeconds ?? existing.snoozeDurationSeconds,
                updatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'notificationSettings.update',
            );
            await database.notificationSettings.put(candidate);
            return candidate;
          },
        );

        notifier.notify({
          table: 'notificationSettings',
          recordId: updated.settingsId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Browser permission awareness stored separately in databaseMetadata per D10. */
    async getBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
      try {
        const row = await database.databaseMetadata.get(
          BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
        );
        if (!row) {
          return 'default';
        }
        return validateOrThrow(
          browserNotificationPermissionSchema,
          row.value,
          'browserNotificationPermission',
        );
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async setBrowserNotificationPermission(
      permission: BrowserNotificationPermission,
      options?: { now?: IsoTimestamp },
    ): Promise<BrowserNotificationPermission> {
      const valid = validateOrThrow(
        browserNotificationPermissionSchema,
        permission,
        'browserNotificationPermission',
      );
      const now = options?.now ?? nowIsoTimestamp();
      try {
        await database.databaseMetadata.put({
          key: BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
          value: valid,
          updatedAt: now,
        });
        notifier.notify({
          table: 'databaseMetadata',
          recordId: BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
          operation: 'update',
          revision: null,
        });
        return valid;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Allergy preferences remain strictly separate from disliked ingredients (D02, §14.3). */
    async listActiveAllergies(): Promise<AllergyPreferenceRecord[]> {
      try {
        const rows = await database.allergyPreferences.toArray();
        return rows
          .filter((a) => a.deletedAt === null)
          .sort((a, b) => a.allergenId.localeCompare(b.allergenId));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async addAllergy(
      input: AddAllergyPreferenceInput,
      options?: { now?: IsoTimestamp },
    ): Promise<AllergyPreferenceRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const candidate = validateOrThrow(
        allergyPreferenceRecordSchema,
        {
          allergyId: generateRecordId('algpref'),
          allergenId: input.allergenId,
          severity: input.severity ?? null,
          notes: input.notes ?? null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'allergyPreferences.create',
      );

      try {
        const created = await database.transaction('rw', database.allergyPreferences, async () => {
          const existing = await database.allergyPreferences
            .where('allergenId')
            .equals(candidate.allergenId)
            .toArray();
          if (existing.some((a) => a.deletedAt === null)) {
            throw new ConstraintViolationError(
              'allergyPreferences',
              'unique_active_allergen_preference',
              `An active allergy preference already exists for allergen ${candidate.allergenId}.`,
            );
          }
          await database.allergyPreferences.add(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'allergyPreferences',
          recordId: created.allergyId,
          operation: 'create',
          revision: created.revision,
        });
        return created;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updateAllergy(
      allergyId: string,
      expectedRevision: number,
      input: UpdateAllergyPreferenceInput,
      options?: { now?: IsoTimestamp },
    ): Promise<AllergyPreferenceRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, allergyId, 'allergyPreferences.allergyId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.allergyPreferences, async () => {
          const existing = await database.allergyPreferences.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('allergyPreferences', validId);
          }
          assertExpectedRevision(
            'allergyPreferences',
            validId,
            expectedRevision,
            existing.revision,
          );

          const candidate = validateOrThrow(
            allergyPreferenceRecordSchema,
            {
              ...existing,
              severity: input.severity !== undefined ? input.severity : existing.severity,
              notes: input.notes !== undefined ? input.notes : existing.notes,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'allergyPreferences.update',
          );
          await database.allergyPreferences.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'allergyPreferences',
          recordId: updated.allergyId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async softDeleteAllergy(
      allergyId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: AllergyPreferenceRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, allergyId, 'allergyPreferences.allergyId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.allergyPreferences,
          database.recentlyDeleted,
          async () => {
            const existing = await database.allergyPreferences.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('allergyPreferences', validId);
            }
            assertExpectedRevision(
              'allergyPreferences',
              validId,
              expectedRevision,
              existing.revision,
            );

            const updated = validateOrThrow(
              allergyPreferenceRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'allergyPreferences.softDelete',
            );
            await database.allergyPreferences.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'allergyPreferences',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'allergyPreferences',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        return result;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },
  };
}

export const settingsRepository = createSettingsRepository();
