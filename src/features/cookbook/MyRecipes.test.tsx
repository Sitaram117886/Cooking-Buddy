import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import { AppToaster } from '@/components/common';
import {
  createCookingSessionsRepository,
  createDatabase,
  createPersonalRecipesRepository,
  createSessionNotesRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  restoreRecentlyDeletedRecord,
  type CookingBuddyDatabase,
} from '@/database';
import { CookingIngredientsPanel } from '@/features/cooking-studio/components/CookingIngredientsPanel';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { buildPersonalRecipeSnapshot } from '@/services/cooking';
import { CookbookPage } from './CookbookPage';
import { MY_RECIPES_PRIVACY_NOTICE } from './components';
import { MyRecipeDetailPage } from './MyRecipeDetailPage';
import { MyRecipeEditorPage } from './MyRecipeEditorPage';

function makeMinimalCatalogueFetchMock() {
  const manifest = {
    schemaVersion: '1.0.0',
    catalogueVersion: '1.0.0',
    catalogueContentSha256: 'abc',
    counts: {
      sourceTotal: 6871,
      approvedPoolTotal: 5705,
      selectedCatalogueTotal: 1,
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
    searchIndex: { path: 'search-index.json', recipeCount: 1, sha256: 's', byteSize: 10 },
    matchingIndex: {
      path: 'matching-index.json',
      recipeCount: 1,
      ingredientRowCount: 1,
      sha256: 'm',
      byteSize: 10,
    },
    chunks: [
      {
        chunkId: 'recipes-001',
        path: 'recipes/recipes-001.json',
        recipeCount: 1,
        firstRecipeId: 'cb-in-00001',
        lastRecipeId: 'cb-in-00001',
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
  };

  const payloads: Record<string, unknown> = {
    'manifest.json': manifest,
    'search-index.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 1,
      recipes: [
        {
          recipeId: 'cb-in-00001',
          chunkId: 'recipes-001',
          name: 'Paneer Tikka Masala',
          cuisineGroup: 'Indian',
          cuisineDisplay: 'North Indian Recipes',
          courseDisplay: 'Dinner',
          isDietLikeCourse: false,
          totalTimeMins: 40,
          difficulty: 'Medium',
          quickEasyBucket: '30_to_45',
          placeholderKey: 'placeholder-indian',
          ingredientIds: ['ing-paneer'],
          verifiedAllergenIds: ['alg-dairy'],
          needsReviewAllergenIds: [],
          hasUnresolvedOrAmbiguousIngredients: false,
        },
      ],
    },
    'ingredients/dictionary.json': {
      schemaVersion: '1.0.0',
      ingredients: [
        {
          ingredientId: 'ing-paneer',
          canonicalName: 'Paneer',
          normalizedName: 'paneer',
          categoryId: 'cat-dairy',
          aliases: [],
        },
      ],
    },
    'ingredients/normalization_mappings.json': { schemaVersion: '1.0.0', mappings: [] },
    'allergens/allergens.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer: 'Cannot guarantee allergy safety.',
      coconutPolicyNote: 'Coconut is tracked separately.',
      allergens: [],
    },
    'metadata/cuisines.json': { schemaVersion: '1.0.0', cuisines: [] },
    'metadata/courses.json': { schemaVersion: '1.0.0', courses: [] },
    'metadata/diet_provenance.json': { schemaVersion: '1.0.0', dietaryLabels: [] },
  };

  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    for (const [suffix, data] of Object.entries(payloads)) {
      if (url.endsWith(suffix)) {
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }
    return new Response('Not Found', { status: 404 });
  });
}

describe('My Recipes feature integration (MR-D1 through MR-D11)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    resetCatalogueLoaderCache();
    fetchSpy = makeMinimalCatalogueFetchMock();
    db = createDatabase(`cb-my-recipes-ui-${Date.now()}-${Math.random()}`);
    notifier = new CrossTabChangeNotifier();
    await initializeDatabase(db);
  });

  afterEach(async () => {
    fetchSpy.mockRestore();
    notifier.close();
    db.close();
    await db.delete();
  });

  function renderMyRecipesApp(initialPath = '/cookbook') {
    const router = createMemoryRouter(
      [
        { path: '/cookbook', element: <CookbookPage /> },
        { path: '/cookbook/my-recipes/new', element: <MyRecipeEditorPage /> },
        { path: '/cookbook/my-recipes/:recipeId', element: <MyRecipeDetailPage /> },
        { path: '/cookbook/my-recipes/:recipeId/edit', element: <MyRecipeEditorPage /> },
      ],
      { initialEntries: [initialPath] },
    );

    const view = render(
      <DatabaseProvider database={db} notifier={notifier}>
        <AppToaster />
        <RouterProvider router={router} />
      </DatabaseProvider>,
    );
    return { ...view, router };
  }

  it('places My Recipes as the 2nd My Cookbook tab with Collections default (MR-D9) and displays verbatim privacy notice', async () => {
    const user = userEvent.setup();
    renderMyRecipesApp('/cookbook');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Cookbook', level: 1 })).toBeInTheDocument();
    });

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(6);
    expect(tabs[0]).toHaveTextContent(/Collections/i);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveTextContent(/My Recipes/i);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');

    await user.click(tabs[1]!);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(MY_RECIPES_PRIVACY_NOTICE)).toBeInTheDocument();
    expect(screen.getByText('No personal recipes yet')).toBeInTheDocument();
  });

  it('supports create, Move Up/Down reordering (MR-D4), detail view, edit with UnsavedChangesDialog (MR-D11), and delete + Undo (MR-D1)', async () => {
    const user = userEvent.setup();
    renderMyRecipesApp('/cookbook/my-recipes/new');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Create Personal Recipe', level: 1 }),
      ).toBeInTheDocument();
    });

    // Verbatim privacy notice shown on create page; no image upload or duplicate controls (MR-D3, MR-D5)
    expect(screen.getByText(MY_RECIPES_PRIVACY_NOTICE)).toBeInTheDocument();
    expect(screen.queryByLabelText(/image|photo|cover/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Recipe Name/i), "Nani's Jeera Aloo");
    await user.type(screen.getByLabelText(/Description/i), 'Crisp spiced baby potatoes');

    // Fill ingredient 1 and add ingredient 2, then reorder ingredient 2 up to position 1
    await user.type(screen.getByLabelText(/Ingredient 1 Name/i), 'Cumin seeds');
    await user.type(screen.getByLabelText(/Quantity \(optional\)/i), '1 tsp');
    await user.click(screen.getByRole('button', { name: /Add Ingredient/i }));

    const ing2Row = screen.getByTestId('ingredient-row-1');
    await user.type(within(ing2Row).getByLabelText(/Ingredient 2 Name/i), 'Baby potatoes');
    await user.type(within(ing2Row).getByLabelText(/Quantity \(optional\)/i), '500 g halved');
    await user.click(screen.getByRole('button', { name: 'Move ingredient 2 up' }));

    // Fill step 1 and add step 2, then reorder step 2 up to position 1
    await user.type(screen.getByLabelText(/^Step 1/i), 'Toss boiled potatoes with spices.');
    await user.click(screen.getByRole('button', { name: /Add Step/i }));
    await user.type(screen.getByLabelText(/^Step 2/i), 'Heat ghee and crackle cumin seeds.');
    await user.click(screen.getByRole('button', { name: 'Move step 2 up' }));

    await user.click(screen.getByRole('button', { name: 'Create Recipe' }));

    // Navigates to dedicated detail page with reordered ingredients and steps
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: "Nani's Jeera Aloo", level: 1 }),
      ).toBeInTheDocument();
    });

    const ingItems = within(screen.getByRole('list', { name: 'Ingredients' })).getAllByRole(
      'listitem',
    );
    expect(ingItems[0]).toHaveTextContent('Baby potatoes');
    expect(ingItems[0]).toHaveTextContent('500 g halved');
    expect(ingItems[1]).toHaveTextContent('Cumin seeds');

    const stepItems = within(
      screen.getByRole('list', { name: 'Cooking instructions' }),
    ).getAllByRole('listitem');
    expect(stepItems[0]).toHaveTextContent('Heat ghee and crackle cumin seeds.');
    expect(stepItems[1]).toHaveTextContent('Toss boiled potatoes with spices.');

    // MR-D7 boundary: no Favourite, Collection, Rating, or Meal Planner controls
    expect(screen.queryByRole('button', { name: /favourite/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /collection/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /meal plan/i })).not.toBeInTheDocument();

    // Navigate to Edit and test UnsavedChangesDialog
    await user.click(screen.getByRole('link', { name: /Edit Recipe/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Edit Personal Recipe', level: 1 }),
      ).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/Recipe Name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Crispy Jeera Aloo');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await expect(screen.findByText('Discard recipe changes?')).resolves.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText(/Recipe Name/i)).toHaveValue('Crispy Jeera Aloo');

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Crispy Jeera Aloo', level: 1 }),
      ).toBeInTheDocument();
    });

    // Delete with confirmation dialog -> returns to My Recipes tab -> Undo restores it
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    const confirmDialog = await screen.findByRole('dialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete Recipe' }));

    await waitFor(() => {
      expect(screen.getByText('No personal recipes yet')).toBeInTheDocument();
    });

    const undoBtn = await screen.findByRole('button', { name: 'Undo' });
    await user.click(undoBtn);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Crispy Jeera Aloo' })).toBeInTheDocument();
    });
  });

  it('displays MR-D2 History current name + subtle (previousName), preserves deleted personal recipes with My Recipe (Deleted), and reconnects on restore', async () => {
    const personalRepo = createPersonalRecipesRepository(db, notifier);
    const sessionsRepo = createCookingSessionsRepository(db, notifier);
    const sessionNotesRepo = createSessionNotesRepository(db, notifier);

    const created = await personalRepo.createRecipe({
      name: 'Original Tomato Soup',
      prepTimeMins: 10,
      cookTimeMins: 20,
      servings: 2,
      ingredients: [{ name: 'Tomatoes', quantity: '4 ripe' }],
      steps: [{ text: 'Simmer and blend.' }],
    });

    const snapshot = buildPersonalRecipeSnapshot({ recipe: created, selectedServings: 2 });
    const session = await sessionsRepo.startSession({
      recipeId: created.recipeId,
      servings: 2,
      recipeSnapshot: snapshot,
      taskStates: {
        [snapshot.steps[0]!.stepId]: {
          taskId: snapshot.steps[0]!.stepId,
          status: 'Completed',
          completedAt: '2026-12-19T12:00:00.000Z',
          skippedAt: null,
        },
      },
      currentTaskId: snapshot.steps[0]!.stepId,
    });
    await sessionNotesRepo.createNote({
      sessionId: session.sessionId,
      content: 'Finished with fresh basil',
    });
    await sessionsRepo.completeSession(session.sessionId, session.revision, {
      activeDurationSeconds: 900,
      taskStates: session.taskStates,
      timerStates: {},
      personalRating: 5,
    });

    // Rename twice: Original -> Roasted -> Creamy Roasted (only Roasted should remain in brackets)
    const renamed1 = await personalRepo.updateRecipe(created.recipeId, created.revision, {
      name: 'Roasted Tomato Soup',
    });
    const renamed2 = await personalRepo.updateRecipe(created.recipeId, renamed1.revision, {
      name: 'Creamy Roasted Tomato Soup',
    });

    const { unmount } = renderMyRecipesApp('/cookbook?tab=history');

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Creamy Roasted Tomato Soup' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('history-previous-recipe-name')).toHaveTextContent(
      '(Roasted Tomato Soup)',
    );
    expect(screen.getByText('My Recipe')).toBeInTheDocument();
    expect(screen.queryByText(/Original Tomato Soup/)).not.toBeInTheDocument();

    unmount();

    // Soft-delete personal recipe -> History must preserve last known name + My Recipe (Deleted) non-clickable
    const deleted = await personalRepo.softDeleteRecipe(renamed2.recipeId, renamed2.revision);
    const viewDeleted = renderMyRecipesApp('/cookbook?tab=history');

    await waitFor(() => {
      expect(screen.getByText('My Recipe (Deleted)')).toBeInTheDocument();
    });
    expect(screen.getByText('Creamy Roasted Tomato Soup')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Creamy Roasted Tomato Soup' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Session rating: 5/5 (Private)')).toBeInTheDocument();

    viewDeleted.unmount();

    // Restore -> History reconnects live link and My Recipe badge automatically
    await restoreRecentlyDeletedRecord(db, deleted.deletedRecordId, { notifier });
    renderMyRecipesApp('/cookbook?tab=history');

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Creamy Roasted Tomato Soup' })).toBeInTheDocument();
    });
    expect(screen.getByText('My Recipe')).toBeInTheDocument();
  });

  it('shows free-text quantities and clear MR-D6 no-auto-scale notice in Cooking Studio ingredients panel when servings change', () => {
    const snapshot = buildPersonalRecipeSnapshot({
      recipe: {
        recipeId: 'myrec_scale_test',
        name: 'Quick Upma',
        previousName: null,
        description: null,
        prepTimeMins: 5,
        cookTimeMins: 15,
        servings: 2,
        ingredients: [
          { ingredientRowId: 'mring_1', position: 0, name: 'Rava', quantity: '1 generous cup' },
          { ingredientRowId: 'mring_2', position: 1, name: 'Curry leaves', quantity: null },
        ],
        steps: [{ stepId: 'mrstp_1', order: 1, text: 'Roast rava and cook with hot water.' }],
        createdAt: '2026-12-19T10:00:00.000Z',
        updatedAt: '2026-12-19T10:00:00.000Z',
        deletedAt: null,
        revision: 1,
      },
      selectedServings: 4,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <CookingIngredientsPanel
              isOpen
              onClose={() => {}}
              snapshot={snapshot}
              servings={4}
              isOwner
              measurementSystem="metric"
              activeUserAllergies={[]}
              dislikedIngredients={[]}
              onChangeServings={() => {}}
            />
          ),
        },
      ],
      { initialEntries: ['/'] },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByTestId('personal-recipe-no-scale-notice')).toHaveTextContent(
      /do not scale automatically/i,
    );
    expect(screen.getByTestId('personal-recipe-no-scale-notice')).toHaveTextContent(/2 servings/i);
    expect(screen.getByText('1 generous cup')).toBeInTheDocument();
    expect(screen.getByText('As written')).toBeInTheDocument();
  });
});
