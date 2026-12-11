import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, IngredientChip } from '@/components/ui';
import type { CategoryWithIngredients } from '@/services/ingredients';
import { cn } from '@/utils/cn';

export interface CategoryBrowserProps {
  readonly categories: readonly CategoryWithIngredients[];
  readonly selectedCanonicalIds: ReadonlySet<string>;
  readonly onToggleIngredient: (ingredientId: string) => void;
}

/**
 * Browse ingredients by the 14 approved dictionary categories (Blueprint §5.3).
 * Categories stay open while selections are preserved across category switches.
 * Implements WAI-ARIA roving tab keyboard navigation (ArrowLeft/ArrowRight/Home/End)
 * and explicit aria-controls / aria-labelledby associations (AUD-06).
 */
export function CategoryBrowser({
  categories,
  selectedCanonicalIds,
  onToggleIngredient,
}: CategoryBrowserProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    () => categories[0]?.category.categoryId ?? '',
  );
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIndex = Math.max(
    0,
    categories.findIndex((c) => c.category.categoryId === activeCategoryId),
  );
  const activeCategory = categories[activeIndex] ?? categories[0] ?? null;

  if (categories.length === 0) {
    return null;
  }

  const panelId = `${baseId}-panel`;

  function selectAndFocusTab(nextIndex: number) {
    const nextCategory = categories[nextIndex];
    if (!nextCategory) return;
    setActiveCategoryId(nextCategory.category.categoryId);
    tabRefs.current[nextIndex]?.focus();
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectAndFocusTab((currentIndex + 1) % categories.length);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectAndFocusTab((currentIndex - 1 + categories.length) % categories.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectAndFocusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectAndFocusTab(categories.length - 1);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Browse by Category
        </h2>
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-primary)] transition-colors hover:bg-[var(--color-accent-primary-soft)]"
        >
          <span>{isExpanded ? 'Hide categories' : 'Show categories'}</span>
          {isExpanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="space-y-3">
          {/* Category selector tabs with WAI-ARIA roving tabindex & keyboard navigation */}
          <div role="tablist" aria-label="Ingredient categories" className="flex flex-wrap gap-2">
            {categories.map(({ category, ingredients }, index) => {
              const isSelectedTab = category.categoryId === activeCategory?.category.categoryId;
              const tabId = `${baseId}-tab-${category.categoryId}`;
              const selectedInCat = ingredients.reduce(
                (acc, ing) => acc + (selectedCanonicalIds.has(ing.ingredientId) ? 1 : 0),
                0,
              );

              return (
                <button
                  key={category.categoryId}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={tabId}
                  type="button"
                  role="tab"
                  tabIndex={isSelectedTab ? 0 : -1}
                  aria-selected={isSelectedTab}
                  aria-controls={panelId}
                  onClick={() => setActiveCategoryId(category.categoryId)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={cn(
                    'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-3.5 py-1.5 text-sm font-medium transition-colors',
                    isSelectedTab
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-white'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:border-[var(--color-accent-primary)] hover:bg-[var(--color-accent-primary-soft)]',
                  )}
                >
                  <span>{category.displayName}</span>
                  {selectedInCat > 0 && (
                    <Badge
                      tone={isSelectedTab ? 'neutral' : 'terracotta'}
                      className="px-1.5 py-0 text-xs"
                    >
                      {selectedInCat}
                    </Badge>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active category ingredient chips (stays open when toggling selections) */}
          {activeCategory && (
            <div
              id={panelId}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${activeCategory.category.categoryId}`}
              className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/60 p-3.5"
            >
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {activeCategory.category.displayName}
                </h3>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {activeCategory.ingredients.length} ingredients
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeCategory.ingredients.map((ing) => {
                  const isSelected = selectedCanonicalIds.has(ing.ingredientId);
                  return (
                    <IngredientChip
                      key={ing.ingredientId}
                      label={ing.canonicalName}
                      status={isSelected ? 'selected' : 'neutral'}
                      onClick={() => onToggleIngredient(ing.ingredientId)}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
