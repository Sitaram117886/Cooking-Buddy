import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import { AppToaster } from '@/components/common';
import {
  createDatabase,
  createMealPlannerRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import {
  formatLocalDisplayDate,
  getCurrentLocalWeekday,
  getLocalDateForWeekday,
  WEEKDAY_LABELS,
} from '@/services/meal-planner';
import { MealPlannerPage } from './MealPlannerPage';

function makeCataloguePayloads() {
  return {
    '/recipe-data/manifest.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      catalogueContentSha256: 'abc',
      counts: {
        sourceTotal: 6871,
        approvedPoolTotal: 5705,
        selectedCatalogueTotal: 2,
        chunkCount: 1,
        chunkSize: 250,
      },
      guardrails: {
        dietaryFilteringEnabled: false,
        canGuaranteeAllergySafety: false,
        assumesStaplesAvailable: false,
        supportsPublicRatings: false,
        includesNutritionSection: false,
        includesEquipmentFields: false,
      },
      searchIndex: { path: 'search-index.json', recipeCount: 2, sha256: 's', byteSize: 10 },
      matchingIndex: {
        path: 'matching-index.json',
        recipeCount: 2,
        ingredientRowCount: 2,
        sha256: 'm',
        byteSize: 10,
      },
      chunks: [
        {
          chunkId: 'recipes-001',
          path: 'recipes/recipes-001.json',
          recipeCount: 2,
          firstRecipeId: 'cb-in-00001',
          lastRecipeId: 'cb-in-00002',
          sha256: 'c',
          byteSize: 10,
        },
      ],
      referenceData: {
        ingredientDictionary: { path: 'ingredients/dictionary.json', sha256: '1', byteSize: 10 },
        ingredientNormalization: {
          path: 'ingredients/normalization_mappings.json',
          sha256: '2',
          byteSize: 10,
        },
        ingredientSubstitutions: {
          path: 'ingredients/substitutions.json',
          sha256: '3',
          byteSize: 10,
        },
        allergens: { path: 'allergens/allergens.json', sha256: '4', byteSize: 10 },
        ingredientAllergenMappings: {
          path: 'allergens/ingredient_allergen_mappings.json',
          sha256: '5',
          byteSize: 10,
        },
        cuisines: { path: 'metadata/cuisines.json', sha256: '6', byteSize: 10 },
        courses: { path: 'metadata/courses.json', sha256: '7', byteSize: 10 },
        dietProvenance: { path: 'metadata/diet_provenance.json', sha256: '8', byteSize: 10 },
      },
    },
    '/recipe-data/search-index.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 2,
      recipes: [
        {
          recipeId: 'cb-in-00001',
          chunkId: 'recipes-001',
          name: 'Poha Breakfast Bowl',
          cuisineGroup: 'Indian',
          cuisineDisplay: 'Maharashtrian Recipes',
          courseDisplay: 'Breakfast',
          isDietLikeCourse: false,
          totalTimeMins: 20,
          difficulty: 'Easy',
          quickEasyBucket: '15_to_30',
          placeholderKey: 'placeholder-indian',
          ingredientIds: ['ing-poha'],
          verifiedAllergenIds: [],
          needsReviewAllergenIds: [],
          hasUnresolvedOrAmbiguousIngredients: false,
        },
        {
          recipeId: 'cb-in-00002',
          chunkId: 'recipes-001',
          name: 'Dal Tadka',
          cuisineGroup: 'Indian',
          cuisineDisplay: 'North Indian Recipes',
          courseDisplay: 'Dinner',
          isDietLikeCourse: false,
          totalTimeMins: 35,
          difficulty: 'Easy',
          quickEasyBucket: '30_to_45',
          placeholderKey: 'placeholder-indian',
          ingredientIds: ['ing-lentils'],
          verifiedAllergenIds: [],
          needsReviewAllergenIds: [],
          hasUnresolvedOrAmbiguousIngredients: false,
        },
      ],
    },
    '/recipe-data/ingredients/dictionary.json': {
      schemaVersion: '1.0.0',
      assumesStaplesAvailable: false,
      categories: [{ categoryId: 'cat-grains', displayName: 'Grains & Pulses' }],
      ingredients: [
        {
          ingredientId: 'ing-poha',
          canonicalName: 'Poha',
          normalizedName: 'poha',
          categoryId: 'cat-grains',
          primaryLanguage: 'hi',
          aliases: [],
          distinctFrom: [],
        },
      ],
    },
    '/recipe-data/ingredients/normalization_mappings.json': {
      schemaVersion: '1.0.0',
      aliasToIngredient: [],
      ambiguousOrCompoundTerms: [],
    },
    '/recipe-data/metadata/cuisines.json': {
      schemaVersion: '1.0.0',
      topLevelGroups: [
        { groupId: 'g1', name: 'Indian', sourceRowCount: 2, approvedPoolRowCount: 2 },
      ],
      rawCuisineMappings: [
        {
          rawLabel: 'North Indian Recipes',
          normalizedDisplay: 'North Indian Recipes',
          topLevelGroup: 'Indian',
          reviewFlag: 'standard',
        },
      ],
    },
    '/recipe-data/metadata/courses.json': {
      schemaVersion: '1.0.0',
      courses: [{ rawLabel: 'Breakfast', courseId: 'c1', isDietLikeSourceLabel: false }],
    },
    '/recipe-data/allergens/allergens.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer: 'Cannot guarantee allergy safety.',
      allergens: [{ allergenId: 'alg-dairy', displayName: 'Milk & Dairy', description: 'Dairy' }],
    },
  } as Record<string, unknown>;
}

describe('Stage 9 Unit 2 — MealPlannerPage (S9-D1, S9-UI-1, D09)', () => {
  let database: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    resetCatalogueLoaderCache();
    database = createDatabase(`cb-planner-ui-${crypto.randomUUID()}`);
    notifier = new CrossTabChangeNotifier({ channelName: `cb-planner-${crypto.randomUUID()}` });
    await initializeDatabase(database);

    const payloads = makeCataloguePayloads();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        const body = payloads[url];
        if (!body) return new Response('Not Found', { status: 404 });
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    notifier.close();
    database.close();
    await database.delete();
  });

  function renderPlanner() {
    const router = createMemoryRouter(
      [
        { path: '/meal-planner', element: <MealPlannerPage /> },
        { path: '/recipes/:recipeId', element: <div>Recipe Details</div> },
      ],
      { initialEntries: ['/meal-planner'] },
    );

    return render(
      <DatabaseProvider database={database} notifier={notifier}>
        <AppToaster />
        <RouterProvider router={router} />
      </DatabaseProvider>,
    );
  }

  it('auto-selects current local weekday + date (S9-UI-1), renders all 4 slots with empty copy, adds recipes with defaultServings=1, adjusts servings, reorders, schedules custom meals, handles unavailable recipes, and clears with Undo', async () => {
    const user = userEvent.setup();
    const plannerRepo = createMealPlannerRepository(database, notifier);
    const today = getCurrentLocalWeekday();
    const todayDateFormatted = formatLocalDisplayDate(getLocalDateForWeekday(today));

    // Seed an unavailable recipe ID in Dinner for today
    await plannerRepo.addEntry({
      day: today,
      mealSlot: 'dinner',
      recipeId: 'cb-in-99999',
      servings: 2,
    });

    renderPlanner();

    // S9-UI-1: Displays today's weekday and actual local date
    await expect(
      screen.findByText(`${WEEKDAY_LABELS[today]} · Today`),
    ).resolves.toBeInTheDocument();
    expect(screen.getByText(todayDateFormatted)).toBeInTheDocument();

    // All 4 meal slots present; empty slots show "Nothing planned yet"
    expect(screen.getByRole('heading', { name: 'Breakfast' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lunch' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Evening Snacks' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dinner' })).toBeInTheDocument();
    expect(screen.getAllByText('Nothing planned yet')).toHaveLength(3);

    // Unavailable recipe preserved cleanly in Dinner
    expect(screen.getByText('Recipe Unavailable')).toBeInTheDocument();

    // Add both recipes to Breakfast (prefilled with S9-D1 defaultServings = 1)
    await user.click(screen.getByRole('button', { name: 'Add meal to Breakfast' }));
    await expect(screen.findByText('Poha Breakfast Bowl')).resolves.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Poha Breakfast Bowl/i));
    await user.click(screen.getByLabelText(/Dal Tadka/i));
    await user.click(screen.getByRole('button', { name: 'Add 2 Recipes' }));

    const breakfastSection = screen.getByTestId('meal-slot-breakfast');
    await expect(
      within(breakfastSection).findByRole('link', { name: 'Poha Breakfast Bowl' }),
    ).resolves.toHaveAttribute('href', '/recipes/cb-in-00001?servings=1');

    // Increase servings on Poha independently -> 2 servings
    await user.click(
      within(breakfastSection).getByRole('button', {
        name: 'Increase servings for Poha Breakfast Bowl',
      }),
    );
    await expect(within(breakfastSection).findByText('2 servings')).resolves.toBeInTheDocument();

    // Move Dal Tadka up (atomic reorderSlot)
    await user.click(within(breakfastSection).getByRole('button', { name: 'Move Dal Tadka up' }));
    await waitFor(() => {
      const links = within(breakfastSection).getAllByRole('link');
      expect(links[0]?.textContent).toBe('Dal Tadka');
      expect(links[1]?.textContent).toBe('Poha Breakfast Bowl');
    });

    // Add Custom Meal to Lunch
    await user.click(screen.getByRole('button', { name: 'Add meal to Lunch' }));
    await user.click(screen.getByRole('tab', { name: 'Add Custom Meal' }));
    await user.type(screen.getByLabelText(/Meal name/i), 'Homemade Curd Rice');
    await user.click(screen.getByRole('button', { name: /Create & Schedule Meal/i }));

    const lunchSection = screen.getByTestId('meal-slot-lunch');
    await expect(
      within(lunchSection).findByText('Homemade Curd Rice'),
    ).resolves.toBeInTheDocument();

    // Clear Planner -> confirmation dialog -> Undo restores entries while preserving custom meal definition
    await user.click(screen.getByRole('button', { name: /Clear Planner/i }));
    const confirmDialog = await screen.findByRole('dialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Clear Planner' }));

    await waitFor(() => expect(screen.getAllByText('Nothing planned yet')).toHaveLength(4));
    expect(await plannerRepo.listActiveCustomMeals()).toHaveLength(1);

    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await expect(
      within(lunchSection).findByText('Homemade Curd Rice'),
    ).resolves.toBeInTheDocument();
  });

  it('scrolls the mobile weekday bar only as much as necessary when a clipped day is selected (UX-D4)', async () => {
    const user = userEvent.setup();
    renderPlanner();

    const tablist = await screen.findByRole('tablist', { name: /Days of the week/i });
    const scrollToSpy = vi.fn();
    Object.defineProperty(tablist, 'scrollWidth', { configurable: true, value: 640 });
    Object.defineProperty(tablist, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(tablist, 'scrollLeft', { configurable: true, writable: true, value: 0 });
    Object.defineProperty(tablist, 'scrollTo', { configurable: true, value: scrollToSpy });

    const tabs = within(tablist).getAllByRole('tab');
    tabs.forEach((tab, idx) => {
      Object.defineProperty(tab, 'offsetLeft', { configurable: true, value: idx * 90 });
      Object.defineProperty(tab, 'offsetWidth', { configurable: true, value: 84 });
    });

    // Click Friday (index 4: offsetLeft=360, tabRight=444 > clientWidth 360 - 8 = 352)
    const fridayTab = tabs[4]!;
    await user.click(fridayTab);
    expect(fridayTab).toHaveAttribute('aria-selected', 'true');
    // Minimal scroll = tabRight (444) - clientWidth (360) + edgePad (8) = 92 (NOT force-centred)
    expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ left: 92 }));

    // When tab is already fully visible (e.g., Tuesday offsetLeft=90..174 within scrollLeft=0..360), no scroll occurs
    scrollToSpy.mockClear();
    await user.click(tabs[1]!);
    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});
