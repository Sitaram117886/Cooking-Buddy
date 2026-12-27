import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  createMetadataRepository,
  initializeDatabase,
  RecordNotFoundError,
  type BackupMetadataRecord,
  type RecentlyDeletedRecord,
  type SoftDeletableTableName,
} from '@/database';
import { notifySameTabCookbookChange } from '@/features/cookbook/hooks/sameTabSync';
import {
  executeStagedBackupImport,
  exportPersonalDataBackup,
  previewBackupImport,
  validateBackupFileMeta,
  validateBackupJsonText,
  type BackupExportResult,
  type BackupFilePayload,
  type BackupImportPreview,
  type BackupImportResult,
  type BackupRestoreMode,
} from '@/services/backup';
import { notifySameTabMealPlannerChange } from '@/services/meal-planner';
import { showErrorToast, showSuccessToast, showWarningToast } from '@/utils/toast';

export type PersistentStorageStatus =
  'persisted' | 'not_persisted' | 'declined' | 'unsupported' | 'failed' | 'checking';

export interface RecentlyDeletedDisplayGroup {
  readonly groupId: string;
  readonly rootEntry: RecentlyDeletedRecord;
  readonly entries: readonly RecentlyDeletedRecord[];
  readonly table: SoftDeletableTableName;
  readonly isMultiEntryGroup: boolean;
  readonly deletedAt: string;
  readonly expiresAt: string;
  readonly remainingDays: number;
  readonly summaryLabel: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const TABLE_DISPLAY_LABELS: Readonly<Record<SoftDeletableTableName, string>> = {
  favourites: 'Favourite Recipe',
  collections: 'Collection',
  collectionRecipes: 'Collection Recipe Link',
  personalNotes: 'Personal Note',
  personalRatings: 'Personal Rating',
  cookingSessions: 'Cooking Session',
  cookingHistory: 'Cooking History Entry',
  sessionNotes: 'Session Note',
  mealPlanEntries: 'Meal Plan Entry',
  customMeals: 'Custom Meal',
  allergyPreferences: 'Allergy Preference',
  shoppingLists: 'Shopping List',
  shoppingListItems: 'Shopping List Item',
  personalRecipes: 'Personal Recipe',
};

function summarizeDeletedGroup(
  root: RecentlyDeletedRecord,
  entries: readonly RecentlyDeletedRecord[],
): string {
  const snap = root.recordSnapshot;
  if (entries.length > 1 && entries.every((e) => e.originalTable === 'mealPlanEntries')) {
    return `Cleared Meal Planner (${entries.length} entries)`;
  }
  if (typeof snap.name === 'string' && snap.name.trim()) {
    return snap.name.trim();
  }
  if (typeof snap.content === 'string' && snap.content.trim()) {
    const trimmed = snap.content.trim();
    return trimmed.length > 72 ? `${trimmed.slice(0, 72)}…` : trimmed;
  }
  if (typeof snap.allergenId === 'string') {
    return snap.allergenId;
  }
  if (typeof snap.recipeId === 'string') {
    return `Recipe ${snap.recipeId}`;
  }
  return root.originalRecordId;
}

function groupRecentlyDeletedRecords(
  records: readonly RecentlyDeletedRecord[],
): readonly RecentlyDeletedDisplayGroup[] {
  const byGroup = new Map<string, RecentlyDeletedRecord[]>();
  for (const rec of records) {
    const list = byGroup.get(rec.groupId);
    if (list) {
      list.push(rec);
    } else {
      byGroup.set(rec.groupId, [rec]);
    }
  }

  const nowMs = Date.now();
  const groups: RecentlyDeletedDisplayGroup[] = [];

  for (const [groupId, items] of byGroup.entries()) {
    const rootEntry = items.find((i) => i.parentDeletedRecordId === null) ?? items[0]!;
    const expiresMs = Date.parse(rootEntry.expiresAt);
    const remainingDays = Number.isNaN(expiresMs)
      ? 0
      : Math.max(0, Math.ceil((expiresMs - nowMs) / MS_PER_DAY));

    groups.push({
      groupId,
      rootEntry,
      entries: items,
      table: rootEntry.originalTable,
      isMultiEntryGroup: items.length > 1,
      deletedAt: rootEntry.deletedAt,
      expiresAt: rootEntry.expiresAt,
      remainingDays,
      summaryLabel: summarizeDeletedGroup(rootEntry, items),
    });
  }

  return groups.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export function useDataManagement() {
  const { database, notifier, refreshDiscoveryState } = useDatabaseContext();
  const metadataRepo = useMemo(
    () => createMetadataRepository(database, notifier),
    [database, notifier],
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [storageStatus, setStorageStatus] = useState<PersistentStorageStatus>('checking');
  const [isRequestingStorage, setIsRequestingStorage] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportInFlightRef = useRef(false);
  const pendingObjectUrlsRef = useRef<Set<string>>(new Set());
  const [backupHistory, setBackupHistory] = useState<readonly BackupMetadataRecord[]>([]);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [deletedRecords, setDeletedRecords] = useState<readonly RecentlyDeletedRecord[]>([]);

  const checkStorageStatus = useCallback(async (preserveDeclined = false) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persisted !== 'function'
    ) {
      setStorageStatus('unsupported');
      return;
    }
    try {
      const persisted = await navigator.storage.persisted();
      if (persisted) {
        setStorageStatus('persisted');
      } else if (!preserveDeclined) {
        setStorageStatus('not_persisted');
      } else {
        setStorageStatus((current) => (current === 'declined' ? 'declined' : 'not_persisted'));
      }
    } catch {
      setStorageStatus('failed');
    }
  }, []);

  const loadAll = useCallback(async () => {
    await initializeDatabase(database);
    const [backups, lastBackupMeta, deleted] = await Promise.all([
      metadataRepo.listBackupMetadata(),
      metadataRepo.getDatabaseMetadata('last_backup_at'),
      metadataRepo.listRecentlyDeleted(),
    ]);
    setBackupHistory(backups);
    setLastBackupAt(typeof lastBackupMeta?.value === 'string' ? lastBackupMeta.value : null);
    setDeletedRecords(deleted);
    setLoadError(null);
    setIsLoading(false);
  }, [database, metadataRepo]);

  useEffect(() => {
    let active = true;
    const pendingObjectUrls = pendingObjectUrlsRef.current;
    void (async () => {
      try {
        await Promise.all([loadAll(), checkStorageStatus()]);
      } catch (err: unknown) {
        if (!active) return;
        setLoadError(err instanceof Error ? err : new Error('Could not load Data Management.'));
        setIsLoading(false);
      }
    })();

    const unsub = notifier.subscribe(() => {
      void loadAll().catch(() => {
        // Cross-tab refresh error must not break active UI.
      });
    });

    const handleLiveRecheck = () => {
      if (document.visibilityState === 'visible') {
        void checkStorageStatus(true);
      }
    };

    const handleFocus = () => {
      void checkStorageStatus(true);
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleLiveRecheck);

    return () => {
      active = false;
      unsub();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleLiveRecheck);
      for (const objectUrl of pendingObjectUrls) {
        if (typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(objectUrl);
        }
      }
      pendingObjectUrls.clear();
    };
  }, [loadAll, checkStorageStatus, notifier]);

  const deletedGroups = useMemo(
    () => groupRecentlyDeletedRecords(deletedRecords),
    [deletedRecords],
  );

  const handleRequestPersistentStorage = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persist !== 'function'
    ) {
      setStorageStatus('unsupported');
      showWarningToast('This browser does not expose persistent storage requests.');
      return;
    }

    setIsRequestingStorage(true);
    try {
      const granted = await navigator.storage.persist();
      if (granted) {
        setStorageStatus('persisted');
        showSuccessToast('Persistent browser storage granted for this device');
      } else {
        setStorageStatus('declined');
        showWarningToast(
          'Browser policy did not grant persistent storage. Export periodic JSON backups to protect your data.',
        );
      }
    } catch {
      setStorageStatus('failed');
      showErrorToast('Could not check or request persistent storage in this browser.');
    } finally {
      setIsRequestingStorage(false);
    }
  }, []);

  const handleRecheckStorageStatus = useCallback(async () => {
    setStorageStatus('checking');
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persisted !== 'function'
    ) {
      setStorageStatus('unsupported');
      return;
    }
    try {
      const persisted = await navigator.storage.persisted();
      if (persisted) {
        setStorageStatus('persisted');
        showSuccessToast('Persistent browser storage is now active on this device');
      } else {
        setStorageStatus('not_persisted');
        showWarningToast('Browser storage is still using standard eviction policy.');
      }
    } catch {
      setStorageStatus('failed');
      showErrorToast('Could not read browser storage persistence status.');
    }
  }, []);

  const handleExportBackup = useCallback(
    async (catalogueVersion: string | null): Promise<BackupExportResult | null> => {
      if (exportInFlightRef.current) {
        return null;
      }
      exportInFlightRef.current = true;
      setExportError(null);

      let createdObjectUrl: string | null = null;
      try {
        if (
          typeof window !== 'undefined' &&
          typeof document !== 'undefined' &&
          (typeof Blob === 'undefined' || typeof URL.createObjectURL !== 'function')
        ) {
          const msg =
            'File download is not supported in this browser environment. Try exporting from a standard desktop or mobile browser.';
          setExportError(msg);
          showErrorToast(msg);
          return null;
        }

        const exported = await exportPersonalDataBackup(database, {
          catalogueVersion,
          notifier,
        });
        await loadAll();

        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
          const blob = new Blob([exported.jsonText], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          createdObjectUrl = url;
          pendingObjectUrlsRef.current.add(url);

          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = exported.fileName;
          document.body.appendChild(anchor);
          try {
            anchor.click();
          } finally {
            anchor.remove();
          }

          window.setTimeout(() => {
            if (pendingObjectUrlsRef.current.has(url)) {
              pendingObjectUrlsRef.current.delete(url);
              if (typeof URL.revokeObjectURL === 'function') {
                URL.revokeObjectURL(url);
              }
            }
          }, 1000);
          createdObjectUrl = null;
        }

        showSuccessToast(`Backup exported (${exported.fileName})`);
        return exported;
      } catch (err) {
        if (createdObjectUrl) {
          pendingObjectUrlsRef.current.delete(createdObjectUrl);
          if (typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(createdObjectUrl);
          }
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not export backup. Your local data was not modified.';
        setExportError(msg);
        showErrorToast(msg);
        return null;
      } finally {
        exportInFlightRef.current = false;
      }
    },
    [database, notifier, loadAll],
  );

  const inspectBackupFile = useCallback(
    async (
      file: File,
    ): Promise<
      | { ok: true; payload: BackupFilePayload; preview: BackupImportPreview }
      | { ok: false; error: string; details: readonly string[] }
    > => {
      const metaCheck = validateBackupFileMeta(file);
      if (!metaCheck.valid) {
        return { ok: false, error: metaCheck.error, details: [] };
      }

      let text: string;
      try {
        text = await file.text();
      } catch {
        return {
          ok: false,
          error:
            'Could not read the selected backup file. The file may have moved or be temporarily unavailable — try selecting it again.',
          details: [],
        };
      }

      const validated = validateBackupJsonText(text);
      if (!validated.valid) {
        return { ok: false, error: validated.error, details: validated.details };
      }

      try {
        const preview = await previewBackupImport(database, validated.payload);
        return { ok: true, payload: validated.payload, preview };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not prepare backup preview.',
          details: [],
        };
      }
    },
    [database],
  );

  const commitBackupImport = useCallback(
    async (
      payload: BackupFilePayload,
      mode: BackupRestoreMode,
    ): Promise<{ ok: true; result: BackupImportResult } | { ok: false; error: string }> => {
      try {
        const result = await executeStagedBackupImport(database, payload, mode, { notifier });
        await loadAll();
        await refreshDiscoveryState();
        notifySameTabMealPlannerChange();
        notifySameTabCookbookChange();

        if (mode === 'replace') {
          showSuccessToast(`Restored ${result.importedCount} records (Replace mode)`);
        } else if (result.skippedConflictCount > 0) {
          showSuccessToast(
            `Merged ${result.importedCount} records (${result.skippedConflictCount} local conflicts preserved)`,
          );
        } else {
          showSuccessToast(`Merged ${result.importedCount} records`);
        }

        return { ok: true, result };
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Backup import failed. Your existing local data was preserved unchanged.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [database, notifier, loadAll, refreshDiscoveryState],
  );

  const restoreDeletedGroup = useCallback(
    async (group: RecentlyDeletedDisplayGroup) => {
      try {
        const res = group.isMultiEntryGroup
          ? await metadataRepo.restoreRecentlyDeletedGroup(group.groupId)
          : await metadataRepo.restoreRecentlyDeleted(group.rootEntry.deletedRecordId);

        await loadAll();
        await refreshDiscoveryState();
        notifySameTabMealPlannerChange();
        notifySameTabCookbookChange();

        if (res.restored.length > 0 && res.skippedDependents.length === 0) {
          showSuccessToast(`Restored ${group.summaryLabel}`);
        } else if (res.restored.length > 0) {
          showWarningToast(
            `Restored ${res.restored.length} item(s); ${res.skippedDependents.length} conflicting item(s) could not be restored.`,
          );
        } else if (res.skippedDependents.length > 0) {
          showWarningToast(
            `Could not restore "${group.summaryLabel}": ${res.skippedDependents[0]?.reason ?? 'Conflict with active data.'}`,
          );
        }
      } catch (err) {
        if (err instanceof RecordNotFoundError) {
          await loadAll();
          showWarningToast('Item was already restored or permanently removed.');
          return;
        }
        showErrorToast(err instanceof Error ? err.message : 'Could not restore item.');
      }
    },
    [metadataRepo, loadAll, refreshDiscoveryState],
  );

  const permanentlyDeleteGroup = useCallback(
    async (group: RecentlyDeletedDisplayGroup) => {
      try {
        if (group.isMultiEntryGroup) {
          await metadataRepo.permanentlyDeleteRecentlyDeletedGroup(group.groupId);
        } else {
          await metadataRepo.permanentlyDeleteRecentlyDeleted(group.rootEntry.deletedRecordId);
        }
        await loadAll();
        showSuccessToast(`Permanently deleted "${group.summaryLabel}"`);
      } catch (err) {
        showErrorToast(err instanceof Error ? err.message : 'Could not permanently delete item.');
      }
    },
    [metadataRepo, loadAll],
  );

  const purgeExpiredNow = useCallback(async () => {
    try {
      const res = await metadataRepo.purgeExpiredRecentlyDeleted({ batchSize: 200 });
      await loadAll();
      if (res.purgedDeletedRecordIds.length > 0) {
        showSuccessToast(
          `Purged ${res.purgedDeletedRecordIds.length} expired Recently Deleted record(s)`,
        );
      } else {
        showSuccessToast('No expired Recently Deleted items to purge');
      }
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : 'Could not run expiry cleanup.');
    }
  }, [metadataRepo, loadAll]);

  const resetAllData = useCallback(async (): Promise<boolean> => {
    try {
      await metadataRepo.resetAllPersonalData();
      await loadAll();
      await refreshDiscoveryState();
      notifySameTabMealPlannerChange();
      notifySameTabCookbookChange();
      showSuccessToast('All personal data has been reset to factory defaults');
      return true;
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : 'Could not reset personal data.');
      return false;
    }
  }, [metadataRepo, loadAll, refreshDiscoveryState]);

  return {
    isLoading,
    loadError,
    storageStatus,
    isRequestingStorage,
    exportError,
    backupHistory,
    lastBackupAt,
    deletedGroups,
    totalDeletedCount: deletedRecords.length,
    requestPersistentStorage: handleRequestPersistentStorage,
    recheckStorageStatus: handleRecheckStorageStatus,
    exportBackup: handleExportBackup,
    clearExportError: () => setExportError(null),
    inspectBackupFile,
    commitBackupImport,
    restoreDeletedGroup,
    permanentlyDeleteGroup,
    purgeExpiredNow,
    resetAllData,
    refresh: loadAll,
  };
}
