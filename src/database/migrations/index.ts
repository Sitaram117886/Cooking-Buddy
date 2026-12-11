import {
  createDefaultNotificationSettings,
  createDefaultPreferences,
  nowIsoTimestamp,
  type CookingBuddyDatabase,
} from '../db';
import { normalizeDatabaseError } from '../errors';
import {
  browserNotificationPermissionSchema,
  notificationSettingsRecordSchema,
  preferencesRecordSchema,
  validateOrThrow,
} from '../schemas';
import {
  BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
  DATABASE_SCHEMA_VERSION,
  NOTIFICATION_SETTINGS_SINGLETON_ID,
  PREFERENCES_SINGLETON_ID,
  type BrowserNotificationPermission,
  type IsoTimestamp,
} from '../types';

export const DATABASE_METADATA_KEYS = {
  schemaVersion: 'schema_version',
  setupStatus: 'setup_status',
  lastMigrationAt: 'last_migration_at',
  lastBackupAt: 'last_backup_at',
  browserNotificationPermission: BROWSER_NOTIFICATION_PERMISSION_METADATA_KEY,
} as const;

export interface InitializeDatabaseOptions {
  now?: IsoTimestamp;
  initialBrowserNotificationPermission?: BrowserNotificationPermission;
}

export interface InitializeDatabaseResult {
  schemaVersion: number;
  createdPreferences: boolean;
  createdNotificationSettings: boolean;
  initializedMetadata: boolean;
}

function detectInitialBrowserPermission(): BrowserNotificationPermission {
  if (typeof Notification === 'undefined') {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'default' || perm === 'granted' || perm === 'denied') {
    return perm;
  }
  return 'unsupported';
}

/**
 * Opens the database and ensures singleton records and schema metadata exist atomically.
 * Safe to invoke repeatedly across app launches and database reopenings.
 */
export async function initializeDatabase(
  database: CookingBuddyDatabase,
  options: InitializeDatabaseOptions = {},
): Promise<InitializeDatabaseResult> {
  const now = options.now ?? nowIsoTimestamp();
  const initialPermission = validateOrThrow(
    browserNotificationPermissionSchema,
    options.initialBrowserNotificationPermission ?? detectInitialBrowserPermission(),
    'browserNotificationPermission',
  );

  try {
    if (!database.isOpen()) {
      await database.open();
    }

    let createdPreferences = false;
    let createdNotificationSettings = false;
    let initializedMetadata = false;

    await database.transaction(
      'rw',
      database.preferences,
      database.notificationSettings,
      database.databaseMetadata,
      async () => {
        const existingPrefs = await database.preferences.get(PREFERENCES_SINGLETON_ID);
        if (!existingPrefs) {
          const defaults = validateOrThrow(
            preferencesRecordSchema,
            createDefaultPreferences(now),
            'default preferences',
          );
          await database.preferences.add(defaults);
          createdPreferences = true;
        }

        const existingNotif = await database.notificationSettings.get(
          NOTIFICATION_SETTINGS_SINGLETON_ID,
        );
        if (!existingNotif) {
          const defaults = validateOrThrow(
            notificationSettingsRecordSchema,
            createDefaultNotificationSettings(now),
            'default notificationSettings',
          );
          await database.notificationSettings.add(defaults);
          createdNotificationSettings = true;
        }

        const existingSchemaVersion = await database.databaseMetadata.get(
          DATABASE_METADATA_KEYS.schemaVersion,
        );
        if (!existingSchemaVersion || existingSchemaVersion.value !== DATABASE_SCHEMA_VERSION) {
          await database.databaseMetadata.put({
            key: DATABASE_METADATA_KEYS.schemaVersion,
            value: DATABASE_SCHEMA_VERSION,
            updatedAt: now,
          });
          await database.databaseMetadata.put({
            key: DATABASE_METADATA_KEYS.lastMigrationAt,
            value: now,
            updatedAt: now,
          });
          initializedMetadata = true;
        }

        const existingSetup = await database.databaseMetadata.get(
          DATABASE_METADATA_KEYS.setupStatus,
        );
        if (!existingSetup) {
          await database.databaseMetadata.put({
            key: DATABASE_METADATA_KEYS.setupStatus,
            value: 'initialized',
            updatedAt: now,
          });
          initializedMetadata = true;
        }

        const existingPermission = await database.databaseMetadata.get(
          DATABASE_METADATA_KEYS.browserNotificationPermission,
        );
        if (!existingPermission) {
          await database.databaseMetadata.put({
            key: DATABASE_METADATA_KEYS.browserNotificationPermission,
            value: initialPermission,
            updatedAt: now,
          });
          initializedMetadata = true;
        }

        const existingLastBackup = await database.databaseMetadata.get(
          DATABASE_METADATA_KEYS.lastBackupAt,
        );
        if (!existingLastBackup) {
          await database.databaseMetadata.put({
            key: DATABASE_METADATA_KEYS.lastBackupAt,
            value: null,
            updatedAt: now,
          });
          initializedMetadata = true;
        }
      },
    );

    return {
      schemaVersion: DATABASE_SCHEMA_VERSION,
      createdPreferences,
      createdNotificationSettings,
      initializedMetadata,
    };
  } catch (error) {
    throw normalizeDatabaseError(error);
  }
}

export async function requestPersistentStorage(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const granted = await navigator.storage.persist();
    return granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}
