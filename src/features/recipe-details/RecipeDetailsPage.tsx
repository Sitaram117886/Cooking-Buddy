import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import { EmptyState, ErrorState, Skeleton } from '@/components/common';
import { Container, Surface } from '@/components/ui';
import { parseServingsParam, ROUTES } from '@/constants/routes';
import { useDiscoveryContext } from '@/hooks/useDiscoveryContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useFavourites } from '@/hooks/useFavourites';
import { getWhatCanICookSessionState } from '@/hooks/useWhatCanICook';
import { evaluateRecipeAllergies } from '@/services/allergy';
import { analyzeRecipeIngredients, scaleRecipeIngredients } from '@/services/ingredients';
import { AllergyInformationSection } from './components/AllergyInformationSection';
import { IngredientAnalysisSummary } from './components/IngredientAnalysisSummary';
import { IngredientsSection } from './components/IngredientsSection';
import { InstructionsSection } from './components/InstructionsSection';
import { RecipeNotesPanel } from './components/RecipeNotesPanel';
import { RecipeOverviewSection } from './components/RecipeOverviewSection';
import { RecipeUnavailableState } from './components/RecipeUnavailableState';
import { SaveToCookbookPanel } from './components/SaveToCookbookPanel';
import { StickySectionNav } from './components/StickySectionNav';
import { useRecipeDetails } from './hooks/useRecipeDetails';
import { useRecipePersonalData } from './hooks/useRecipePersonalData';

function RecipeDetailsSkeleton() {
  return (
    <Container className="space-y-6 py-6 sm:py-8" aria-busy="true" aria-label="Loading recipe">
      <Surface variant="elevated" className="p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Skeleton className="aspect-[4/3] w-full rounded-[var(--radius-md)]" />
          </div>
          <div className="space-y-4 lg:col-span-7">
            <div className="flex gap-2">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-20 w-full" />
            <div className="flex gap-3">
              <Skeleton className="h-11 w-36" />
              <Skeleton className="h-11 w-36" />
            </div>
          </div>
        </div>
      </Surface>
      <Skeleton className="h-24 w-full rounded-[var(--radius-lg)]" />
      <Skeleton className="h-64 w-full rounded-[var(--radius-lg)]" />
    </Container>
  );
}

/**
 * Complete Stage 6 Recipe Details page (`/recipes/:recipeId`) (Blueprint §5.4; S6-D1..S6-D11).
 * Single scrolling page with sticky 4-section nav, deterministic quantity scaling & measurement
 * conversion, Stage 5 Ingredient Analysis integration, detailed Allergy Information without
 * safety guarantees, verbatim original/translated instructions, personal cookbook/notes panels,
 * Recipe Unavailable preservation, and Cooking Studio handoff contract.
 */
export function RecipeDetailsPage() {
  const { recipeId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const rawServingsParam = searchParams.get('servings');

  const { database, notifier } = useDatabaseContext();
  const details = useRecipeDetails(recipeId, { database });
  const { preferences, allergies, dislikedIngredients } = useDiscoveryContext();
  const { isFavourite, isPending, toggleFavourite } = useFavourites();
  const personal = useRecipePersonalData(recipeId, { database, notifier });

  const loadedRecipe = details.status === 'ready' ? details.recipe : null;
  const loadedRecipeId = loadedRecipe?.recipeId ?? null;
  const loadedBaseServings = loadedRecipe?.servings ?? 1;

  // S6-D2: Initialize from valid ?servings=N; invalid values fall back to recipe.servings.
  // Never modifies global preferences.defaultServings.
  const [servingsState, setServingsState] = useState<{
    readonly key: string;
    readonly value: number;
  }>({ key: '', value: 1 });

  const servingsSyncKey = `${loadedRecipeId ?? ''}::${rawServingsParam ?? ''}`;
  const selectedServings =
    loadedRecipe === null
      ? 1
      : servingsState.key === servingsSyncKey
        ? servingsState.value
        : parseServingsParam(rawServingsParam, loadedBaseServings);

  const handleServingsChange = (nextServings: number) => {
    setServingsState({ key: servingsSyncKey, value: nextServings });
  };

  const [stickyOffsetPx, setStickyOffsetPx] = useState(148);
  const [activeOverlay, setActiveOverlay] = useState<{
    readonly recipeId: string;
    readonly panel: 'collections' | 'notes';
  } | null>(null);

  const isCollectionsOpen =
    activeOverlay?.recipeId === recipeId && activeOverlay.panel === 'collections';
  const isNotesOpen = activeOverlay?.recipeId === recipeId && activeOverlay.panel === 'notes';
  const openCollections = () => setActiveOverlay({ recipeId, panel: 'collections' });
  const openNotes = () => setActiveOverlay({ recipeId, panel: 'notes' });
  const closeOverlay = () => setActiveOverlay(null);

  useDocumentTitle(
    details.status === 'ready'
      ? details.recipe.name
      : details.status === 'unavailable'
        ? 'Recipe Unavailable'
        : details.status === 'not_found'
          ? 'Recipe Not Found'
          : 'Recipe Details',
  );

  const measurementSystem = preferences?.measurementSystem ?? 'metric';

  // Read active What Can I Cook? session selection (in-memory only; never IndexedDB Pantry)
  const whatCanICookSession = getWhatCanICookSessionState();

  const scaled = useMemo(() => {
    if (details.status !== 'ready') return null;
    return scaleRecipeIngredients(details.recipe, selectedServings, measurementSystem);
  }, [details, selectedServings, measurementSystem]);

  const ingredientAnalysis = useMemo(() => {
    if (details.status !== 'ready') return null;
    return analyzeRecipeIngredients({
      recipe: details.recipe,
      mode: whatCanICookSession.mode,
      selectedIngredients: whatCanICookSession.selectedIngredients,
      selectedServings,
      dictionary: details.discoveryBundle.dictionary,
      normalization: details.discoveryBundle.normalization,
      substitutions: details.substitutions.approvedSubstitutions,
      dislikedIngredients,
    });
  }, [
    details,
    whatCanICookSession.mode,
    whatCanICookSession.selectedIngredients,
    selectedServings,
    dislikedIngredients,
  ]);

  const allergyEvaluation = useMemo(() => {
    if (details.status !== 'ready') return null;
    return evaluateRecipeAllergies(
      details.recipe,
      allergies,
      details.discoveryBundle.allergens,
      details.allergenMappings,
    );
  }, [details, allergies]);

  if (details.status === 'loading') {
    return <RecipeDetailsSkeleton />;
  }

  if (details.status === 'error') {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load recipe"
          message={details.error.message}
          onRetry={details.retry}
        />
      </Container>
    );
  }

  if (details.status === 'not_found') {
    return (
      <Container className="py-10">
        <EmptyState
          title="Recipe not found"
          description={`We couldn't find a recipe matching "${details.recipeId || 'this link'}". Explore the catalogue or search for another dish.`}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to={ROUTES.EXPLORE}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
              >
                Explore Recipes
              </Link>
              <Link
                to={ROUTES.SEARCH}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--color-text-primary)] no-underline hover:bg-[var(--cb-beige-200)]"
              >
                Search Catalogue
              </Link>
            </div>
          }
        />
      </Container>
    );
  }

  if (details.status === 'unavailable') {
    const unavailableLabel = `Recipe ${details.recipeId}`;
    return (
      <>
        <RecipeUnavailableState
          recipeId={details.recipeId}
          localRecords={details.localRecords}
          isFavourite={isFavourite(details.recipeId)}
          isFavouritePending={isPending(details.recipeId)}
          onToggleFavourite={() => {
            void toggleFavourite(details.recipeId, unavailableLabel);
          }}
          collectionCount={personal.memberships.length}
          onOpenCollections={openCollections}
          notesCount={personal.notes.length}
          onOpenNotes={openNotes}
        />
        <SaveToCookbookPanel
          isOpen={isCollectionsOpen}
          onClose={closeOverlay}
          recipeName={unavailableLabel}
          collections={personal.collections}
          membershipByCollectionId={personal.membershipByCollectionId}
          pendingCollectionIds={personal.pendingCollectionIds}
          onToggleCollection={personal.toggleCollectionMembership}
          onCreateCollection={personal.createAndAssignCollection}
        />
        <RecipeNotesPanel
          isOpen={isNotesOpen}
          onClose={closeOverlay}
          recipeName={unavailableLabel}
          notes={personal.notes}
          onCreateNote={personal.createNote}
          onUpdateNote={personal.updateNote}
          onDeleteNote={personal.deleteNote}
        />
      </>
    );
  }

  const { recipe } = details;
  if (!scaled || !ingredientAnalysis || !allergyEvaluation) {
    return <RecipeDetailsSkeleton />;
  }

  return (
    <div
      style={{ '--recipe-sticky-offset': `${stickyOffsetPx}px` } as CSSProperties}
      className="pb-10"
    >
      <StickySectionNav onOffsetChange={setStickyOffsetPx} />

      <Container className="space-y-8 pt-6 sm:space-y-10 sm:pt-8">
        {/* 1. Overview */}
        <RecipeOverviewSection
          recipe={recipe}
          servings={selectedServings}
          onServingsChange={handleServingsChange}
          isFavourite={isFavourite(recipe.recipeId)}
          isFavouritePending={isPending(recipe.recipeId)}
          onToggleFavourite={() => {
            void toggleFavourite(recipe.recipeId, recipe.name);
          }}
          collectionCount={personal.memberships.length}
          onOpenCollections={openCollections}
          notesCount={personal.notes.length}
          onOpenNotes={openNotes}
          personalRating={personal.personalRating}
          onSetPersonalRating={(rating) => {
            void personal.setPersonalRating(rating, recipe.name);
          }}
          onClearPersonalRating={() => {
            void personal.clearPersonalRating(recipe.name);
          }}
          resumableSession={personal.resumableSession}
          allergyEvaluation={allergyEvaluation}
          dislikes={ingredientAnalysis.dislikes}
        />

        {/* Ingredient Analysis immediately follows Overview (Blueprint §5.4) */}
        <IngredientAnalysisSummary analysis={ingredientAnalysis} isScaled={scaled.isScaled} />

        {/* 2. Ingredients (Left on Desktop) & 3. Allergy Information (Right on Desktop) */}
        <div
          data-testid="ingredients-allergy-grid"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8"
        >
          <div className="min-w-0 lg:col-span-7">
            <IngredientsSection
              scaled={scaled}
              analysis={ingredientAnalysis}
              allergyEvaluation={allergyEvaluation}
            />
          </div>
          <div className="min-w-0 lg:col-span-5">
            <AllergyInformationSection evaluation={allergyEvaluation} />
          </div>
        </div>

        {/* 4. Instructions */}
        <InstructionsSection recipe={recipe} />
      </Container>

      <SaveToCookbookPanel
        isOpen={isCollectionsOpen}
        onClose={closeOverlay}
        recipeName={recipe.name}
        collections={personal.collections}
        membershipByCollectionId={personal.membershipByCollectionId}
        pendingCollectionIds={personal.pendingCollectionIds}
        onToggleCollection={personal.toggleCollectionMembership}
        onCreateCollection={personal.createAndAssignCollection}
      />

      <RecipeNotesPanel
        isOpen={isNotesOpen}
        onClose={closeOverlay}
        recipeName={recipe.name}
        notes={personal.notes}
        onCreateNote={personal.createNote}
        onUpdateNote={personal.updateNote}
        onDeleteNote={personal.deleteNote}
      />
    </div>
  );
}

export default RecipeDetailsPage;
