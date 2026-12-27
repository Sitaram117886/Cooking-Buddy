import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { ErrorState, PageSkeleton } from '@/components/common';
import { Badge, Button, ConfirmDialog, Dialog, Surface } from '@/components/ui';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type {
  BackupFilePayload,
  BackupImportPreview,
  BackupImportResult,
  BackupRestoreMode,
} from '@/services/backup';
import { CapabilityStatusNotice } from './components/CapabilityStatusNotice';
import { SettingsSubpageLayout } from './components/SettingsSubpageLayout';
import {
  TABLE_DISPLAY_LABELS,
  useDataManagement,
  type RecentlyDeletedDisplayGroup,
} from './hooks/useDataManagement';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Data Management & Backup subpage (`/settings/data`) (Blueprint §4.2, §13–14; D11, D15, S9-D1, S9-D3, S9-D4):
 * - Persistent storage status & explicit request.
 * - Manual JSON backup export (unencrypted disclosure, custom cover Blobs excluded per S9-D4).
 * - Safe staged JSON backup restore (`CookingBuddyImportStagingDB`) with Merge/Replace preview & validation.
 * - Recently Deleted recovery & confirmed permanent deletion across all 11 soft-deletable tables.
 * - Two-step confirmed Reset All Data restoring defaults (`defaultServings: 1`).
 */
export function DataManagementPage() {
  useDocumentTitle('Data Management & Backup — Settings');
  const dataMgmt = useDataManagement();
  const catalogue = useCatalogue();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Import dialog state
  const [importError, setImportError] = useState<{
    message: string;
    details: readonly string[];
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    payload: BackupFilePayload;
    preview: BackupImportPreview;
  } | null>(null);
  const [restoreMode, setRestoreMode] = useState<BackupRestoreMode>('merge');
  const [isImporting, setIsImporting] = useState(false);
  const [lastImportResult, setLastImportResult] = useState<BackupImportResult | null>(null);

  // Permanent delete & two-step Reset dialogs
  const [permanentDeleteTarget, setPermanentDeleteTarget] =
    useState<RecentlyDeletedDisplayGroup | null>(null);
  const [isPurgingOne, setIsPurgingOne] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  if (dataMgmt.isLoading) {
    return <PageSkeleton />;
  }

  if (dataMgmt.loadError) {
    return (
      <SettingsSubpageLayout
        title="Data Management & Backup"
        description="Manage local storage, manual JSON backups, Recently Deleted recovery, and full reset."
      >
        <ErrorState
          title="Could not load Data Management"
          message={dataMgmt.loadError.message}
          onRetry={() => {
            void dataMgmt.refresh();
          }}
        />
      </SettingsSubpageLayout>
    );
  }

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await dataMgmt.exportBackup(catalogue.bundle?.manifest.catalogueVersion ?? '1.1.0');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    setLastImportResult(null);
    const inspected = await dataMgmt.inspectBackupFile(file);
    if (!inspected.ok) {
      setImportError({ message: inspected.error, details: inspected.details });
      return;
    }

    setRestoreMode('merge');
    setPendingImport({
      fileName: file.name,
      payload: inspected.payload,
      preview: inspected.preview,
    });
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setIsImporting(true);
    try {
      const res = await dataMgmt.commitBackupImport(pendingImport.payload, restoreMode);
      if (res.ok) {
        setLastImportResult(res.result);
        setPendingImport(null);
      } else {
        setImportError({ message: res.error, details: [] });
        setPendingImport(null);
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permanentDeleteTarget) return;
    setIsPurgingOne(true);
    try {
      await dataMgmt.permanentlyDeleteGroup(permanentDeleteTarget);
      setPermanentDeleteTarget(null);
    } finally {
      setIsPurgingOne(false);
    }
  };

  const handleConfirmResetAll = async () => {
    setIsResetting(true);
    try {
      const ok = await dataMgmt.resetAllData();
      if (ok) {
        setIsResetDialogOpen(false);
      }
    } finally {
      setIsResetting(false);
    }
  };

  const storageBadge =
    dataMgmt.storageStatus === 'persisted'
      ? { tone: 'green' as const, label: 'Persistent storage granted' }
      : dataMgmt.storageStatus === 'not_persisted'
        ? { tone: 'neutral' as const, label: 'Standard browser storage' }
        : dataMgmt.storageStatus === 'declined'
          ? { tone: 'warning' as const, label: 'Not granted by browser' }
          : dataMgmt.storageStatus === 'failed'
            ? { tone: 'danger' as const, label: 'Status check failed' }
            : dataMgmt.storageStatus === 'unsupported'
              ? { tone: 'neutral' as const, label: 'Not supported by browser' }
              : { tone: 'neutral' as const, label: 'Checking…' };

  return (
    <SettingsSubpageLayout
      title="Data Management & Backup"
      description="Your personal data lives strictly in this browser's local IndexedDB database. Export manual JSON backups, restore safely, recover Recently Deleted items, or reset everything."
    >
      {/* 1. Local Storage Persistence */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-[var(--color-accent-primary)]" aria-hidden="true" />
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Local Storage Persistence
            </h2>
          </div>
          <Badge tone={storageBadge.tone}>{storageBadge.label}</Badge>
        </div>

        <p className="text-sm text-[var(--color-text-secondary)]">
          Requesting persistent storage asks your browser not to automatically evict Cooking Buddy
          data when device space runs low. Browser policy decides whether persistence is granted.
        </p>

        {dataMgmt.storageStatus === 'not_persisted' && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={dataMgmt.isRequestingStorage}
            onClick={() => void dataMgmt.requestPersistentStorage()}
          >
            Request Persistent Storage
          </Button>
        )}

        {dataMgmt.storageStatus === 'persisted' && (
          <CapabilityStatusNotice
            tone="info"
            categoryLabel="Browser Storage Policy"
            title="Persistent storage is active on this device"
            description="Your browser has agreed not to automatically clear Cooking Buddy's local data when disk space runs low. Clearing browser site data manually will still erase local records, so periodic JSON backups remain helpful."
            testId="persistent-storage-granted-notice"
          />
        )}

        {dataMgmt.storageStatus === 'declined' && (
          <CapabilityStatusNotice
            tone="warning"
            categoryLabel="Browser Storage Policy"
            title="Browser did not grant persistent storage"
            description="Your browser controls persistent storage policy automatically (or via a browser prompt in Firefox) and Cooking Buddy cannot override that decision. Your data still saves locally in IndexedDB, though the browser may clear it if device storage runs very low."
            steps={[
              'Export periodic JSON backups below so your cookbook, meal plan, and settings stay safely backed up.',
              'In browsers that use site-engagement rules (such as Chrome or Safari), bookmarking or installing Cooking Buddy — or allowing notifications — may help future requests succeed.',
              'In Firefox, retry the request and allow the browser prompt when it appears.',
            ]}
            testId="persistent-storage-declined-notice"
            actions={
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={dataMgmt.isRequestingStorage}
                  onClick={() => void dataMgmt.requestPersistentStorage()}
                >
                  Retry Request
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void dataMgmt.recheckStorageStatus()}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Check Status Again</span>
                </Button>
              </>
            }
          />
        )}

        {dataMgmt.storageStatus === 'unsupported' && (
          <CapabilityStatusNotice
            tone="info"
            categoryLabel="Browser Capability"
            title="Persistent storage requests are not supported in this browser"
            description="This browser does not expose the StorageManager persistence API. Cooking Buddy still saves your data locally in IndexedDB; export periodic JSON backups below for extra peace of mind."
            testId="persistent-storage-unsupported-notice"
          />
        )}

        {dataMgmt.storageStatus === 'failed' && (
          <CapabilityStatusNotice
            tone="danger"
            categoryLabel="Browser Capability"
            title="Could not check or request persistent storage"
            description="The browser returned an unexpected error while checking storage persistence. Your existing local data was not affected."
            testId="persistent-storage-failed-notice"
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void dataMgmt.recheckStorageStatus()}
              >
                Try Again
              </Button>
            }
          />
        )}
      </Surface>

      {/* 2. Manual JSON Backup & Staged Restore (D11, S9-D3, S9-D4) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            JSON Backup &amp; Restore
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Export your favourites, collections, personal notes, private ratings, meal plan, custom
            meals, preferences, allergies, cooking history, and timer settings to a portable JSON
            file.
          </p>
        </div>

        <div
          role="note"
          className="rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] p-3.5 text-xs leading-relaxed text-[var(--color-status-warning-hover)]"
        >
          <p className="font-semibold">Backup privacy &amp; cover-image notice</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>
              JSON backups are <strong>not encrypted by default</strong>. Store backup files in a
              safe personal location.
            </li>
            <li>
              Custom collection cover images remain device-local and are{' '}
              <strong>excluded from JSON backups</strong>; restored collections use automatic 2×2
              collages until you upload a cover again.
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="primary"
            isLoading={isExporting}
            onClick={() => void handleExport()}
            className="gap-2"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Import JSON backup file"
            onChange={(e) => {
              void handleFileSelected(e);
            }}
            className="sr-only"
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            className="gap-2"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Import JSON Backup</span>
          </Button>
        </div>

        {dataMgmt.lastBackupAt && (
          <p className="text-xs text-[var(--color-text-muted)]">
            Last backup exported: {formatTimestamp(dataMgmt.lastBackupAt)}
          </p>
        )}

        {dataMgmt.exportError && (
          <CapabilityStatusNotice
            tone="danger"
            categoryLabel="Browser Capability"
            title="Backup export could not be completed"
            description={dataMgmt.exportError}
            testId="backup-export-error-notice"
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isExporting}
                onClick={() => void handleExport()}
              >
                Retry Export
              </Button>
            }
          />
        )}

        {importError && (
          <div
            role="alert"
            className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] p-3.5 text-sm text-[var(--color-status-danger-hover)]"
          >
            <p className="font-semibold">{importError.message}</p>
            {importError.details.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5 text-xs">
                {importError.details.map((detail, idx) => (
                  <li key={idx}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {lastImportResult && (
          <div
            role="status"
            className="space-y-1 rounded-[var(--radius-md)] border border-[var(--color-status-success)]/40 bg-[var(--color-status-success-soft)] p-3.5 text-sm text-[var(--color-text-primary)]"
          >
            <p className="font-semibold">
              Backup restore complete ({lastImportResult.mode === 'replace' ? 'Replace' : 'Merge'}{' '}
              mode)
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Imported {lastImportResult.importedCount} record(s)
              {lastImportResult.skippedConflictCount > 0
                ? ` · Skipped ${lastImportResult.skippedConflictCount} conflicting record(s) to preserve existing local data`
                : ''}
              .
              {lastImportResult.excludedCustomCoverCount > 0
                ? ` ${lastImportResult.excludedCustomCoverCount} collection(s) restored with automatic collages because custom cover images are not stored in JSON backups.`
                : ''}
            </p>
          </div>
        )}

        {dataMgmt.backupHistory.length > 0 && (
          <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-3">
            <h3 className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
              Recent Export History ({dataMgmt.backupHistory.length})
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
              {dataMgmt.backupHistory.slice(0, 5).map((item) => (
                <li
                  key={item.backupId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--cb-cream-100)] px-3 py-2"
                >
                  <span className="font-medium text-[var(--color-text-primary)]">
                    {item.fileName}
                  </span>
                  <span>
                    {formatTimestamp(item.createdAt)} · {formatBytes(item.backupSizeBytes)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Surface>

      {/* 3. Recently Deleted (30-Day Recovery across all 11 soft-deletable tables, D15) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Recently Deleted ({dataMgmt.deletedGroups.length})
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Deleted personal items are kept for 30 days before automatic permanent removal. Parent
              and dependent records restore or purge together.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void dataMgmt.purgeExpiredNow()}
          >
            Purge Expired Now
          </Button>
        </div>

        {dataMgmt.deletedGroups.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
            Recently Deleted is empty.
          </p>
        ) : (
          <ul className="space-y-2.5" aria-label="Recently deleted items">
            {dataMgmt.deletedGroups.map((group) => (
              <li
                key={group.groupId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{TABLE_DISPLAY_LABELS[group.table]}</Badge>
                    {group.entries.length > 1 && (
                      <Badge tone="terracotta">{group.entries.length} linked items</Badge>
                    )}
                    <span className="text-xs font-medium text-[var(--color-text-muted)]">
                      {group.remainingDays} {group.remainingDays === 1 ? 'day' : 'days'} left
                    </span>
                  </div>
                  <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                    {group.summaryLabel}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Deleted {formatTimestamp(group.deletedAt)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void dataMgmt.restoreDeletedGroup(group)}
                    className="gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Permanently delete ${group.summaryLabel}`}
                    onClick={() => setPermanentDeleteTarget(group)}
                    className="gap-1 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Surface>

      {/* 4. Reset All Personal Data (Two-Step Confirmation — Blueprint §4.2, §13.2, S9-D1) */}
      <Surface
        variant="elevated"
        padding="md"
        radius="lg"
        className="space-y-3 border-[var(--color-status-danger)]/35"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-status-danger)]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-status-danger-hover)]">
              Reset All Personal Data
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Permanently erases all favourites, collections, personal notes, private ratings, meal
              plans, custom meals, cooking history, allergies, preferences, and Recently Deleted
              records on this device, restoring factory defaults (1 serving, Medium spice, Metric,
              Classic Bell, 1-minute snooze). The bundled recipe catalogue remains untouched. There
              is no ordinary Undo after reset.
            </p>
          </div>
        </div>

        <Button type="button" variant="destructive" onClick={() => setIsResetDialogOpen(true)}>
          Reset All Personal Data
        </Button>
      </Surface>

      {/* Backup Import Preview & Mode Selection Dialog (D11, S9-D3, S9-D4) */}
      <Dialog
        isOpen={pendingImport !== null}
        onClose={() => {
          if (!isImporting) setPendingImport(null);
        }}
        title="Preview Backup Restore"
        description={
          pendingImport
            ? `Validated "${pendingImport.fileName}" exported on ${formatTimestamp(pendingImport.preview.exportedAt)}.`
            : undefined
        }
        size="lg"
        closeOnBackdropClick={!isImporting}
        closeOnEscape={!isImporting}
        showCloseButton={!isImporting}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isImporting}
              onClick={() => setPendingImport(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={restoreMode === 'replace' ? 'destructive' : 'primary'}
              isLoading={isImporting}
              onClick={() => void handleConfirmImport()}
            >
              {restoreMode === 'replace' ? 'Replace Existing Data' : 'Merge Into Existing Data'}
            </Button>
          </>
        }
      >
        {pendingImport && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[var(--color-text-muted)]">Backup records</p>
                <p className="text-base font-semibold text-[var(--color-text-primary)]">
                  {pendingImport.preview.totalBackupRecords}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Merge to import</p>
                <p className="text-base font-semibold text-[var(--color-accent-primary)]">
                  {pendingImport.preview.mergeTotalToImport}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Merge conflicts skipped</p>
                <p className="text-base font-semibold text-[var(--color-text-primary)]">
                  {pendingImport.preview.mergeTotalSkippedConflicts}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Schema version</p>
                <p className="text-base font-semibold text-[var(--color-text-primary)]">
                  v{pendingImport.preview.schemaVersion}
                </p>
              </div>
            </div>

            {pendingImport.preview.excludedCustomCoverCount > 0 && (
              <p className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]">
                {pendingImport.preview.excludedCustomCoverCount} collection(s) in this backup had
                device-local custom cover images that are excluded from JSON backups and will
                display automatic 2×2 collages after restore.
              </p>
            )}

            <div className="space-y-2" role="radiogroup" aria-label="Backup restore mode">
              <label
                htmlFor="restore-mode-merge"
                className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-3.5 ${
                  restoreMode === 'merge'
                    ? 'border-[var(--color-accent-primary)] bg-[var(--cb-cream-100)]'
                    : 'border-[var(--color-border-subtle)]'
                }`}
              >
                <input
                  id="restore-mode-merge"
                  type="radio"
                  name="restoreMode"
                  value="merge"
                  checked={restoreMode === 'merge'}
                  disabled={isImporting}
                  onChange={() => setRestoreMode('merge')}
                  className="mt-1 h-4 w-4 accent-[var(--color-accent-primary)]"
                />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Merge (Recommended — preserves existing local data)
                  <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                    Adds non-conflicting records from the backup while preserving your existing
                    local records and settings wherever conflicts exist.
                  </span>
                </span>
              </label>

              <label
                htmlFor="restore-mode-replace"
                className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-3.5 ${
                  restoreMode === 'replace'
                    ? 'border-[var(--color-status-danger)] bg-[var(--color-status-danger-soft)]/50'
                    : 'border-[var(--color-border-subtle)]'
                }`}
              >
                <input
                  id="restore-mode-replace"
                  type="radio"
                  name="restoreMode"
                  value="replace"
                  checked={restoreMode === 'replace'}
                  disabled={isImporting}
                  onChange={() => setRestoreMode('replace')}
                  className="mt-1 h-4 w-4 accent-[var(--color-status-danger)]"
                />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Replace (Overwrites all current personal data)
                  <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                    Clears all current local personal records and Recently Deleted entries after
                    staging verification succeeds, replacing them with this backup.
                  </span>
                </span>
              </label>
            </div>

            {restoreMode === 'replace' && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] p-3 text-xs text-[var(--color-status-danger-hover)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  <strong>Warning:</strong> Replace mode overwrites your existing local personal
                  data with this backup once staging verification completes. Consider exporting a
                  fresh backup first.
                </p>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Permanent Delete Confirmation */}
      <ConfirmDialog
        isOpen={permanentDeleteTarget !== null}
        onClose={() => setPermanentDeleteTarget(null)}
        onConfirm={handleConfirmPermanentDelete}
        isConfirming={isPurgingOne}
        tone="destructive"
        title={
          permanentDeleteTarget
            ? `Permanently delete "${permanentDeleteTarget.summaryLabel}"?`
            : 'Permanently delete item?'
        }
        description="This permanently removes this item and any linked dependent records from Recently Deleted. This action cannot be undone."
        confirmLabel="Delete Permanently"
      />

      {/* Two-Step Reset All Data Confirmation (Blueprint §4.2, §13.2) */}
      <ConfirmDialog
        isOpen={isResetDialogOpen}
        onClose={() => setIsResetDialogOpen(false)}
        onConfirm={handleConfirmResetAll}
        isConfirming={isResetting}
        tone="destructive"
        title="Reset all personal data?"
        description="This will erase all your saved favourites, collections, notes, ratings, meal plans, custom meals, cooking history, allergies, and preferences on this device. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Continue to Final Confirmation"
        requireSecondConfirmation
        secondConfirmationTitle="Final confirmation: erase all personal data?"
        secondConfirmationDescription="All local personal data will be permanently cleared and factory defaults (including 1 default serving) will be restored. There is no Undo."
        secondConfirmLabel="Yes, Reset All Personal Data"
      />
    </SettingsSubpageLayout>
  );
}
