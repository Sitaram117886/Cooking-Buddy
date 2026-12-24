import { useMemo, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Badge, Button, ResponsivePanel, SearchInput } from '@/components/ui';
import { EMPTY_DISCOVERY_FILTERS, type DiscoverySearchEngine } from '@/services/search';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { AddRecipesBatchResult } from '../hooks/useCollectionDetail';

export interface AddRecipesToCollectionPanelProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly collectionName: string;
  readonly engine: DiscoverySearchEngine | null;
  readonly existingRecipeIds: ReadonlySet<string>;
  readonly onAddRecipes: (recipeIds: readonly string[]) => Promise<AddRecipesBatchResult>;
}

const MAX_VISIBLE_RESULTS = 40;

/**
 * Add Recipes picker inside Collection Detail (S8-D4):
 * - Reuses Stage 4's deterministic local `DiscoverySearchEngine` (`search-index.json`).
 * - Supports multi-recipe selection and prevents duplicate active `(collectionId, recipeId)` pairs.
 */
export function AddRecipesToCollectionPanel({
  isOpen,
  onClose,
  collectionName,
  engine,
  existingRecipeIds,
  onAddRecipes,
}: AddRecipesToCollectionPanelProps) {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) {
      setQuery('');
      setSelectedIds(new Set());
      setIsSubmitting(false);
    }
  }

  const searchResults = useMemo<readonly CatalogueRecipeSummary[]>(() => {
    if (!engine) return [];
    const trimmed = query.trim();
    if (!trimmed) {
      return engine.recipes.slice(0, MAX_VISIBLE_RESULTS);
    }
    return engine
      .search({ ...EMPTY_DISCOVERY_FILTERS, query: trimmed })
      .recipes.slice(0, MAX_VISIBLE_RESULTS);
  }, [engine, query]);

  const totalMatchCount = useMemo(() => {
    if (!engine) return 0;
    const trimmed = query.trim();
    if (!trimmed) return engine.recipes.length;
    return engine.search({ ...EMPTY_DISCOVERY_FILTERS, query: trimmed }).totalCount;
  }, [engine, query]);

  const toggleSelect = (recipeId: string) => {
    if (existingRecipeIds.has(recipeId) || isSubmitting) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(recipeId)) {
        next.delete(recipeId);
      } else {
        next.add(recipeId);
      }
      return next;
    });
  };

  const handleAddSelected = async () => {
    if (selectedIds.size === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAddRecipes(Array.from(selectedIds));
      setSelectedIds(new Set());
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ResponsivePanel
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={`Add Recipes to "${collectionName}"`}
      description="Search the local recipe catalogue by dish name, ingredient, or cuisine. Select one or more recipes to add."
      footer={
        <>
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={selectedIds.size === 0 || isSubmitting}
            isLoading={isSubmitting}
            onClick={() => {
              void handleAddSelected();
            }}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>
              {selectedIds.size > 0
                ? `Add ${selectedIds.size} ${selectedIds.size === 1 ? 'Recipe' : 'Recipes'}`
                : 'Add Selected'}
            </span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search recipes to add"
          placeholder="Search by recipe name, ingredient, or cuisine…"
          mobileFocusScroll
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
          <span>
            {query.trim()
              ? `Showing ${searchResults.length} of ${totalMatchCount.toLocaleString()} matching recipes`
              : `Showing ${searchResults.length} of ${totalMatchCount.toLocaleString()} catalogue recipes — type to narrow results`}
          </span>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="cursor-pointer font-medium text-[var(--color-accent-primary)] underline underline-offset-2"
            >
              Clear selection ({selectedIds.size})
            </button>
          )}
        </div>

        {!engine ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
            Recipe catalogue is loading…
          </p>
        ) : searchResults.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
            No recipes matched &ldquo;{query.trim()}&rdquo;. Try another dish name, ingredient, or
            cuisine.
          </p>
        ) : (
          <ul className="space-y-2" aria-label="Search results for collection">
            {searchResults.map((recipe) => {
              const alreadyAdded = existingRecipeIds.has(recipe.recipeId);
              const isSelected = selectedIds.has(recipe.recipeId);
              return (
                <li key={recipe.recipeId}>
                  <label
                    className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3.5 py-2.5 transition-colors ${
                      alreadyAdded
                        ? 'cursor-default border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] opacity-75'
                        : isSelected
                          ? 'border-[var(--color-accent-primary)] bg-[var(--cb-cream-100)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] hover:bg-[var(--cb-cream-100)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={alreadyAdded || isSelected}
                        disabled={alreadyAdded || isSubmitting}
                        onChange={() => toggleSelect(recipe.recipeId)}
                        className="h-5 w-5 shrink-0 accent-[var(--color-accent-primary)]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[var(--color-text-primary)]">
                          {recipe.name}
                        </span>
                        <span className="block truncate text-xs text-[var(--color-text-secondary)]">
                          {recipe.cuisineDisplay} · {recipe.difficulty}
                          {recipe.totalTimeMins > 0 ? ` · ${recipe.totalTimeMins} min` : ''}
                        </span>
                      </span>
                    </span>

                    {alreadyAdded && (
                      <Badge tone="green" className="shrink-0 gap-1">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>In collection</span>
                      </Badge>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ResponsivePanel>
  );
}
