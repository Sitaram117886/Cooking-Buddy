import { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/common';
import { RecipeCard } from '@/components/recipe';
import { Badge, Button, ConfirmDialog, Container, Surface } from '@/components/ui';
import { buildCookbookPath, buildRecipeDetailsPath } from '@/constants/routes';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import {
  AddRecipesToCollectionPanel,
  CollectionCover,
  CollectionFormDialog,
  type CollectionFormValues,
} from './components';
import { useCollectionDetail } from './hooks/useCollectionDetail';

/**
 * Collection Detail page (`/cookbook/collections/:collectionId`) (S8-D1, S8-D2, S8-D4):
 * - Displays dynamic 2×2 auto-collage or custom Blob cover, collection title, description,
 *   dynamically derived recipe count, edit/cover/delete controls, and an Add Recipes picker
 *   reusing Stage 4's local search engine.
 * - Removing a recipe deletes only the collection membership with Undo recovery, preserving
 *   favourites, notes, ratings, and cooking history.
 */
export function CollectionDetailPage() {
  const { collectionId = '' } = useParams();
  const navigate = useNavigate();

  const detail = useCollectionDetail(collectionId);
  const catalogue = useCatalogue();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useDocumentTitle(
    detail.status === 'ready' && detail.collection
      ? `${detail.collection.name} — My Cookbook`
      : detail.status === 'not_found'
        ? 'Collection Not Found — My Cookbook'
        : 'Collection — My Cookbook',
  );

  const recipeById = useMemo<ReadonlyMap<string, CatalogueRecipeSummary>>(() => {
    if (!catalogue.bundle) return new Map();
    return new Map(catalogue.bundle.searchIndex.recipes.map((r) => [r.recipeId, r]));
  }, [catalogue.bundle]);

  const collectionsHomePath = buildCookbookPath('collections');

  if (detail.status === 'loading') {
    return <PageSkeleton />;
  }

  if (detail.status === 'error') {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load collection"
          message={detail.error?.message ?? 'An unexpected error occurred.'}
          onRetry={() => {
            void detail.refresh();
          }}
        />
      </Container>
    );
  }

  if (detail.status === 'not_found' || !detail.collection) {
    return (
      <Container className="py-10">
        <EmptyState
          title="Collection not found"
          description="This collection may have been deleted or the link is no longer valid."
          action={
            <Link
              to={collectionsHomePath}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to My Cookbook</span>
            </Link>
          }
        />
      </Container>
    );
  }

  const { collection, memberships, memberRecipeIds, ratingByRecipeId } = detail;

  const handleEditSubmit = async (values: CollectionFormValues) => {
    return detail.updateCollection(collection.revision, {
      name: values.name,
      description: values.description,
      coverType: values.coverType,
      customCover: values.customCover,
    });
  };

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await detail.deleteCollection();
      if (res.ok) {
        setIsDeleteOpen(false);
        void navigate(collectionsHomePath);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Container className="space-y-6 py-6 sm:py-8">
      <div>
        <Link
          to={collectionsHomePath}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--color-accent-primary)] no-underline hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Collections</span>
        </Link>
      </div>

      {/* Collection Header */}
      <Surface variant="elevated" className="p-4 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <CollectionCover
            collectionName={collection.name}
            coverType={collection.coverType}
            customCover={collection.customCover}
            memberships={memberships}
            recipeById={recipeById}
            showDecodeFallbackHint
            className="h-36 w-36 shrink-0 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] sm:h-40 sm:w-40"
          />

          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="terracotta">
                  {memberships.length} {memberships.length === 1 ? 'recipe' : 'recipes'}
                </Badge>
                <Badge tone="neutral">
                  {collection.coverType === 'custom' && collection.customCover
                    ? 'Custom Cover'
                    : 'Auto 2×2 Collage'}
                </Badge>
              </div>

              <h1 className="font-[family-name:var(--font-heading)] text-2xl leading-tight font-bold text-[var(--color-text-primary)] sm:text-3xl">
                {collection.name}
              </h1>

              {collection.description && (
                <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {collection.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="button"
                variant="primary"
                onClick={() => setIsAddOpen(true)}
                className="gap-2"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Recipes</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsEditOpen(true)}
                className="gap-2"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit &amp; Cover</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsDeleteOpen(true)}
                className="gap-2 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            </div>
          </div>
        </div>
      </Surface>

      {/* Collection Recipes List */}
      <section aria-labelledby="collection-recipes-heading" className="space-y-4">
        <h2
          id="collection-recipes-heading"
          className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]"
        >
          Recipes in this Collection ({memberships.length})
        </h2>

        {memberships.length === 0 ? (
          <EmptyState
            title="This collection is empty"
            description="Add recipes from the local catalogue here, or save any dish from its Recipe Details page."
            action={
              <Button
                type="button"
                variant="primary"
                onClick={() => setIsAddOpen(true)}
                className="gap-2"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Recipes</span>
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3" aria-label={`Recipes in ${collection.name}`}>
            {memberships.map((membership) => {
              const recipe = recipeById.get(membership.recipeId);
              const detailPath = buildRecipeDetailsPath(membership.recipeId);
              const rating = ratingByRecipeId.get(membership.recipeId);

              if (!recipe) {
                return (
                  <li key={membership.id}>
                    <Surface
                      variant="card"
                      padding="sm"
                      radius="lg"
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--cb-beige-100)] text-[var(--color-text-muted)]"
                          aria-hidden="true"
                        >
                          <AlertCircle className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={detailPath}
                              className="text-base font-semibold text-[var(--color-text-primary)] hover:underline"
                            >
                              Recipe Unavailable
                            </Link>
                            <Badge tone="warning">ID: {membership.recipeId}</Badge>
                          </div>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            This recipe is not in the current catalogue, but its link is preserved
                            in your collection.
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove Recipe ${membership.recipeId} from ${collection.name}`}
                        onClick={() => {
                          void detail.removeRecipe(membership, `Recipe ${membership.recipeId}`);
                        }}
                        className="min-h-11 gap-1.5 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Remove</span>
                      </Button>
                    </Surface>
                  </li>
                );
              }

              return (
                <li key={membership.id}>
                  <RecipeCard
                    variant="compact"
                    recipeId={recipe.recipeId}
                    name={recipe.name}
                    cuisineDisplay={recipe.cuisineDisplay}
                    totalTimeMins={recipe.totalTimeMins}
                    difficulty={recipe.difficulty}
                    placeholderKey={recipe.placeholderKey}
                    to={detailPath}
                    metaNote={rating ? `Your rating: ${rating.rating}/5 (Private)` : undefined}
                    action={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${recipe.name} from ${collection.name}`}
                        onClick={() => {
                          void detail.removeRecipe(membership, recipe.name);
                        }}
                        className="min-h-11 gap-1.5 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span className="hidden sm:inline">Remove</span>
                      </Button>
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AddRecipesToCollectionPanel
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        collectionName={collection.name}
        engine={catalogue.engine}
        existingRecipeIds={memberRecipeIds}
        onAddRecipes={detail.addRecipes}
      />

      <CollectionFormDialog
        isOpen={isEditOpen}
        mode="edit"
        initialCollection={collection}
        memberships={memberships}
        recipeById={recipeById}
        onClose={() => setIsEditOpen(false)}
        onSubmit={handleEditSubmit}
      />

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title={`Delete "${collection.name}"?`}
        description="Deleting this collection removes only the collection and its recipe links. Your recipes, favourites, personal notes, private ratings, and cooking history stay completely intact, and you can undo right away."
        confirmLabel="Delete Collection"
      />
    </Container>
  );
}

export default CollectionDetailPage;
