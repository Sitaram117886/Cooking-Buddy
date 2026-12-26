import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import allergensData from '../../../recipe-data/allergens/allergens.json';
import dictionaryData from '../../../recipe-data/ingredients/dictionary.json';
import normalizationData from '../../../recipe-data/ingredients/normalization_mappings.json';
import manifestData from '../../../recipe-data/manifest.json';
import coursesData from '../../../recipe-data/metadata/courses.json';
import cuisinesData from '../../../recipe-data/metadata/cuisines.json';
import searchIndexData from '../../../recipe-data/search-index.json';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import {
  CrossTabChangeNotifier,
  createDatabase,
  createSettingsRepository,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { clearRecentSearches, getRecentSearches } from '@/utils/recentSearchesStorage';
import { clearSearchScrollSnapshots } from '@/utils/searchScrollStorage';
import { SearchPage } from './SearchPage';

function mockRealCatalogueFetch() {
  const map: Record<string, unknown> = {
    '/recipe-data/manifest.json': manifestData,
    '/recipe-data/search-index.json': searchIndexData,
    '/recipe-data/ingredients/dictionary.json': dictionaryData,
    '/recipe-data/ingredients/normalization_mappings.json': normalizationData,
    '/recipe-data/metadata/cuisines.json': cuisinesData,
    '/recipe-data/metadata/courses.json': coursesData,
    '/recipe-data/allergens/allergens.json': allergensData,
  };
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    return {
      ok: url in map,
      status: url in map ? 200 : 404,
      json: async () => map[url],
    } as Response;
  });
}

describe('SearchPage (Blueprint §5.2; Decisions D04, D06, D07, S4-D4..S4-D6)', () => {
  const dbs: CookingBuddyDatabase[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    resetCatalogueLoaderCache();
    clearRecentSearches();
    clearSearchScrollSnapshots();
    for (const d of dbs.splice(0)) {
      d.close();
      await d.delete();
    }
  });

  it('paginates results, filters with OR/AND semantics, excludes diet-like courses, and shows no-results recovery', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/search']}>
        <Routes>
          <Route path="/search" element={<SearchPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // Initially shows 24 of 2,594 recipes
    expect(await screen.findByText(/Showing 24 of 2,594 recipes/i)).toBeInTheDocument();

    // Load more loads next batch of 24
    await user.click(screen.getByRole('button', { name: /Load more recipes/i }));
    expect(screen.getByText(/Showing 48 of 2,594 recipes/i)).toBeInTheDocument();

    // Filter by Continental (413) AND Dessert (89)
    const aside = screen.getByRole('complementary', { name: 'Search filters' });
    const cuisineGroupSet = within(aside).getByRole('group', { name: 'Cuisine Group' });
    await user.click(within(cuisineGroupSet).getByRole('checkbox', { name: /Continental/i }));
    expect(screen.getByText(/Showing 24 of 413 recipes/i)).toBeInTheDocument();

    const courseSet = within(aside).getByRole('group', { name: 'Course' });
    expect(
      within(courseSet).queryByRole('checkbox', { name: /Vegetarian/i }),
    ).not.toBeInTheDocument();
    await user.click(within(courseSet).getByRole('checkbox', { name: /Dessert/i }));
    expect(screen.getByText(/Showing 24 of 89 recipes/i)).toBeInTheDocument();

    // Clear All restores all 2,594
    await user.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(screen.getByText(/Showing 24 of 2,594 recipes/i)).toBeInTheDocument();

    // Impossible filter combo triggers real catalogue-backed recovery suggestions
    const searchInput = screen.getByRole('combobox', { name: 'Search recipes' });
    await user.type(searchInput, 'paneer{Enter}');
    await user.click(within(cuisineGroupSet).getByRole('checkbox', { name: /Other/i }));
    await user.click(within(courseSet).getByRole('checkbox', { name: /Dessert/i }));

    expect(await screen.findByText(/No recipes match your current search/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Remove course filter \(\d+\)/i }),
    ).toBeInTheDocument();
  });

  it('never silently filters by stored preferences (S4-D5), applies them explicitly via My preferences, and renders allergy conflict badges', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();
    const testDb = createDatabase(`cb-search-pref-${Date.now()}-${Math.random()}`);
    dbs.push(testDb);
    await initializeDatabase(testDb);

    const notifier = new CrossTabChangeNotifier({ tabId: 'tab-pref' });
    const settingsRepo = createSettingsRepository(testDb, notifier);
    const prefs = await settingsRepo.getPreferences();
    await settingsRepo.updatePreferences(prefs.revision, {
      preferredCuisines: ['Continental'],
      preferredDifficulty: 'Easy',
      spiceLevel: 'spicy',
    });
    await settingsRepo.addAllergy({ allergenId: 'alg-dairy', severity: 'severe' });

    render(
      <DatabaseProvider database={testDb} notifier={notifier}>
        <MemoryRouter initialEntries={['/search']}>
          <Routes>
            <Route path="/search" element={<SearchPage />} />
          </Routes>
        </MemoryRouter>
      </DatabaseProvider>,
    );

    // Stored preferences must NOT silently filter results on initial load
    expect(await screen.findByText(/Showing 24 of 2,594 recipes/i)).toBeInTheDocument();

    // Allergy conflict badges render for dairy-containing recipes when user has dairy allergy
    await waitFor(() => {
      expect(screen.getAllByText(/Contains Milk & Dairy/i).length).toBeGreaterThan(0);
    });

    // Clicking explicit "My preferences" applies visible removable chips for Continental + Easy (never spiceLevel)
    const aside = screen.getByRole('complementary', { name: 'Search filters' });
    await user.click(within(aside).getByRole('button', { name: 'My preferences' }));

    expect(
      await screen.findByRole('button', { name: 'Remove Cuisine group filter Continental' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Difficulty filter Easy' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/spicy/i)).not.toBeInTheDocument();

    notifier.close();
  });

  it('displays single-result searches on /search without auto-opening Recipe Details and keeps filter sidebar independently scrollable', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/search?q=Pain+Viennois']}>
        <Routes>
          <Route path="/search" element={<SearchPage />} />
          <Route path="/recipes/:recipeId" element={<h1>Recipe Details Route</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    // Direct load of a single-result URL stays on /search and renders the card
    expect(await screen.findByText(/Showing 1 of 1 recipe/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Recipe Details Route' })).not.toBeInTheDocument();

    const recipeLink = screen.getByRole('link', { name: 'Pain Viennois | Vienna Bread Recipe' });
    expect(recipeLink).toHaveAttribute('href', '/recipes/cb-in-00087');

    // Desktop sidebar has sticky positioning, viewport-bounded max-height, and independent scroll without nested scroll traps
    const aside = screen.getByRole('complementary', { name: 'Search filters' });
    expect(aside).toHaveClass('lg:sticky', 'lg:top-20');
    expect(aside.querySelectorAll('.overflow-y-auto')).toHaveLength(1);

    // Typing recipe name and selecting live recipe suggestion stays on /search
    const searchInput = screen.getByRole('combobox', { name: 'Search recipes' });
    await user.clear(searchInput);
    await user.type(searchInput, 'Pain Viennois');
    await user.click(
      await screen.findByRole('option', { name: /Pain Viennois \| Vienna Bread Recipe/i }),
    );
    expect(screen.getByText(/Showing 1 of 1 recipe/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Recipe Details Route' })).not.toBeInTheDocument();

    // Only explicit click on the recipe card opens /recipes/:recipeId AND records Recent Search because query is active
    expect(getRecentSearches()).toEqual([]);
    await user.click(screen.getByRole('link', { name: 'Pain Viennois | Vienna Bread Recipe' }));
    expect(
      await screen.findByRole('heading', { name: 'Recipe Details Route' }),
    ).toBeInTheDocument();
    expect(getRecentSearches()).toEqual([
      expect.objectContaining({
        recipeId: 'cb-in-00087',
        name: 'Pain Viennois | Vienna Bread Recipe',
      }),
    ]);
  });

  it('does NOT save a recipe to Recent Searches when browsing /search with an empty query', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/search']}>
        <Routes>
          <Route path="/search" element={<SearchPage />} />
          <Route path="/recipes/:recipeId" element={<h1>Recipe Details Route</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Showing 24 of 2,594 recipes/i)).toBeInTheDocument();
    const firstResultLink = within(screen.getByTestId('search-results-grid')).getAllByRole(
      'link',
    )[0]!;
    await user.click(firstResultLink);

    expect(
      await screen.findByRole('heading', { name: 'Recipe Details Route' }),
    ).toBeInTheDocument();
    expect(getRecentSearches()).toEqual([]);
  });
});
