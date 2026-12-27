import 'fake-indexeddb/auto';
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import { AppToaster } from '@/components/common';
import {
  createCollectionsRepository,
  createCookingSessionsRepository,
  createDatabase,
  createFavouritesRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  createSessionNotesRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  type CookingBuddyDatabase,
  type CookingSessionRecipeSnapshot,
} from '@/database';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { CollectionDetailPage } from './CollectionDetailPage';
import { CollectionCover } from './components';
import { CookbookPage } from './CookbookPage';

function makeCataloguePayloads() {
  const manifest = {
    schemaVersion: '1.0.0',
    catalogueVersion: '1.0.0',
    catalogueContentSha256: 'abc',
    counts: {
      sourceTotal: 6871,
      approvedPoolTotal: 5705,
      selectedCatalogueTotal: 5,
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
    searchIndex: { path: 'search-index.json', recipeCount: 5, sha256: 's', byteSize: 10 },
    matchingIndex: {
      path: 'matching-index.json',
      recipeCount: 5,
      ingredientRowCount: 5,
      sha256: 'm',
      byteSize: 10,
    },
    chunks: [
      {
        chunkId: 'recipes-001',
        path: 'recipes/recipes-001.json',
        recipeCount: 5,
        firstRecipeId: 'cb-in-00001',
        lastRecipeId: 'cb-in-00005',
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

  const recipes = [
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
    {
      recipeId: 'cb-in-00002',
      chunkId: 'recipes-001',
      name: 'Masala Dosa',
      cuisineGroup: 'Indian',
      cuisineDisplay: 'South Indian Recipes',
      courseDisplay: 'Breakfast',
      isDietLikeCourse: false,
      totalTimeMins: 30,
      difficulty: 'Medium',
      quickEasyBucket: '15_to_30',
      placeholderKey: 'placeholder-indian',
      ingredientIds: ['ing-rice'],
      verifiedAllergenIds: [],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
    },
    {
      recipeId: 'cb-in-00003',
      chunkId: 'recipes-001',
      name: 'Herb Roasted Pasta',
      cuisineGroup: 'Continental',
      cuisineDisplay: 'Continental',
      courseDisplay: 'Lunch',
      isDietLikeCourse: false,
      totalTimeMins: 25,
      difficulty: 'Easy',
      quickEasyBucket: '15_to_30',
      placeholderKey: 'placeholder-continental',
      ingredientIds: ['ing-pasta'],
      verifiedAllergenIds: ['alg-gluten'],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
    },
    {
      recipeId: 'cb-in-00004',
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
    {
      recipeId: 'cb-in-00005',
      chunkId: 'recipes-001',
      name: 'Lemon Rice',
      cuisineGroup: 'Indian',
      cuisineDisplay: 'South Indian Recipes',
      courseDisplay: 'Lunch',
      isDietLikeCourse: false,
      totalTimeMins: 20,
      difficulty: 'Easy',
      quickEasyBucket: '15_to_30',
      placeholderKey: 'placeholder-indian',
      ingredientIds: ['ing-rice'],
      verifiedAllergenIds: [],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
    },
  ];

  const payloads: Record<string, unknown> = {
    '/recipe-data/manifest.json': manifest,
    '/recipe-data/search-index.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: recipes.length,
      recipes,
    },
    '/recipe-data/ingredients/dictionary.json': {
      schemaVersion: '1.0.0',
      assumesStaplesAvailable: false,
      categories: [
        { categoryId: 'cat-dairy', displayName: 'Dairy' },
        { categoryId: 'cat-grains', displayName: 'Grains & Pulses' },
      ],
      ingredients: [
        {
          ingredientId: 'ing-paneer',
          canonicalName: 'Paneer',
          normalizedName: 'paneer',
          categoryId: 'cat-dairy',
          primaryLanguage: 'en',
          aliases: [{ alias: 'cottage cheese', normalized: 'cottage cheese', language: 'en' }],
          distinctFrom: [],
        },
        {
          ingredientId: 'ing-rice',
          canonicalName: 'Rice',
          normalizedName: 'rice',
          categoryId: 'cat-grains',
          primaryLanguage: 'en',
          aliases: [{ alias: 'chawal', normalized: 'chawal', language: 'hi' }],
          distinctFrom: [],
        },
      ],
    },
    '/recipe-data/ingredients/normalization_mappings.json': {
      schemaVersion: '1.0.0',
      aliasToIngredient: [
        {
          normalizedAlias: 'paneer',
          displayAlias: 'Paneer',
          ingredientId: 'ing-paneer',
          canonicalName: 'Paneer',
          language: 'en',
          isCanonical: true,
        },
      ],
      ambiguousOrCompoundTerms: [],
    },
    '/recipe-data/metadata/cuisines.json': {
      schemaVersion: '1.0.0',
      topLevelGroups: [
        { groupId: 'g1', name: 'Indian', sourceRowCount: 4, approvedPoolRowCount: 4 },
        { groupId: 'g2', name: 'Continental', sourceRowCount: 1, approvedPoolRowCount: 1 },
      ],
      rawCuisineMappings: [
        {
          rawLabel: 'North Indian Recipes',
          normalizedDisplay: 'North Indian Recipes',
          topLevelGroup: 'Indian',
          reviewFlag: 'standard',
        },
        {
          rawLabel: 'South Indian Recipes',
          normalizedDisplay: 'South Indian Recipes',
          topLevelGroup: 'Indian',
          reviewFlag: 'standard',
        },
        {
          rawLabel: 'Continental',
          normalizedDisplay: 'Continental',
          topLevelGroup: 'Continental',
          reviewFlag: 'standard',
        },
      ],
    },
    '/recipe-data/metadata/courses.json': {
      schemaVersion: '1.0.0',
      courses: [
        { rawLabel: 'Lunch', courseId: 'course-lunch', isDietLikeSourceLabel: false },
        { rawLabel: 'Dinner', courseId: 'course-dinner', isDietLikeSourceLabel: false },
        { rawLabel: 'Breakfast', courseId: 'course-breakfast', isDietLikeSourceLabel: false },
      ],
    },
    '/recipe-data/allergens/allergens.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer: 'Allergy information is based on listed ingredients only.',
      allergens: [
        { allergenId: 'alg-dairy', displayName: 'Milk & Dairy', description: 'Milk products' },
        { allergenId: 'alg-gluten', displayName: 'Wheat & Gluten', description: 'Wheat products' },
      ],
    },
  };

  return payloads;
}

function sampleSnapshot(recipeId: string): CookingSessionRecipeSnapshot {
  return {
    snapshotVersion: 1,
    catalogueVersion: '1.0.0',
    recipeId,
    name: 'Paneer Tikka Masala',
    description: null,
    cuisineDisplay: 'North Indian Recipes',
    courseDisplay: 'Dinner',
    baseServings: 4,
    selectedServings: 4,
    ingredients: [
      {
        position: 1,
        ingredientId: 'ing-paneer',
        displayName: 'Paneer',
        originalText: '200 g Paneer',
        quantity: 200,
        quantityMax: null,
        unit: 'g',
        unitNormalized: 'g',
        quantityType: 'exact',
        prepNote: null,
        role: 'essential',
      },
    ],
    allergenInfo: {
      verifiedAllergenIds: ['alg-dairy'],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
      canGuaranteeAllergySafety: false,
    },
    sourceInstructions: { rawOriginal: 'Cook.', rawTranslated: 'Cook.' },
    steps: [
      {
        stepId: 'step-1',
        order: 1,
        text: 'Cook.',
        durationSeconds: null,
        durationSource: 'unspecified',
      },
    ],
    tasks: [
      {
        taskId: 'task-1',
        stepId: 'step-1',
        order: 1,
        dependsOn: [],
        durationSeconds: null,
        durationSource: 'unspecified',
      },
    ],
    warnings: [],
    tips: [],
  };
}

describe('Stage 8 — My Cookbook UI (CookbookPage & CollectionDetailPage)', () => {
  let database: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;
  const createdUrls: string[] = [];
  const revokedUrls: string[] = [];

  beforeEach(async () => {
    resetCatalogueLoaderCache();
    createdUrls.length = 0;
    revokedUrls.length = 0;

    database = createDatabase(`cb-cookbook-ui-${crypto.randomUUID()}`);
    notifier = new CrossTabChangeNotifier({ channelName: `cb-ui-${crypto.randomUUID()}` });
    await initializeDatabase(database);

    const payloads = makeCataloguePayloads();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        const body = payloads[url];
        if (!body) {
          return new Response('Not Found', { status: 404 });
        }
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    let urlCounter = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      urlCounter += 1;
      const u = `blob:mock-${urlCounter}`;
      createdUrls.push(u);
      return u;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => {
      revokedUrls.push(u);
    });
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    notifier.close();
    database.close();
    await database.delete();
  });

  function renderCookbookAt(initialEntry: string) {
    const router = createMemoryRouter(
      [
        { path: '/cookbook', element: <CookbookPage /> },
        { path: '/cookbook/collections/:collectionId', element: <CollectionDetailPage /> },
        { path: '/recipes/:recipeId', element: <div>Recipe Details Target</div> },
        { path: '/', element: <div>Explore Target</div> },
      ],
      { initialEntries: [initialEntry] },
    );

    return {
      router,
      ...render(
        <DatabaseProvider database={database} notifier={notifier}>
          <AppToaster />
          <RouterProvider router={router} />
        </DatabaseProvider>,
      ),
    };
  }

  it('supports S8-D1 + MR-D9 6 URL-synchronized tabs, invalid tab fallback, and WAI-ARIA keyboard navigation', async () => {
    const user = userEvent.setup();
    const { router } = renderCookbookAt('/cookbook?tab=not-a-valid-tab');

    // Invalid ?tab falls back to Collections
    const collectionsTab = await screen.findByRole('tab', { name: /Collections/i });
    expect(collectionsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: /Personal Collections/i })).toBeInTheDocument();

    // Keyboard ArrowRight moves to My Recipes (2nd tab per MR-D9) and syncs URL
    collectionsTab.focus();
    await user.keyboard('{ArrowRight}');
    const myRecipesTab = screen.getByRole('tab', { name: /My Recipes/i });
    expect(myRecipesTab).toHaveAttribute('aria-selected', 'true');
    expect(router.state.location.search).toBe('?tab=my-recipes');

    // Next ArrowRight moves to Favourites and syncs URL
    await user.keyboard('{ArrowRight}');
    const favTab = screen.getByRole('tab', { name: /Favourites/i });
    expect(favTab).toHaveAttribute('aria-selected', 'true');
    expect(router.state.location.search).toBe('?tab=favourites');

    // Keyboard End jumps to History
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: /History/i })).toHaveAttribute('aria-selected', 'true');
    expect(router.state.location.search).toBe('?tab=history');

    // Keyboard Home jumps back to Collections
    await user.keyboard('{Home}');
    expect(collectionsTab).toHaveAttribute('aria-selected', 'true');
    expect(router.state.location.search).toBe('?tab=collections');
  });

  it('manages collections, 0/1/2/3/4+ dynamic auto-collage, custom Blob cover upload/validation/revokeObjectURL/Revert, and Collection Detail multi-add', async () => {
    const user = userEvent.setup();
    const colRepo = createCollectionsRepository(database, notifier);
    const col = await colRepo.createCollection({ name: 'Weekend Feasts' });
    // Duplicate collection name is explicitly allowed (Blueprint §12.1)
    await colRepo.createCollection({ name: 'Weekend Feasts' });

    const { router, unmount } = renderCookbookAt('/cookbook');
    await expect(screen.findAllByRole('link', { name: 'Weekend Feasts' })).resolves.toHaveLength(2);

    // Open first listed collection detail page and capture its actual collectionId
    await user.click(screen.getAllByRole('link', { name: 'Weekend Feasts' })[0]!);
    await expect(
      screen.findByRole('heading', { name: 'Weekend Feasts', level: 1 }),
    ).resolves.toBeInTheDocument();
    const openedCollectionId = router.state.location.pathname.split('/').pop()!;
    expect(openedCollectionId).toBeTruthy();
    expect(col.collectionId).toBeTruthy();

    // 0 recipes initially -> empty auto cover
    expect(document.querySelector('[data-cover-mode="auto"]')).toHaveAttribute(
      'data-collage-count',
      '0',
    );

    // S8-D4: Add 4 recipes via local search Add Recipes panel
    await user.click(screen.getAllByRole('button', { name: /Add Recipes/i })[0]!);
    await expect(screen.findByText('Paneer Tikka Masala')).resolves.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Paneer Tikka Masala/i));
    await user.click(screen.getByLabelText(/Masala Dosa/i));
    await user.click(screen.getByLabelText(/Herb Roasted Pasta/i));
    await user.click(screen.getByLabelText(/Dal Tadka/i));
    await user.click(screen.getByRole('button', { name: 'Add 4 Recipes' }));

    await waitFor(() =>
      expect(screen.getByText('Recipes in this Collection (4)')).toBeInTheDocument(),
    );
    expect(document.querySelector('[data-cover-mode="auto"]')).toHaveAttribute(
      'data-collage-count',
      '4',
    );
    expect(document.querySelectorAll('[data-collage-slot]')).toHaveLength(4);

    // S8-D2: Custom cover upload validation (reject unsupported MIME, reject > 5MB, accept PNG, test decode fallback + Revert to Auto Collage)
    await user.click(screen.getByRole('button', { name: /Edit & Cover/i }));
    const fileInput = screen.getByLabelText('Upload custom cover image');

    // Invalid MIME type
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    await expect(screen.findByText(/Unsupported image format/i)).resolves.toBeInTheDocument();

    // Oversize > 5 MB
    const bigBlob = new Uint8Array(5 * 1024 * 1024 + 10);
    const bigFile = new File([bigBlob], 'huge.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    await expect(screen.findByText(/Image is too large/i)).resolves.toBeInTheDocument();

    // Valid PNG custom cover Blob -> dialog live preview immediately switches to custom Blob URL
    const validFile = new File([new Uint8Array([137, 80, 78, 71])], 'cover.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    await expect(
      screen.findByRole('button', { name: /Revert to Auto Collage/i }),
    ).resolves.toBeInTheDocument();
    expect(document.querySelector('[data-cover-mode="custom"]')).toBeInTheDocument();
    expect(createdUrls.length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(async () => {
      const persistedCol = await colRepo.getById(openedCollectionId);
      expect(persistedCol?.coverType).toBe('custom');
      expect(persistedCol?.customCover).not.toBeNull();
      expect(typeof persistedCol?.customCover).not.toBe('string');
    });

    // Revert to Auto Collage explicitly
    await user.click(screen.getByRole('button', { name: /Edit & Cover/i }));
    await expect(screen.findByRole('dialog')).resolves.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /Revert to Auto Collage/i }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(async () => {
      const reverted = await colRepo.getById(openedCollectionId);
      expect(reverted?.coverType).toBe('auto');
      expect(reverted?.customCover).toBeNull();
    });

    // Unmount verifies URL.revokeObjectURL cleanup fired
    unmount();
    expect(revokedUrls.length).toBeGreaterThan(0);
  });

  it('CollectionCover creates and revokes Blob object URLs cleanly and falls back to auto-collage on decode error (S8-D2)', () => {
    const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const recipeById = new Map();
    const { unmount } = render(
      <CollectionCover
        collectionName="Custom Cover Test"
        coverType="custom"
        customCover={blob}
        memberships={[]}
        recipeById={recipeById}
        showDecodeFallbackHint
      />,
    );

    const img = screen.getByAltText('Custom Cover Test custom cover');
    expect(img).toHaveAttribute('src', createdUrls[0]);

    // Simulate corrupted/unreadable image decode error -> graceful fallback to auto-collage
    fireEvent.error(img);
    expect(document.querySelector('[data-cover-mode="auto"]')).toBeInTheDocument();
    expect(screen.getByText('Showing auto cover')).toBeInTheDocument();
    expect(revokedUrls).toContain(createdUrls[0]);

    unmount();
  });

  it('CollectionCover keeps a fresh non-revoked Blob object URL under React StrictMode and revokes it on real unmount', () => {
    const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const recipeById = new Map();
    const { unmount } = render(
      <StrictMode>
        <CollectionCover
          collectionName="StrictMode Cover"
          coverType="custom"
          customCover={blob}
          memberships={[]}
          recipeById={recipeById}
        />
      </StrictMode>,
    );

    const img = screen.getByAltText('StrictMode Cover custom cover');
    const activeSrc = img.getAttribute('src');
    expect(activeSrc).toBeTruthy();
    // Active src MUST NOT already be in revokedUrls after StrictMode's simulated unmount/remount
    expect(revokedUrls).not.toContain(activeSrc);

    unmount();
    expect(revokedUrls).toContain(activeSrc);
  });

  it('supports S8-D5 XSS-safe grouped notes, S8-D3 private ratings, History with expandable sessionNotes, and unavailable-recipe resilience', async () => {
    const user = userEvent.setup();
    const favRepo = createFavouritesRepository(database, notifier);
    const notesRepo = createPersonalNotesRepository(database, notifier);
    const ratingsRepo = createPersonalRatingsRepository(database, notifier);
    const sessionsRepo = createCookingSessionsRepository(database, notifier);
    const sNotesRepo = createSessionNotesRepository(database, notifier);

    // Seed an unavailable recipe ID across favourites, notes, ratings, and history
    await favRepo.addFavourite('cb-in-99999', { now: '2026-12-11T09:00:00.000Z' });
    await favRepo.addFavourite('cb-in-00001', { now: '2026-12-11T10:00:00.000Z' });

    await notesRepo.createNote(
      'cb-in-00001',
      '<script>alert("xss")</script> Use fresh homemade paneer',
      { now: '2026-12-11T10:00:00.000Z' },
    );
    await notesRepo.createNote('cb-in-99999', 'Note on unavailable recipe', {
      now: '2026-12-11T09:00:00.000Z',
    });

    await ratingsRepo.setRating('cb-in-00001', 4, { now: '2026-12-11T10:00:00.000Z' });

    // Seed completed session with linked sessionNote & session rating 5 (distinct from overall rating 4)
    const doneSess = await sessionsRepo.startSession(
      { recipeId: 'cb-in-00001', servings: 4, recipeSnapshot: sampleSnapshot('cb-in-00001') },
      { now: '2026-12-11T08:00:00.000Z' },
    );
    await sNotesRepo.createNote(
      { sessionId: doneSess.sessionId, content: 'Session-only note: added extra kasuri methi' },
      { now: '2026-12-11T08:15:00.000Z' },
    );
    await sessionsRepo.completeSession(
      doneSess.sessionId,
      doneSess.revision,
      { activeDurationSeconds: 1500, personalRating: 5 },
      { now: '2026-12-11T08:25:00.000Z' },
    );

    renderCookbookAt('/cookbook?tab=favourites');

    // Favourites tab shows Paneer Tikka Masala first (S8-D7) and preserves unavailable recipe
    await expect(screen.findByText('Paneer Tikka Masala')).resolves.toBeInTheDocument();
    expect(screen.getByText('Recipe Unavailable')).toBeInTheDocument();
    expect(screen.getByText('cb-in-99999')).toBeInTheDocument();

    // Notes tab: plain-text XSS rendering + zero sessionNotes leaked into Personal Notes
    await user.click(screen.getByRole('tab', { name: /Notes/i }));
    await expect(
      screen.findByText('<script>alert("xss")</script> Use fresh homemade paneer'),
    ).resolves.toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
    expect(
      screen.queryByText('Session-only note: added extra kasuri methi'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Note on unavailable recipe')).toBeInTheDocument();

    // Ratings tab: shows private 4/5 overall rating, update to 3/5
    await user.click(screen.getByRole('tab', { name: /Ratings/i }));
    await expect(screen.findByText('Your rating: 4/5')).resolves.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rate Paneer Tikka Masala 3 out of 5' }));
    await expect(screen.findByText('Your rating: 3/5')).resolves.toBeInTheDocument();

    // History tab: shows session rating 5/5 (unchanged by overall rating update!) + expandable linked session note
    await user.click(screen.getByRole('tab', { name: /History/i }));
    await expect(screen.findByText('Session rating: 5/5 (Private)')).resolves.toBeInTheDocument();
    expect(screen.getByText('25 min')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /1 session note/i }));
    await expect(
      screen.findByText('Session-only note: added extra kasuri methi'),
    ).resolves.toBeInTheDocument();

    // Delete history entry via ConfirmDialog -> personalNotes and personalRatings stay intact!
    await user.click(
      screen.getByRole('button', { name: /Delete cooking history entry for Paneer Tikka Masala/i }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete Entry' }));
    await expect(
      screen.findByText('No completed cooking sessions yet'),
    ).resolves.toBeInTheDocument();

    expect(await notesRepo.listByRecipeId('cb-in-00001')).toHaveLength(1);
    expect((await ratingsRepo.getActiveByRecipeId('cb-in-00001'))?.rating).toBe(3);
  });
});
