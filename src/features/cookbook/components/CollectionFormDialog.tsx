import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, RotateCcw } from 'lucide-react';
import { UnsavedChangesDialog } from '@/components/common';
import { Button, Dialog, FormField } from '@/components/ui';
import {
  ALLOWED_COVER_MIME_TYPES,
  TEXT_LIMITS,
  type CollectionCoverType,
  type CollectionRecipeRecord,
  type CollectionRecord,
} from '@/database';
import { validateCustomCoverBlob } from '@/services/cookbook';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { CookbookMutationResult } from '../hooks/useCookbookData';
import { CollectionCover } from './CollectionCover';

export interface CollectionFormValues {
  readonly name: string;
  readonly description: string | null;
  readonly coverType: CollectionCoverType;
  readonly customCover: Blob | null;
}

export interface CollectionFormDialogProps {
  readonly isOpen: boolean;
  readonly mode: 'create' | 'edit';
  readonly initialCollection?: CollectionRecord | null;
  readonly memberships?: readonly CollectionRecipeRecord[];
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly onClose: () => void;
  readonly onSubmit: (
    values: CollectionFormValues,
  ) => Promise<CookbookMutationResult<CollectionRecord>>;
}

function verifyImageFileDecodable(file: File): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(true);
  }
  // In jsdom unit tests, Image doesn't decode real pixels; detect jsdom cleanly via userAgent.
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}

/**
 * Create / Edit Collection modal (Blueprint §5.5, §12.1; S8-D2):
 * - Supports name (max 100, duplicate names allowed), optional description (max 500),
 *   custom cover Blob upload (JPEG, PNG, WebP <= 5 MB), Revert to Auto Collage,
 *   client-side decode/validation errors, StorageQuotaError safe reporting, and unsaved-change protection.
 */
export function CollectionFormDialog({
  isOpen,
  mode,
  initialCollection,
  memberships = [],
  recipeById,
  onClose,
  onSubmit,
}: CollectionFormDialogProps) {
  const initialName = mode === 'edit' ? (initialCollection?.name ?? '') : '';
  const initialDescription = mode === 'edit' ? (initialCollection?.description ?? '') : '';
  const initialCoverType: CollectionCoverType =
    mode === 'edit' && initialCollection ? initialCollection.coverType : 'auto';
  const initialCustomCover: Blob | null =
    mode === 'edit' && initialCollection ? initialCollection.customCover : null;

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [coverType, setCoverType] = useState<CollectionCoverType>(initialCoverType);
  const [customCover, setCustomCover] = useState<Blob | null>(initialCustomCover);
  const [coverChanged, setCoverChanged] = useState(false);

  const [nameError, setNameError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isCheckingCover, setIsCheckingCover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [syncKey, setSyncKey] = useState('');
  const currentSyncKey = `${isOpen ? 'open' : 'closed'}::${mode}::${initialCollection?.collectionId ?? 'new'}::${initialCollection?.revision ?? 0}`;
  if (currentSyncKey !== syncKey) {
    setSyncKey(currentSyncKey);
    if (isOpen) {
      setName(initialName);
      setDescription(initialDescription);
      setCoverType(initialCoverType);
      setCustomCover(initialCustomCover);
      setCoverChanged(false);
      setNameError(null);
      setCoverError(null);
      setSubmitError(null);
      setShowUnsavedDialog(false);
    }
  }

  const isDirty =
    name.trim() !== initialName.trim() ||
    description.trim() !== initialDescription.trim() ||
    coverChanged;

  const handleRequestClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowUnsavedDialog(true);
      return;
    }
    onClose();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so choosing the same filename again still triggers onChange.
    event.target.value = '';
    if (!file) return;

    const validation = validateCustomCoverBlob(file);
    if (!validation.valid) {
      setCoverError(validation.error);
      return;
    }

    setIsCheckingCover(true);
    try {
      const decodable = await verifyImageFileDecodable(file);
      if (!decodable) {
        setCoverError(
          'This image file appears corrupted or unreadable. Please choose another JPEG, PNG, or WebP image.',
        );
        return;
      }

      // Materialize a clean in-memory Blob detached from the temporary <input type="file">
      // handle so Safari/WebKit IndexedDB stores it reliably without UnknownError failures.
      const materializedBlob =
        typeof file.arrayBuffer === 'function'
          ? new Blob([await file.arrayBuffer()], { type: file.type })
          : file;

      setCoverError(null);
      setCoverType('custom');
      setCustomCover(materializedBlob);
      setCoverChanged(true);
    } finally {
      setIsCheckingCover(false);
    }
  };

  const handleRevertToAuto = () => {
    setCoverError(null);
    setCoverType('auto');
    setCustomCover(null);
    setCoverChanged(initialCoverType !== 'auto' || initialCustomCover !== null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Collection name is required.');
      return;
    }
    if (trimmedName.length > TEXT_LIMITS.collectionName) {
      setNameError(`Collection name must be at most ${TEXT_LIMITS.collectionName} characters.`);
      return;
    }
    const trimmedDesc = description.trim();
    if (trimmedDesc.length > TEXT_LIMITS.collectionDescription) {
      setSubmitError(
        `Description must be at most ${TEXT_LIMITS.collectionDescription} characters.`,
      );
      return;
    }

    setNameError(null);
    setSubmitError(null);
    setIsSaving(true);

    try {
      const result = await onSubmit({
        name: trimmedName,
        description: trimmedDesc.length > 0 ? trimmedDesc : null,
        coverType,
        customCover: coverType === 'custom' ? customCover : null,
      });

      if (result.ok) {
        onClose();
      } else {
        setSubmitError(result.error ?? 'Could not save collection. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onClose={handleRequestClose}
        title={mode === 'create' ? 'Create Collection' : 'Edit Collection'}
        description={
          mode === 'create'
            ? 'Organize recipes into a personal collection saved locally on this device.'
            : 'Rename your collection, update its description, or customize its cover artwork.'
        }
        size="md"
        closeOnBackdropClick={!isSaving}
        closeOnEscape={!isSaving}
        showCloseButton={!isSaving}
      >
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-5"
          noValidate
        >
          <FormField
            id="collection-name-input"
            label="Collection name"
            type="text"
            required
            value={name}
            maxLength={TEXT_LIMITS.collectionName}
            disabled={isSaving}
            errorMessage={nameError ?? undefined}
            helperText={`${name.length} / ${TEXT_LIMITS.collectionName} characters`}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(null);
            }}
            placeholder="e.g., Weeknight Dinners, Festive Sweets"
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="collection-description-input"
              className="text-sm font-medium text-[var(--color-text-primary)]"
            >
              Description (optional)
            </label>
            <textarea
              id="collection-description-input"
              rows={2}
              value={description}
              maxLength={TEXT_LIMITS.collectionDescription}
              disabled={isSaving}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about what belongs in this collection…"
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
            />
            <p className="text-xs text-[var(--color-text-muted)]">
              {description.length} / {TEXT_LIMITS.collectionDescription} characters
            </p>
          </div>

          {/* S8-D2 Cover section: live preview + custom Blob upload + Revert to Auto Collage */}
          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Collection Cover
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {coverType === 'custom' && customCover
                    ? 'Using your custom local cover image.'
                    : 'Automatic 2×2 warm editorial collage built from up to 4 recipes in this collection.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <CollectionCover
                collectionName={name.trim() || 'Collection'}
                coverType={coverType}
                customCover={customCover}
                memberships={memberships}
                recipeById={recipeById}
                showDecodeFallbackHint
                className="h-24 w-24 shrink-0 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]"
              />

              <div className="flex flex-1 flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={Array.from(ALLOWED_COVER_MIME_TYPES).join(',')}
                  aria-label="Upload custom cover image"
                  disabled={isSaving}
                  onChange={(e) => {
                    void handleFileChange(e);
                  }}
                  className="sr-only"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSaving}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {coverType === 'custom' ? 'Replace Cover Image' : 'Upload Custom Cover'}
                    </span>
                  </Button>

                  {coverType === 'custom' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isSaving}
                      onClick={handleRevertToAuto}
                      className="gap-1.5"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Revert to Auto Collage</span>
                    </Button>
                  )}
                </div>

                <p className="text-xs text-[var(--color-text-muted)]">
                  JPEG, PNG, or WebP up to 5 MB. Stored locally on this device only.
                </p>
              </div>
            </div>

            {coverError && (
              <p role="alert" className="text-xs font-medium text-[var(--color-status-danger)]">
                {coverError}
              </p>
            )}
          </div>

          {submitError && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/35 bg-[var(--color-status-danger-soft)] px-3.5 py-2.5 text-sm text-[var(--color-status-danger-hover)]"
            >
              {submitError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border-subtle)] pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isSaving}
              onClick={handleRequestClose}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isCheckingCover} isLoading={isSaving}>
              {mode === 'create' ? 'Create Collection' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Dialog>

      <UnsavedChangesDialog
        isOpen={showUnsavedDialog}
        onKeepEditing={() => setShowUnsavedDialog(false)}
        onDiscard={() => {
          setShowUnsavedDialog(false);
          onClose();
        }}
        title="Discard collection changes?"
        description="You have unsaved changes to this collection. Closing now will discard them."
      />
    </>
  );
}
