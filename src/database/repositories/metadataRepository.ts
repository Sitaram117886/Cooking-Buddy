import { dbChangeNotifier, type CrossTabChangeNotifier } from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { normalizeDatabaseError } from '../errors';
import { DATABASE_METADATA_KEYS } from '../migrations';
import {
  permanentlyDeleteRecentlyDeletedGroup,
  permanentlyDeleteRecentlyDeletedRecord,
  purgeExpiredRecentlyDeleted,
  resetAllPersonalData,
  restoreRecentlyDeletedGroup,
  restoreRecentlyDeletedRecord,
} from '../recentlyDeleted';
import {
  backupMetadataRecordSchema,
  databaseMetadataRecordSchema,
  nonEmptyIdSchema,
  validateOrThrow,
} from '../schemas';
import type {
  BackupMetadataRecord,
  DatabaseMetadataRecord,
  ExpiryCleanupResult,
  IsoTimestamp,
  RecentlyDeletedRecord,
  RestoreOperationResult,
} from '../types';

export interface CreateBackupMetadataInput {
  fileName: string;
  schemaVersion: number;
  appVersion: string;
  recordCounts: Record<string, number>;
  backupSizeBytes: number;
}

export function createMetadataRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Records backup export metadata only; never stores backup file bytes (§11.1). */
    async recordBackupMetadata(
      input: CreateBackupMetadataInput,
      options?: { now?: IsoTimestamp },
    ): Promise<BackupMetadataRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const record = validateOrThrow(
        backupMetadataRecordSchema,
        {
          backupId: generateRecordId('bkp'),
          fileName: input.fileName,
          createdAt: now,
          schemaVersion: input.schemaVersion,
          appVersion: input.appVersion,
          recordCounts: input.recordCounts,
          backupSizeBytes: input.backupSizeBytes,
        },
        'backupMetadata.create',
      );

      try {
        await database.transaction(
          'rw',
          database.backupMetadata,
          database.databaseMetadata,
          async () => {
            await database.backupMetadata.add(record);
            await database.databaseMetadata.put({
              key: DATABASE_METADATA_KEYS.lastBackupAt,
              value: now,
              updatedAt: now,
            });
          },
        );
        notifier.notify({
          table: 'backupMetadata',
          recordId: record.backupId,
          operation: 'create',
          revision: null,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listBackupMetadata(): Promise<BackupMetadataRecord[]> {
      try {
        const rows = await database.backupMetadata.toArray();
        return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getDatabaseMetadata(key: string): Promise<DatabaseMetadataRecord | undefined> {
      const validKey = validateOrThrow(nonEmptyIdSchema, key, 'databaseMetadata.key');
      try {
        return await database.databaseMetadata.get(validKey);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async setDatabaseMetadata(
      key: string,
      value: unknown,
      options?: { now?: IsoTimestamp },
    ): Promise<DatabaseMetadataRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const record = validateOrThrow(
        databaseMetadataRecordSchema,
        {
          key,
          value,
          updatedAt: now,
        },
        'databaseMetadata.put',
      );
      try {
        await database.databaseMetadata.put(record);
        notifier.notify({
          table: 'databaseMetadata',
          recordId: record.key,
          operation: 'update',
          revision: null,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listDatabaseMetadata(): Promise<DatabaseMetadataRecord[]> {
      try {
        const rows = await database.databaseMetadata.toArray();
        return rows.sort((a, b) => a.key.localeCompare(b.key));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listRecentlyDeleted(): Promise<RecentlyDeletedRecord[]> {
      try {
        const rows = await database.recentlyDeleted.toArray();
        return rows.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async restoreRecentlyDeleted(
      deletedRecordId: string,
      options?: { now?: IsoTimestamp },
    ): Promise<RestoreOperationResult> {
      const validId = validateOrThrow(
        nonEmptyIdSchema,
        deletedRecordId,
        'recentlyDeleted.deletedRecordId',
      );
      return restoreRecentlyDeletedRecord(database, validId, {
        now: options?.now,
        notifier,
      });
    },

    async restoreRecentlyDeletedGroup(
      groupId: string,
      options?: { now?: IsoTimestamp },
    ): Promise<RestoreOperationResult> {
      const validGroupId = validateOrThrow(nonEmptyIdSchema, groupId, 'recentlyDeleted.groupId');
      return restoreRecentlyDeletedGroup(database, validGroupId, {
        now: options?.now,
        notifier,
      });
    },

    async purgeExpiredRecentlyDeleted(options?: {
      now?: IsoTimestamp;
      batchSize?: number;
    }): Promise<ExpiryCleanupResult> {
      return purgeExpiredRecentlyDeleted(database, {
        now: options?.now,
        batchSize: options?.batchSize,
        notifier,
      });
    },

    async permanentlyDeleteRecentlyDeleted(deletedRecordId: string): Promise<ExpiryCleanupResult> {
      return permanentlyDeleteRecentlyDeletedRecord(database, deletedRecordId, { notifier });
    },

    async permanentlyDeleteRecentlyDeletedGroup(groupId: string): Promise<ExpiryCleanupResult> {
      return permanentlyDeleteRecentlyDeletedGroup(database, groupId, { notifier });
    },

    async resetAllPersonalData(options?: {
      now?: IsoTimestamp;
    }): Promise<{ resetAt: IsoTimestamp }> {
      return resetAllPersonalData(database, { now: options?.now, notifier });
    },
  };
}

export const metadataRepository = createMetadataRepository();
