import { useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { EmptyState } from '@/components/common';
import { Button, ConfirmDialog } from '@/components/ui';
import type {
  CollectionRecipeRecord,
  CollectionRecord,
  CreateCollectionInput,
  UpdateCollectionInput,
} from '@/database';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { CookbookMutationResult } from '../hooks/useCookbookData';
import { CollectionCard } from './CollectionCard';
import { CollectionFormDialog, type CollectionFormValues } from './CollectionFormDialog';

export interface CollectionsSectionProps {
  readonly collections: readonly CollectionRecord[];
  readonly membershipsByCollectionId: ReadonlyMap<string, readonly CollectionRecipeRecord[]>;
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly onCreateCollection: (
    input: CreateCollectionInput,
  ) => Promise<CookbookMutationResult<CollectionRecord>>;
  readonly onUpdateCollection: (
    collectionId: string,
    expectedRevision: number,
    input: UpdateCollectionInput,
  ) => Promise<CookbookMutationResult<CollectionRecord>>;
  readonly onDeleteCollection: (collection: CollectionRecord) => Promise<CookbookMutationResult>;
}

/**
 * Collections tab panel inside My Cookbook (Blueprint §5.5; S8-D1, S8-D2):
 * - 2-column desktop / 1-column mobile grid of 3:1 horizontal CollectionCards.
 * - Create, edit/rename/cover customization, and destructive delete confirmation + Undo.
 */
export function CollectionsSection({
  collections,
  membershipsByCollectionId,
  recipeById,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
}: CollectionsSectionProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<CollectionRecord | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<CollectionRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleCreateSubmit = async (values: CollectionFormValues) => {
    return onCreateCollection({
      name: values.name,
      description: values.description,
      coverType: values.coverType,
      customCover: values.customCover,
    });
  };

  const handleEditSubmit = async (values: CollectionFormValues) => {
    if (!editingCollection) {
      return { ok: false, error: 'Collection is no longer selected.' };
    }
    return onUpdateCollection(editingCollection.collectionId, editingCollection.revision, {
      name: values.name,
      description: values.description,
      coverType: values.coverType,
      customCover: values.customCover,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingCollection) return;
    setIsDeleting(true);
    try {
      await onDeleteCollection(deletingCollection);
      setDeletingCollection(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
            Personal Collections ({collections.length})
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Group recipes for weeknight meals, festivals, or meal prep. Covers automatically build a
            2×2 collage or display your own local cover image.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => setIsCreateOpen(true)}
          className="gap-2"
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          <span>Create Collection</span>
        </Button>
      </div>

      {collections.length === 0 ? (
        <EmptyState
          title="No collections yet"
          description="Create your first collection to organize saved recipes into themed folders like Weeknight Dinners or Festive Sweets."
          action={
            <Button
              type="button"
              variant="primary"
              onClick={() => setIsCreateOpen(true)}
              className="gap-2"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>Create Your First Collection</span>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {collections.map((collection) => (
            <CollectionCard
              key={collection.collectionId}
              collection={collection}
              memberships={membershipsByCollectionId.get(collection.collectionId) ?? []}
              recipeById={recipeById}
              onEdit={setEditingCollection}
              onDelete={setDeletingCollection}
            />
          ))}
        </div>
      )}

      <CollectionFormDialog
        isOpen={isCreateOpen}
        mode="create"
        recipeById={recipeById}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateSubmit}
      />

      <CollectionFormDialog
        isOpen={editingCollection !== null}
        mode="edit"
        initialCollection={editingCollection}
        memberships={
          editingCollection
            ? (membershipsByCollectionId.get(editingCollection.collectionId) ?? [])
            : []
        }
        recipeById={recipeById}
        onClose={() => setEditingCollection(null)}
        onSubmit={handleEditSubmit}
      />

      <ConfirmDialog
        isOpen={deletingCollection !== null}
        onClose={() => setDeletingCollection(null)}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title={deletingCollection ? `Delete "${deletingCollection.name}"?` : 'Delete collection?'}
        description="Deleting this collection removes only the collection and its recipe links. Your recipes, favourites, personal notes, private ratings, and cooking history stay completely intact, and you can undo right away."
        confirmLabel="Delete Collection"
      />
    </div>
  );
}
