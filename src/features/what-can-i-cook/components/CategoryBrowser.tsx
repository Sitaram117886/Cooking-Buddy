import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, IngredientChip } from '@/components/ui';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '@/hooks/useVisualViewport';
import type { CategoryWithIngredients } from '@/services/ingredients';
import { cn } from '@/utils/cn';

export interface CategoryBrowserProps {
  readonly categories: readonly CategoryWithIngredients[];
  readonly selectedCanonicalIds: ReadonlySet<string>;
  readonly onToggleIngredient: (ingredientId: string) => void;
}

/**
 * Browse ingredients by the 14 approved dictionary categories (Blueprint §5.3; U3-Q1 C-1).
 * - Desktop / Tablet (>=640px): expanded by default with WAI-ARIA roving tablist/tabpanel
 *   navigation and global Hide/Show toggle; categories stay open while toggling selections.
 * - Mobile (<640px): master "Browse by Category" accordion starts collapsed by default;
 *   opening it reveals all 14 category headers, which also start individually collapsed and
 *   expand/collapse independently while staying open during ingredient selection.
 *   Uses `useMediaQuery` so only the active viewport UI is mounted (zero CSS-hidden desktop DOM).
 */
export function CategoryBrowser({
  categories,
  selectedCanonicalIds,
  onToggleIngredient,
}: CategoryBrowserProps) {
  const isMobile = useMediaQuery(MOBILE_VIEWPORT_MEDIA_QUERY, false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [isMobileSectionOpen, setIsMobileSectionOpen] = useState(false);
  const [expandedMobileIds, setExpandedMobileIds] = useState<ReadonlySet<string>>(() => new Set());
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
  const mobileListId = `${baseId}-mobile-categories`;

  function toggleMobileCategory(categoryId: string) {
    setExpandedMobileIds((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  }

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

  if (isMobile) {
    const totalSelectedInCategories = categories.reduce(
      (sum, { ingredients }) =>
        sum +
        ingredients.reduce(
          (acc, ing) => acc + (selectedCanonicalIds.has(ing.ingredientId) ? 1 : 0),
          0,
        ),
      0,
    );

    return (
      <div className="space-y-2.5" data-testid="mobile-category-accordion">
        <button
          type="button"
          data-testid="mobile-category-master-toggle"
          aria-expanded={isMobileSectionOpen}
          aria-controls={mobileListId}
          onClick={() => setIsMobileSectionOpen((prev) => !prev)}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--cb-beige-200)]/60"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="font-[family-name:var(--font-heading)] text-base font-semibold text-[var(--color-text-primary)]">
              Browse by Category
            </span>
            {totalSelectedInCategories > 0 && (
              <Badge tone="terracotta" className="px-1.5 py-0 text-xs">
                {totalSelectedInCategories}
              </Badge>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
            <span>{categories.length} categories</span>
            {isMobileSectionOpen ? (
              <ChevronUp
                className="h-4 w-4 text-[var(--color-text-secondary)]"
                aria-hidden="true"
              />
            ) : (
              <ChevronDown
                className="h-4 w-4 text-[var(--color-text-secondary)]"
                aria-hidden="true"
              />
            )}
          </span>
        </button>

        {isMobileSectionOpen && (
          <div id={mobileListId} className="space-y-2" data-testid="mobile-category-list">
            {categories.map(({ category, ingredients }) => {
              const isCatOpen = expandedMobileIds.has(category.categoryId);
              const mobilePanelId = `${baseId}-mobile-panel-${category.categoryId}`;
              const selectedInCat = ingredients.reduce(
                (acc, ing) => acc + (selectedCanonicalIds.has(ing.ingredientId) ? 1 : 0),
                0,
              );

              return (
                <div
                  key={category.categoryId}
                  className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]"
                >
                  <button
                    type="button"
                    aria-expanded={isCatOpen}
                    aria-controls={mobilePanelId}
                    onClick={() => toggleMobileCategory(category.categoryId)}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--cb-beige-200)]/60"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{category.displayName}</span>
                      {selectedInCat > 0 && (
                        <Badge tone="terracotta" className="px-1.5 py-0 text-xs">
                          {selectedInCat}
                        </Badge>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-[var(--color-text-muted)]">
                      <span>{ingredients.length}</span>
                      {isCatOpen ? (
                        <ChevronUp
                          className="h-4 w-4 text-[var(--color-text-secondary)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronDown
                          className="h-4 w-4 text-[var(--color-text-secondary)]"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </button>

                  {isCatOpen && (
                    <div
                      id={mobilePanelId}
                      className="border-t border-[var(--color-border-subtle)] bg-[var(--cb-beige-200)]/45 p-3"
                    >
                      <div className="flex flex-wrap gap-2">
                        {ingredients.map((ing) => {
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
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Desktop / Tablet (>=640px): Existing tablist + tabpanel behaviour preserved unchanged */}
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
                className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-200)]/60 p-3.5"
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
    </div>
  );
}
