import { useMemo } from 'react';
import { ChefHat, Info, Scale, SearchX, Zap } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, RecipeCardSkeleton } from '@/components/common';
import { Badge, Button, Container, Surface } from '@/components/ui';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDiscoveryContext } from '@/hooks/useDiscoveryContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useFavourites } from '@/hooks/useFavourites';
import { useMatchingIndex } from '@/hooks/useMatchingIndex';
import { useWhatCanICook } from '@/hooks/useWhatCanICook';
import { cn } from '@/utils/cn';
import { CategoryBrowser } from './components/CategoryBrowser';
import { IngredientInputPanel } from './components/IngredientInputPanel';
import { MatchResultGroup } from './components/MatchResultGroup';
import { SelectedIngredientsList } from './components/SelectedIngredientsList';

/**
 * What Can I Cook? — Ingredient-Based Discovery (Blueprint §5.3, §7.1–§7.3; S5-D1..S5-D6).
 *
 * - Quick Mode (presence-only) is the initial default.
 * - Detailed Mode adds optional quantity/unit comparison with strict same-dimension rules
 *   and displays "Unable to verify quantity" whenever reliable comparison is not possible.
 * - Switching modes preserves all selected ingredients and entered quantities.
 * - Never assumes salt, oil, water, or spices are available unless explicitly selected.
 */
export function WhatCanICookPage() {
  useDocumentTitle('What Can I Cook?');

  const catalogue = useCatalogue();
  const matching = useMatchingIndex();
  const discovery = useDiscoveryContext();
  const favourites = useFavourites();

  const wic = useWhatCanICook({
    discoveryBundle: catalogue.bundle,
    matchingBundle: matching.matchingBundle,
    dislikedIngredients: discovery.dislikedIngredients,
  });

  const allergenDisplayNames = useMemo(() => {
    const map = new Map<string, string>();
    if (catalogue.bundle) {
      for (const a of catalogue.bundle.allergens.allergens) {
        map.set(a.allergenId, a.displayName);
      }
    }
    return map;
  }, [catalogue.bundle]);

  const isLoading = catalogue.status === 'loading' || matching.status === 'loading';
  const loadError = catalogue.error ?? matching.error;

  function handleRetryLoad() {
    if (catalogue.error) catalogue.retry();
    if (matching.error) matching.retry();
  }

  return (
    <div className="space-y-8 pb-12">
      <PageHeader
        eyebrow="Ingredient Intelligence"
        title="What Can I Cook?"
        description="Select the ingredients in your kitchen to discover matching recipes — from ready-to-cook dishes to ideas just a few ingredients away."
        actions={
          <div
            role="group"
            aria-label="Matching mode"
            className="inline-flex rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-1 shadow-[var(--shadow-subtle)]"
          >
            <button
              type="button"
              aria-pressed={wic.mode === 'quick'}
              onClick={() => wic.setMode('quick')}
              className={cn(
                'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3.5 py-1.5 text-sm font-medium transition-colors',
                wic.mode === 'quick'
                  ? 'bg-[var(--color-accent-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
              )}
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>Quick Mode</span>
            </button>

            <button
              type="button"
              aria-pressed={wic.mode === 'detailed'}
              onClick={() => wic.setMode('detailed')}
              className={cn(
                'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3.5 py-1.5 text-sm font-medium transition-colors',
                wic.mode === 'detailed'
                  ? 'bg-[var(--color-accent-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
              )}
            >
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>Detailed Mode</span>
            </button>
          </div>
        }
      />

      <Container className="space-y-8">
        {loadError ? (
          <ErrorState
            title="Could not load ingredient matching data"
            message={loadError.message}
            onRetry={handleRetryLoad}
          />
        ) : isLoading ? (
          <div className="space-y-6" aria-busy="true" aria-label="Loading ingredient matcher">
            <Surface variant="elevated" padding="lg" radius="lg" className="h-44 animate-pulse" />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <RecipeCardSkeleton key={idx} />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Mode explanation & no-staple-assumption reminder */}
            <Surface variant="elevated" padding="lg" radius="lg" className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
                <p className="inline-flex items-center gap-1.5">
                  <Info className="h-4 w-4 shrink-0 text-[var(--color-accent-primary)]" />
                  <span>
                    {wic.mode === 'quick'
                      ? 'Quick Mode matches by ingredient presence only and ignores quantities.'
                      : 'Detailed Mode compares compatible quantities and units. Selections and quantities stay saved if you switch back to Quick Mode.'}
                  </span>
                </p>
                <Badge tone="neutral">
                  No staples assumed (select salt, oil, spices if on hand)
                </Badge>
              </div>

              <IngredientInputPanel
                recognizer={wic.recognizer}
                selectedCanonicalIds={wic.selectedCanonicalIds}
                pendingAmbiguous={wic.pendingAmbiguous}
                feedback={wic.feedback}
                onSubmitInput={wic.submitInput}
                onSelectCanonical={wic.addCanonical}
                onAddManual={wic.addManual}
                onDismissAmbiguous={wic.dismissAmbiguous}
              />

              <SelectedIngredientsList
                mode={wic.mode}
                selectedIngredients={wic.selectedIngredients}
                onRemove={wic.removeIngredient}
                onClearAll={wic.clearAllIngredients}
                onUpdateQuantityInput={wic.updateQuantityInput}
                onUpdateUnit={wic.updateUnit}
              />

              {wic.recognizer && (
                <div className="border-t border-[var(--color-border-subtle)] pt-4">
                  <CategoryBrowser
                    categories={wic.recognizer.categories}
                    selectedCanonicalIds={wic.selectedCanonicalIds}
                    onToggleIngredient={wic.toggleCanonical}
                  />
                </div>
              )}
            </Surface>

            {/* Results area */}
            {wic.selectedIngredients.length === 0 ? (
              <EmptyState
                icon={<ChefHat className="h-6 w-6" aria-hidden="true" />}
                title="Select ingredients to see what you can cook"
                description="Type an ingredient in English, Hindi, or regional names (like Aloo, Dahi, Shimla mirch, or Bhindi) or pick from the categories above."
              />
            ) : wic.matchOutput && wic.matchOutput.totalMatched === 0 ? (
              <EmptyState
                icon={<SearchX className="h-6 w-6" aria-hidden="true" />}
                title="No matching recipes yet"
                description={
                  wic.matchOutput.canonicalSelectedCount === 0
                    ? 'Your manual ingredients are kept selected, but they do not match any curated catalogue ingredient yet. Add a recognized ingredient from search or categories to see recipes.'
                    : 'No curated recipes matched the current ingredient selection. Try adding another ingredient or clearing filters.'
                }
                action={
                  <Button type="button" variant="secondary" onClick={wic.clearAllIngredients}>
                    Clear selected ingredients
                  </Button>
                }
              />
            ) : wic.matchOutput ? (
              <div className="space-y-10" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--color-text-secondary)]">
                  <p>
                    Found{' '}
                    <strong className="text-[var(--color-text-primary)]">
                      {wic.matchOutput.totalMatched.toLocaleString()}
                    </strong>{' '}
                    matching {wic.matchOutput.totalMatched === 1 ? 'recipe' : 'recipes'} across{' '}
                    {wic.mode === 'quick' ? 'Quick Mode' : 'Detailed Mode'}.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {wic.matchOutput.ready.length > 0 && (
                      <Badge tone="green">
                        Ready to Cook: {wic.matchOutput.ready.length.toLocaleString()}
                      </Badge>
                    )}
                    {wic.matchOutput.almostReady.length > 0 && (
                      <Badge tone="warning">
                        Almost Ready: {wic.matchOutput.almostReady.length.toLocaleString()}
                      </Badge>
                    )}
                    {wic.matchOutput.exploreMore.length > 0 && (
                      <Badge tone="neutral">
                        Explore More: {wic.matchOutput.exploreMore.length.toLocaleString()}
                      </Badge>
                    )}
                  </div>
                </div>

                <MatchResultGroup
                  id="group-ready-to-cook"
                  title="Ready to Cook"
                  description={
                    wic.mode === 'quick'
                      ? 'All essential ingredients are available.'
                      : 'All essential ingredients are available and their required quantities are verified.'
                  }
                  badgeTone="green"
                  matches={wic.matchOutput.ready}
                  allergies={discovery.allergies}
                  allergenDisplayNames={allergenDisplayNames}
                  isFavourite={favourites.isFavourite}
                  isFavouritePending={favourites.isPending}
                  onToggleFavourite={favourites.toggleFavourite}
                />

                <MatchResultGroup
                  id="group-almost-ready"
                  title="Almost Ready"
                  description={
                    wic.mode === 'quick'
                      ? '1–3 essential ingredients missing.'
                      : '1–3 essential ingredients missing or short, or awaiting quantity verification.'
                  }
                  badgeTone="warning"
                  matches={wic.matchOutput.almostReady}
                  allergies={discovery.allergies}
                  allergenDisplayNames={allergenDisplayNames}
                  isFavourite={favourites.isFavourite}
                  isFavouritePending={favourites.isPending}
                  onToggleFavourite={favourites.toggleFavourite}
                />

                <MatchResultGroup
                  id="group-explore-more"
                  title="Explore More"
                  description="4 or more essential ingredients missing or short."
                  badgeTone="neutral"
                  matches={wic.matchOutput.exploreMore}
                  allergies={discovery.allergies}
                  allergenDisplayNames={allergenDisplayNames}
                  isFavourite={favourites.isFavourite}
                  isFavouritePending={favourites.isPending}
                  onToggleFavourite={favourites.toggleFavourite}
                />
              </div>
            ) : null}
          </>
        )}
      </Container>
    </div>
  );
}

export default WhatCanICookPage;
