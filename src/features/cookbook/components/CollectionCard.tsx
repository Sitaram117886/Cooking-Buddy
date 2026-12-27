import { Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, Surface } from '@/components/ui';
import { buildCookbookCollectionPath } from '@/constants/routes';
import type { CollectionRecipeRecord, CollectionRecord } from '@/database';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import { CollectionCover } from './CollectionCover';

export interface CollectionCardProps {
  readonly collection: CollectionRecord;
  readonly memberships: readonly CollectionRecipeRecord[];
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly onEdit: (collection: CollectionRecord) => void;
  readonly onDelete: (collection: CollectionRecord) => void;
}

/**
 * 3:1 horizontal Collection Card (Blueprint §5.5; S8-D2):
 * - Left: dynamic 2×2 auto-collage or custom Blob cover.
 * - Right: collection name, optional description, dynamically derived recipe count,
 *   and independent Edit/Delete actions.
 */
export function CollectionCard({
  collection,
  memberships,
  recipeById,
  onEdit,
  onDelete,
}: CollectionCardProps) {
  const recipeCount = memberships.length;
  const detailPath = buildCookbookCollectionPath(collection.collectionId);

  return (
    <article data-testid={`collection-card-${collection.collectionId}`}>
      <Surface
        variant="card"
        padding="none"
        radius="lg"
        className="group relative flex min-h-28 overflow-hidden transition-[transform,box-shadow,border-color] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] hover:-translate-y-0.5 hover:border-[var(--color-border-strong)] hover:shadow-[var(--shadow-elevated)] sm:aspect-[3/1] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        {/* Left 1/3 cover slot (3:1 horizontal proportions) */}
        <CollectionCover
          collectionName={collection.name}
          coverType={collection.coverType}
          customCover={collection.customCover}
          memberships={memberships}
          recipeById={recipeById}
          className="w-28 shrink-0 border-r border-[var(--color-border-subtle)] sm:w-1/3"
        />

        {/* Right 2/3 metadata & actions */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3.5 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <h3 className="truncate font-[family-name:var(--font-heading)] text-base font-semibold sm:text-lg">
                <Link
                  to={detailPath}
                  className="text-[var(--color-text-primary)] no-underline transition-colors group-hover:text-[var(--color-accent-primary)] focus-visible:text-[var(--color-accent-primary)] focus-visible:underline after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-lg)] after:content-['']"
                >
                  {collection.name}
                </Link>
              </h3>

              {collection.description && (
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {collection.description}
                </p>
              )}
            </div>

            <div className="relative z-10 flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => onEdit(collection)}
                aria-label={`Edit collection ${collection.name}`}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(collection)}
                aria-label={`Delete collection ${collection.name}`}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-status-danger)] transition-colors hover:bg-[var(--color-status-danger-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-muted)]">
            <Badge tone="neutral">
              {recipeCount} {recipeCount === 1 ? 'recipe' : 'recipes'}
            </Badge>
            {collection.coverType === 'custom' && collection.customCover && (
              <span>Custom cover</span>
            )}
          </div>
        </div>
      </Surface>
    </article>
  );
}
