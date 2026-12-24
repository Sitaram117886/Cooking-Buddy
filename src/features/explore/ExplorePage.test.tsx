import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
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
  createDatabase,
  createMealPlannerRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
} from '@/database';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { getCurrentLocalWeekday, notifySameTabMealPlannerChange } from '@/services/meal-planner';
import { ExplorePage } from './ExplorePage';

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

describe('ExplorePage (Blueprint §5.1 + Stage 9 S9-UI-2)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetCatalogueLoaderCache();
  });

  it('renders the exact five approved sections in order with Today’s Meal Plan empty state, verified counts, and Quick & Easy switching', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();
    const db = createDatabase(`cb-explore-${Math.random().toString(36).slice(2, 10)}`);
    const notifier = new CrossTabChangeNotifier({
      channelName: `cb-explore-chan-${Math.random().toString(36).slice(2)}`,
    });
    await initializeDatabase(db);

    try {
      const { container } = render(
        <MemoryRouter>
          <DatabaseProvider database={db} notifier={notifier}>
            <ExplorePage />
          </DatabaseProvider>
        </MemoryRouter>,
      );

      // Wait for catalogue data to render
      expect(await screen.findByText('2,017 recipes')).toBeInTheDocument();

      // Verify exact 5-section order (S9-UI-2)
      const headings = Array.from(container.querySelectorAll('h1, h2')).map((h) => h.textContent);
      expect(headings).toEqual([
        'Cooking Buddy',
        "Today's Meal Plan",
        'Browse by Cuisine',
        'Featured Collections',
        'Quick & Easy Recipes',
      ]);

      // Today's Meal Plan empty state and link to Meal Planner
      expect(await screen.findByText('Nothing planned for today yet')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /View full meal plan/i })).toHaveAttribute(
        'href',
        '/meal-planner',
      );

      // Explicitly excluded sections must not appear
      expect(screen.queryByText(/Popular Recipes/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Regional & Seasonal/i)).not.toBeInTheDocument();

      // Verify all 6 approved Featured Collections with exact counts
      const collectionsSection = container.querySelector('#featured-collections')!;
      expect(
        within(collectionsSection as HTMLElement).getByText('North Indian Classics'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('373 recipes'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('South Indian Kitchen'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('706 recipes'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('30-Minute Meals'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('261 recipes'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('Snacks & Appetizers'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('587 recipes'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('Continental Table'),
      ).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('413 recipes'),
      ).toBeInTheDocument();
      expect(within(collectionsSection as HTMLElement).getByText('Desserts')).toBeInTheDocument();
      expect(
        within(collectionsSection as HTMLElement).getByText('257 recipes'),
      ).toBeInTheDocument();

      // Local hand-drawn illustrations and approved local brand logo only — zero external imagery
      const renderedImgs = Array.from(container.querySelectorAll('img'));
      const illustrationImgs = Array.from(
        container.querySelectorAll('img[data-illustration-asset]'),
      );
      expect(illustrationImgs.length).toBeGreaterThan(0);
      for (const img of renderedImgs) {
        const src = img.getAttribute('src') ?? '';
        if (img.hasAttribute('data-brand-logo')) {
          expect(src).toMatch(/^\/assets\/branding\/cooking-buddy-logo-(hero|nav)\.webp$/);
        } else {
          expect(src).toMatch(/^\/assets\/illustrations\/(384|768)\/food-\d{3}\.webp$/);
        }
        expect(src).not.toMatch(/^https?:\/\//i);
      }

      // Quick & Easy tab switching
      const tab30 = screen.getByRole('tab', { name: /15–30 mins/i });
      await user.click(tab30);
      expect(tab30).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('link', { name: /See all 15–30 mins/i })).toHaveAttribute(
        'href',
        '/search?time=15_to_30',
      );
    } finally {
      notifier.close();
      db.close();
      await db.delete();
    }
  });

  it('displays today’s planned recipes and custom meals on Explore and updates live via same-tab sync', async () => {
    mockRealCatalogueFetch();
    const db = createDatabase(`cb-explore-today-${Math.random().toString(36).slice(2, 10)}`);
    const notifier = new CrossTabChangeNotifier({
      channelName: `cb-explore-today-chan-${Math.random().toString(36).slice(2)}`,
    });
    await initializeDatabase(db);

    try {
      const mealRepo = createMealPlannerRepository(db, notifier);
      const today = getCurrentLocalWeekday();
      const firstRecipe = searchIndexData.recipes[0]!;

      await mealRepo.addEntry({
        day: today,
        mealSlot: 'lunch',
        recipeId: firstRecipe.recipeId,
        servings: 3,
      });

      const customMeal = await mealRepo.createCustomMeal({ name: 'Homemade Masala Chai' });
      await mealRepo.addEntry({
        day: today,
        mealSlot: 'evening_snacks',
        customMealId: customMeal.customMealId,
        servings: 2,
      });

      render(
        <MemoryRouter>
          <DatabaseProvider database={db} notifier={notifier}>
            <ExplorePage />
          </DatabaseProvider>
        </MemoryRouter>,
      );

      const grid = await screen.findByTestId('todays-meal-plan-grid');
      const recipeLink = await within(grid).findByRole('link', { name: firstRecipe.name });
      expect(recipeLink).toHaveAttribute('href', `/recipes/${firstRecipe.recipeId}?servings=3`);
      expect(within(grid).getByText('Homemade Masala Chai')).toBeInTheDocument();

      // Add a dinner entry and trigger same-tab sync -> updates live without page reload
      const secondRecipe = searchIndexData.recipes[1]!;
      await mealRepo.addEntry({
        day: today,
        mealSlot: 'dinner',
        recipeId: secondRecipe.recipeId,
        servings: 1,
      });
      await act(async () => {
        notifySameTabMealPlannerChange();
      });

      await waitFor(() => {
        expect(
          within(screen.getByTestId('todays-meal-plan-grid')).getByRole('link', {
            name: secondRecipe.name,
          }),
        ).toHaveAttribute('href', `/recipes/${secondRecipe.recipeId}?servings=1`);
      });
    } finally {
      notifier.close();
      db.close();
      await db.delete();
    }
  });

  it('shows friendly ErrorState with retry when catalogue fetch fails and recovers on retry', async () => {
    let fail = true;
    const map: Record<string, unknown> = {
      '/recipe-data/manifest.json': manifestData,
      '/recipe-data/search-index.json': searchIndexData,
      '/recipe-data/ingredients/dictionary.json': dictionaryData,
      '/recipe-data/ingredients/normalization_mappings.json': normalizationData,
      '/recipe-data/metadata/cuisines.json': cuisinesData,
      '/recipe-data/metadata/courses.json': coursesData,
      '/recipe-data/allergens/allergens.json': allergensData,
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (fail) throw new Error('Network offline');
      const url = String(input);
      return { ok: true, status: 200, json: async () => map[url] } as Response;
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ExplorePage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/Unable to load/i);
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('2,017 recipes')).toBeInTheDocument();
  });

  it('displays official tagline, removes approved explanatory copy, and expands/collapses hero search per UX-D1..UX-D3', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();
    const db = createDatabase(`cb-explore-ux-${Math.random().toString(36).slice(2, 10)}`);
    const notifier = new CrossTabChangeNotifier({
      channelName: `cb-explore-ux-chan-${Math.random().toString(36).slice(2)}`,
    });
    await initializeDatabase(db);

    try {
      render(
        <MemoryRouter>
          <DatabaseProvider database={db} notifier={notifier}>
            <ExplorePage />
          </DatabaseProvider>
        </MemoryRouter>,
      );

      expect(await screen.findByText('2,017 recipes')).toBeInTheDocument();

      // UX-D1: Official tagline displayed; older tagline & eyebrow removed
      expect(screen.getByTestId('explore-hero-tagline')).toHaveTextContent(
        'A Buddy to Help. A Chef to Discover.',
      );
      expect(screen.queryByText(/Your friendly companion in the kitchen/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Indian-first kitchen companion/i)).not.toBeInTheDocument();

      // UX-D3: Approved explanatory strings removed
      expect(
        screen.queryByText(/Read-only snapshot from your weekly Meal Planner/i),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Curated collections built directly from verified catalogue/i),
      ).not.toBeInTheDocument();

      // UX-D2: Expand on focus, stay expanded while text exists after blur, collapse only when empty & unfocused
      const heroContainer = screen.getByTestId('hero-search-container');
      const searchInput = screen.getByRole('combobox', { name: 'Search recipes' });

      expect(heroContainer).toHaveAttribute('data-expanded', 'false');
      await user.click(searchInput);
      expect(heroContainer).toHaveAttribute('data-expanded', 'true');

      // Type text and blur -> stays expanded and preserves entered text
      await user.type(searchInput, 'paneer');
      await user.tab();
      await user.tab();
      expect(searchInput).toHaveValue('paneer');
      expect(heroContainer).toHaveAttribute('data-expanded', 'true');

      // Clear text and blur -> collapses back to compact width
      await user.click(screen.getByRole('button', { name: 'Clear search' }));
      await user.tab();
      expect(searchInput).toHaveValue('');
      expect(heroContainer).toHaveAttribute('data-expanded', 'false');
    } finally {
      notifier.close();
      db.close();
      await db.delete();
    }
  });
});
