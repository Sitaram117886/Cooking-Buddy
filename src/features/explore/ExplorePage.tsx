import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, Clock, Sparkles } from 'lucide-react';
import { BrandLogo, ErrorState, PageSection, RecipeCardSkeleton } from '@/components/common';
import { FavouriteButton, RecipeCard, RecipeIllustration } from '@/components/recipe';
import { Badge, Container, Surface } from '@/components/ui';
import { APP_NAME, APP_TAGLINE } from '@/constants/app';
import { ROUTES, buildRecipeDetailsPath } from '@/constants/routes';
import { GlobalSearchBox } from '@/features/search/components/GlobalSearchBox';
import { buildSearchUrl } from '@/features/search/urlState';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDiscoveryContext } from '@/hooks/useDiscoveryContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useFavourites } from '@/hooks/useFavourites';
import { useScrollCardReveal } from '@/hooks/useScrollCardReveal';
import { evaluateCardAllergy } from '@/services/allergy';
import {
  QUICK_EASY_EXPLORE_BUCKETS,
  getBrowseByCuisineSummaries,
  getFeaturedCollectionSummaries,
  getQuickAndEasyRecipes,
  getQuickEasyBucketCounts,
  type QuickEasyExploreBucket,
} from '@/services/explore';
import { cn } from '@/utils/cn';
import { TodaysMealPlanSection } from './components/TodaysMealPlanSection';

/**
 * Explore Homepage (Blueprint §5.1, Stage 9 S9-UI-2) — exact five approved sections in order:
 * (1) Hero + Search
 * (2) Today's Meal Plan (compact, read-only local-weekday snapshot)
 * (3) Browse by Cuisine (Indian, Continental, Other)
 * (4) Featured Collections (vertical grid of 6 verified rule-based collections, no carousel)
 * (5) Quick & Easy Recipes (Under 15, 15-30, 30-45 minutes)
 */
export function ExplorePage() {
  useDocumentTitle('Explore');
  const navigate = useNavigate();
  const catalogue = useCatalogue();
  const { preferredCuisines, allergies } = useDiscoveryContext();
  const { isFavourite, isPending, toggleFavourite } = useFavourites();

  const [heroQuery, setHeroQuery] = useState('');
  const [isHeroSearchFocused, setIsHeroSearchFocused] = useState(false);
  const [activeQuickBucket, setActiveQuickBucket] = useState<QuickEasyExploreBucket>('under_15');
  const isHeroSearchExpanded = isHeroSearchFocused || heroQuery.length > 0;
  const quickEasyReveal = useScrollCardReveal({
    scopeKey: `explore-quick-${activeQuickBucket}`,
    enabled: catalogue.status === 'ready',
  });

  const allergenNameMap = useMemo(() => {
    if (!catalogue.bundle) return undefined;
    return new Map(catalogue.bundle.allergens.allergens.map((a) => [a.allergenId, a.displayName]));
  }, [catalogue.bundle]);

  const recipes = catalogue.bundle?.searchIndex.recipes;

  const recipeById = useMemo(() => new Map((recipes ?? []).map((r) => [r.recipeId, r])), [recipes]);

  const cuisineGroups = useMemo(
    () => (recipes ? getBrowseByCuisineSummaries(recipes, preferredCuisines) : []),
    [recipes, preferredCuisines],
  );

  const featuredCollections = useMemo(
    () => (recipes ? getFeaturedCollectionSummaries(recipes) : []),
    [recipes],
  );

  const quickEasyCounts = useMemo(
    () => (recipes ? getQuickEasyBucketCounts(recipes) : null),
    [recipes],
  );

  const quickEasyRecipes = useMemo(
    () => (recipes ? getQuickAndEasyRecipes(recipes, activeQuickBucket, preferredCuisines, 6) : []),
    [recipes, activeQuickBucket, preferredCuisines],
  );

  const activeBucketMeta =
    QUICK_EASY_EXPLORE_BUCKETS.find((b) => b.id === activeQuickBucket) ??
    QUICK_EASY_EXPLORE_BUCKETS[0]!;

  return (
    <div className="pb-6">
      {/* Section 1: Hero + Search (Blueprint §5.1; UX-D1, UX-D2, UX-D7) */}
      <section aria-labelledby="explore-hero-heading" className="pt-4 pb-4 sm:pt-8 sm:pb-6">
        <Container>
          <div className="cb-hero-veil mx-auto flex max-w-4xl flex-col items-center space-y-4 rounded-[var(--radius-xl)] py-2 sm:space-y-5 sm:py-3">
            <div className="space-y-2 text-center">
              <h1
                id="explore-hero-heading"
                className="sr-only sm:not-sr-only sm:flex sm:justify-center"
              >
                <BrandLogo variant="hero" decorative className="hidden sm:block" />
                <span className="sr-only">{APP_NAME}</span>
              </h1>
              <p
                data-testid="explore-hero-tagline"
                className="hidden text-base font-medium text-[var(--color-text-secondary)] sm:block sm:text-lg"
              >
                {APP_TAGLINE}
              </p>
            </div>

            <div
              data-testid="hero-search-container"
              data-expanded={isHeroSearchExpanded ? 'true' : 'false'}
              onFocus={() => setIsHeroSearchFocused(true)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsHeroSearchFocused(false);
                }
              }}
              className={cn(
                'mx-auto w-full transition-[max-width] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] motion-reduce:transition-none',
                isHeroSearchExpanded ? 'sm:max-w-3xl' : 'sm:max-w-md',
              )}
            >
              <GlobalSearchBox
                value={heroQuery}
                onChange={setHeroQuery}
                engine={catalogue.engine}
                onSubmitQuery={(q) => void navigate(buildSearchUrl({ query: q }))}
                onSelectRecipe={(recipe) => void navigate(buildSearchUrl({ query: recipe.name }))}
                onSelectIngredient={(ing) =>
                  void navigate(buildSearchUrl({ query: ing.canonicalName }))
                }
                onSelectCuisine={(c) =>
                  void navigate(buildSearchUrl({ cuisines: [c.cuisineDisplay] }))
                }
                onSelectRecentRecipe={(entry) =>
                  void navigate(buildRecipeDetailsPath(entry.recipeId))
                }
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-0.5">
              <Link
                to={ROUTES.WHAT_CAN_I_COOK}
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] no-underline shadow-[var(--shadow-subtle)] transition-colors hover:bg-[var(--color-accent-primary-hover)]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>What Can I Cook?</span>
              </Link>
              <Link
                to={ROUTES.SEARCH}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-primary)] no-underline transition-colors hover:bg-[var(--cb-beige-200)]"
              >
                <span>Browse all recipes</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      {catalogue.status === 'error' ? (
        <Container className="py-8">
          <ErrorState
            title="Unable to load the recipe catalogue"
            message={
              catalogue.error?.message ??
              'The recipe catalogue could not be loaded right now. Please try again.'
            }
            preservedInputNote="Your locally saved personal data remains intact."
            onRetry={catalogue.retry}
          />
        </Container>
      ) : (
        <>
          {/* Section 2: Today's Meal Plan (Stage 9 S9-UI-2) */}
          <TodaysMealPlanSection
            recipeById={recipeById}
            isCatalogueReady={catalogue.status === 'ready'}
          />

          {/* Section 3: Browse by Cuisine (Blueprint §5.1) */}
          <PageSection
            id="browse-by-cuisine"
            title="Browse by Cuisine"
            description="Explore Indian, Continental, and world cuisines with original regional labels preserved."
            headingBackdrop="veil"
          >
            {catalogue.status === 'loading' ? (
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading cuisine categories"
                className="grid grid-cols-1 gap-4 sm:grid-cols-3"
              >
                <RecipeCardSkeleton variant="compact" className="min-h-[132px]" />
                <RecipeCardSkeleton variant="compact" className="min-h-[132px]" />
                <RecipeCardSkeleton variant="compact" className="min-h-[132px]" />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {cuisineGroups.map((item) => (
                  <Link
                    key={item.group}
                    to={buildSearchUrl({ cuisineGroups: [item.group] })}
                    className="group block rounded-[var(--radius-lg)] no-underline"
                  >
                    <Surface
                      variant="card"
                      padding="md"
                      radius="lg"
                      className="flex h-full min-h-[132px] items-center gap-4 transition-shadow duration-[var(--motion-fast)] group-hover:shadow-[var(--shadow-elevated)]"
                    >
                      <div className="w-20 shrink-0">
                        <RecipeIllustration
                          assetId={
                            item.group === 'Indian'
                              ? 'food-001'
                              : item.group === 'Continental'
                                ? 'food-074'
                                : 'food-038'
                          }
                          placeholderKey={item.placeholderKey}
                          aspectRatio="square"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-primary)]">
                            {item.label}
                          </h3>
                          {item.isPreferred && <Badge tone="green">Preferred</Badge>}
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {item.description}
                        </p>
                        <p className="text-xs font-semibold text-[var(--color-accent-primary-hover)]">
                          {item.recipeCount.toLocaleString()} recipes
                        </p>
                      </div>
                    </Surface>
                  </Link>
                ))}
              </div>
            )}
          </PageSection>

          {/* Section 4: Featured Collections — vertical grid, not carousel (Blueprint §5.1, S4-D3) */}
          <PageSection
            id="featured-collections"
            title="Featured Collections"
            headingBackdrop="veil"
          >
            {catalogue.status === 'loading' ? (
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading featured collections"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <RecipeCardSkeleton key={i} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {featuredCollections.map((collection) => (
                  <Link
                    key={collection.id}
                    to={buildSearchUrl({ collectionId: collection.id })}
                    className="group block h-full rounded-[var(--radius-lg)] no-underline"
                  >
                    <Surface
                      variant="card"
                      padding="none"
                      radius="lg"
                      className="flex h-full flex-col overflow-hidden transition-shadow duration-[var(--motion-fast)] group-hover:shadow-[var(--shadow-elevated)]"
                    >
                      <div className="p-3 pb-0">
                        <RecipeIllustration
                          assetId={collection.illustrationAssetId}
                          placeholderKey={collection.placeholderKey}
                          aspectRatio="16/9"
                          disclosure="badge"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                        <div className="space-y-1">
                          <h3 className="text-lg font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-primary)]">
                            {collection.title}
                          </h3>
                          <p className="text-sm text-[var(--color-text-secondary)]">
                            {collection.description}
                          </p>
                        </div>
                        <p className="pt-1 text-xs font-semibold text-[var(--color-accent-primary-hover)]">
                          {collection.recipeCount.toLocaleString()} recipes
                        </p>
                      </div>
                    </Surface>
                  </Link>
                ))}
              </div>
            )}
          </PageSection>

          {/* Section 5: Quick & Easy Recipes (Blueprint §5.1: Under 15, 15-30, 30-45 mins) */}
          <PageSection
            id="quick-and-easy"
            title="Quick & Easy Recipes"
            description="Grouped by verified total cooking time to help you pick a meal that fits your schedule."
            headingBackdrop="veil"
            actions={
              <Link
                to={buildSearchUrl({ timeBuckets: [activeQuickBucket] })}
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--color-accent-primary-hover)] no-underline hover:underline"
              >
                <span>See all {activeBucketMeta.label.toLowerCase()}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          >
            <div
              role="tablist"
              aria-label="Quick and easy cooking times"
              className="flex flex-wrap gap-2"
            >
              {QUICK_EASY_EXPLORE_BUCKETS.map((bucket) => {
                const isActive = bucket.id === activeQuickBucket;
                const count = quickEasyCounts?.[bucket.id];
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveQuickBucket(bucket.id)}
                    className={cn(
                      'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-medium transition-colors duration-[var(--motion-fast)]',
                      isActive
                        ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] shadow-[var(--shadow-subtle)]'
                        : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
                    )}
                  >
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{bucket.label}</span>
                    {count !== undefined && (
                      <span
                        className={cn(
                          'rounded-[var(--radius-pill)] px-1.5 py-0.5 text-xs',
                          isActive
                            ? 'bg-black/20 text-[var(--color-text-on-accent)]'
                            : 'bg-black/5',
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {catalogue.status === 'loading' ? (
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading quick recipes"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <RecipeCardSkeleton key={i} />
                ))}
              </div>
            ) : (
              <div
                data-testid="explore-quick-easy-grid"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                {quickEasyRecipes.map((recipe) => {
                  const allergy = evaluateCardAllergy(recipe, allergies, allergenNameMap);
                  return (
                    <div
                      key={recipe.recipeId}
                      ref={quickEasyReveal.registerCard}
                      className="cb-scroll-slot h-full"
                    >
                      <div className="cb-scroll-card h-full">
                        <RecipeCard
                          recipeId={recipe.recipeId}
                          name={recipe.name}
                          cuisineDisplay={recipe.cuisineDisplay}
                          totalTimeMins={recipe.totalTimeMins}
                          difficulty={recipe.difficulty}
                          placeholderKey={recipe.placeholderKey}
                          to={buildRecipeDetailsPath(recipe.recipeId)}
                          allergyIndicator={allergy.status}
                          allergyLabel={allergy.label}
                          metaNote={recipe.isDietLikeCourse ? undefined : recipe.courseDisplay}
                          action={
                            <FavouriteButton
                              recipeName={recipe.name}
                              isFavourite={isFavourite(recipe.recipeId)}
                              isPending={isPending(recipe.recipeId)}
                              onToggle={() => void toggleFavourite(recipe.recipeId, recipe.name)}
                            />
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </PageSection>
        </>
      )}
    </div>
  );
}

export default ExplorePage;
