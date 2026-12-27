import { useMemo, useRef, type KeyboardEvent } from 'react';
import { BookOpen, FolderHeart, Heart, History, Star, StickyNote } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { ErrorState, PageHeader, PageSkeleton } from '@/components/common';
import { Container } from '@/components/ui';
import { COOKBOOK_TAB_IDS, parseCookbookTabParam, type CookbookTabId } from '@/constants/routes';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import {
  CollectionsSection,
  CookingHistorySection,
  FavouritesSection,
  MyRecipesSection,
  PersonalNotesSection,
  PersonalRatingsSection,
} from './components';
import { useCookbookData } from './hooks/useCookbookData';

interface TabDefinition {
  readonly id: CookbookTabId;
  readonly label: string;
  readonly icon: typeof FolderHeart;
}

const TAB_DEFINITIONS: readonly TabDefinition[] = [
  { id: 'collections', label: 'Collections', icon: FolderHeart },
  { id: 'my-recipes', label: 'My Recipes', icon: BookOpen },
  { id: 'favourites', label: 'Favourites', icon: Heart },
  { id: 'notes', label: 'Notes', icon: StickyNote },
  { id: 'ratings', label: 'Ratings', icon: Star },
  { id: 'history', label: 'History', icon: History },
];

/**
 * My Cookbook page (`/cookbook`) (Stage 8 + My Recipes V1.0, Blueprint §5.5; S8-D1..S8-D7, MR-D9):
 * - Single personal library hub with 6 accessible URL-synchronized tabs:
 *   Collections (default), My Recipes, Favourites, Notes, Ratings, History.
 * - Full keyboard roving tablist navigation and browser Back/Forward history sync.
 */
export function CookbookPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseCookbookTabParam(searchParams.get('tab'));

  const cookbook = useCookbookData();
  const catalogue = useCatalogue();
  const tabButtonRefs = useRef<Partial<Record<CookbookTabId, HTMLButtonElement | null>>>({});

  const activeTabLabel =
    TAB_DEFINITIONS.find((tab) => tab.id === activeTab)?.label ?? 'Collections';
  useDocumentTitle(`My Cookbook — ${activeTabLabel}`);

  const recipeById = useMemo<ReadonlyMap<string, CatalogueRecipeSummary>>(() => {
    if (!catalogue.bundle) return new Map();
    return new Map(catalogue.bundle.searchIndex.recipes.map((r) => [r.recipeId, r]));
  }, [catalogue.bundle]);

  const countsByTab: Record<CookbookTabId, number> = {
    collections: cookbook.collections.length,
    'my-recipes': cookbook.personalRecipes.length,
    favourites: cookbook.favourites.length,
    notes: cookbook.notes.length,
    ratings: cookbook.ratings.length,
    history: cookbook.history.length,
  };

  const selectTab = (nextTab: CookbookTabId) => {
    if (nextTab === activeTab && searchParams.get('tab') === nextTab) {
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', nextTab);
    setSearchParams(nextParams, { replace: false });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIndex = (currentIndex + 1) % COOKBOOK_TAB_IDS.length;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (currentIndex - 1 + COOKBOOK_TAB_IDS.length) % COOKBOOK_TAB_IDS.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = COOKBOOK_TAB_IDS.length - 1;
    }

    if (targetIndex === null) return;
    event.preventDefault();
    const targetId = COOKBOOK_TAB_IDS[targetIndex];
    if (!targetId) return;
    selectTab(targetId);
    tabButtonRefs.current[targetId]?.focus();
  };

  if (cookbook.isLoading) {
    return <PageSkeleton />;
  }

  if (cookbook.loadError) {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load My Cookbook"
          message={cookbook.loadError.message}
          onRetry={() => {
            void cookbook.refresh();
          }}
        />
      </Container>
    );
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Personal Library"
        title="My Cookbook"
        description="Your private collections, personal recipes, favourites, recipe notes, personal ratings, and cooking history — stored locally on this device."
      />

      <Container className="space-y-6 pt-6 sm:pt-8">
        {/* S8-D1: Accessible WAI-ARIA tablist synchronized with ?tab= */}
        <div className="border-b border-[var(--color-border-subtle)]">
          <div
            role="tablist"
            aria-label="My Cookbook sections"
            className="-mb-px flex gap-1 overflow-x-auto pb-0.5"
          >
            {TAB_DEFINITIONS.map((tab, index) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              const count = countsByTab[tab.id];

              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabButtonRefs.current[tab.id] = el;
                  }}
                  id={`cookbook-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`cookbook-panel-${tab.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] ${
                    isSelected
                      ? 'border-[var(--color-accent-primary)] text-[var(--color-accent-primary)]'
                      : 'border-transparent text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      isSelected
                        ? 'bg-[var(--cb-terracotta-100)] text-[var(--color-accent-primary)]'
                        : 'bg-[var(--cb-beige-200)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active tab panel */}
        <section
          id={`cookbook-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`cookbook-tab-${activeTab}`}
          tabIndex={0}
          className="focus:outline-none"
        >
          {activeTab === 'collections' && (
            <CollectionsSection
              collections={cookbook.collections}
              membershipsByCollectionId={cookbook.membershipsByCollectionId}
              recipeById={recipeById}
              onCreateCollection={cookbook.createCollection}
              onUpdateCollection={cookbook.updateCollection}
              onDeleteCollection={cookbook.deleteCollection}
            />
          )}

          {activeTab === 'my-recipes' && (
            <MyRecipesSection
              recipes={cookbook.personalRecipes}
              onDeleteRecipe={cookbook.deletePersonalRecipe}
            />
          )}

          {activeTab === 'favourites' && (
            <FavouritesSection
              favourites={cookbook.favourites}
              pendingFavouriteIds={cookbook.pendingFavouriteIds}
              onToggleFavourite={cookbook.toggleFavourite}
              ratingByRecipeId={cookbook.ratingByRecipeId}
              recipeById={recipeById}
            />
          )}

          {activeTab === 'notes' && (
            <PersonalNotesSection
              noteGroups={cookbook.noteGroups}
              totalNoteCount={cookbook.notes.length}
              recipeById={recipeById}
              engine={catalogue.engine}
              onCreateNote={cookbook.createNote}
              onUpdateNote={cookbook.updateNote}
              onDeleteNote={cookbook.deleteNote}
            />
          )}

          {activeTab === 'ratings' && (
            <PersonalRatingsSection
              ratings={cookbook.ratings}
              ratingByRecipeId={cookbook.ratingByRecipeId}
              recipeById={recipeById}
              engine={catalogue.engine}
              onSetRating={cookbook.setRating}
              onClearRating={cookbook.clearRating}
            />
          )}

          {activeTab === 'history' && (
            <CookingHistorySection
              history={cookbook.history}
              sessionNotesByHistoryId={cookbook.sessionNotesByHistoryId}
              recipeById={recipeById}
              allPersonalRecipesById={cookbook.allPersonalRecipesById}
              sessionRecipeNameBySessionId={cookbook.sessionRecipeNameBySessionId}
              onDeleteHistoryEntry={cookbook.deleteHistoryEntry}
            />
          )}
        </section>
      </Container>
    </div>
  );
}

export default CookbookPage;
