import { useState, type FormEvent } from 'react';
import { FolderPlus } from 'lucide-react';
import { Button, FormField, ResponsivePanel } from '@/components/ui';
import { TEXT_LIMITS, type CollectionRecipeRecord, type CollectionRecord } from '@/database';
import type { CreateCollectionResult } from '../hooks/useRecipePersonalData';

export interface SaveToCookbookPanelProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly recipeName: string;
  readonly collections: readonly CollectionRecord[];
  readonly membershipByCollectionId: ReadonlyMap<string, CollectionRecipeRecord>;
  readonly pendingCollectionIds: ReadonlySet<string>;
  readonly onToggleCollection: (collectionId: string, collectionName: string) => Promise<void>;
  readonly onCreateCollection: (
    name: string,
    description?: string,
  ) => Promise<CreateCollectionResult>;
}

/**
 * Save to Cookbook / Collections drawer (S6-D8; Blueprint §5.4, §5.5, §9):
 * - Strictly independent from Favourites (adding to a collection never auto-favourites).
 * - Multi-collection assignment with Undo on removal.
 * - Inline collection creation with existing TEXT_LIMITS validation.
 */
export function SaveToCookbookPanel({
  isOpen,
  onClose,
  recipeName,
  collections,
  membershipByCollectionId,
  pendingCollectionIds,
  onToggleCollection,
  onCreateCollection,
}: SaveToCookbookPanelProps) {
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Please enter a collection name.');
      return;
    }
    if (trimmed.length > TEXT_LIMITS.collectionName) {
      setFormError(`Collection name must be at most ${TEXT_LIMITS.collectionName} characters.`);
      return;
    }
    if (newDescription.trim().length > TEXT_LIMITS.collectionDescription) {
      setFormError(`Description must be at most ${TEXT_LIMITS.collectionDescription} characters.`);
      return;
    }

    setFormError(null);
    setIsCreating(true);
    try {
      const res = await onCreateCollection(trimmed, newDescription.trim());
      if (res.ok) {
        setNewName('');
        setNewDescription('');
      } else {
        setFormError(res.error ?? 'Could not create collection.');
      }
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <ResponsivePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Save to Cookbook"
      description={`Organize "${recipeName}" into one or more local collections. Collections stay independent from Favourites.`}
    >
      <div className="space-y-6">
        {/* Existing collections */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Your Collections ({collections.length})
          </h3>

          {collections.length === 0 ? (
            <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
              You have not created any collections yet. Create one below to save this recipe.
            </p>
          ) : (
            <ul className="space-y-2">
              {collections.map((collection) => {
                const isMember = membershipByCollectionId.has(collection.collectionId);
                const isPending = pendingCollectionIds.has(collection.collectionId);
                return (
                  <li key={collection.collectionId}>
                    <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-3.5 py-2.5 transition-colors hover:bg-[var(--cb-beige-200)]/60">
                      <input
                        type="checkbox"
                        checked={isMember}
                        disabled={isPending}
                        onChange={() => {
                          void onToggleCollection(collection.collectionId, collection.name);
                        }}
                        className="mt-1 h-4 w-4 rounded accent-[var(--color-accent-primary)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                          {collection.name}
                        </span>
                        {collection.description && (
                          <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">
                            {collection.description}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Inline create collection form */}
        <form
          onSubmit={(e) => {
            void handleCreate(e);
          }}
          className="space-y-3 border-t border-[var(--color-border-subtle)] pt-5"
          noValidate
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
            <FolderPlus className="h-4 w-4 text-[var(--color-accent-primary)]" aria-hidden="true" />
            <span>Create New Collection</span>
          </div>

          <FormField
            id="new-collection-name"
            label="Collection name"
            required
            errorMessage={formError ?? undefined}
            helperText={`Up to ${TEXT_LIMITS.collectionName} characters. Duplicate names are allowed.`}
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (formError) setFormError(null);
            }}
            maxLength={TEXT_LIMITS.collectionName}
            placeholder="e.g., Weeknight Curries"
            disabled={isCreating}
          />

          <FormField
            id="new-collection-description"
            label="Description (optional)"
            helperText={`Up to ${TEXT_LIMITS.collectionDescription} characters.`}
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            maxLength={TEXT_LIMITS.collectionDescription}
            placeholder="Short note about this collection"
            disabled={isCreating}
          />

          <Button type="submit" variant="primary" size="md" disabled={isCreating}>
            {isCreating ? 'Creating…' : 'Create & Add Recipe'}
          </Button>
        </form>
      </div>
    </ResponsivePanel>
  );
}
