import 'fake-indexeddb/auto';
import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import allergensData from '../../../recipe-data/allergens/allergens.json';
import dictionaryData from '../../../recipe-data/ingredients/dictionary.json';
import normalizationData from '../../../recipe-data/ingredients/normalization_mappings.json';
import substitutionsData from '../../../recipe-data/ingredients/substitutions.json';
import manifestData from '../../../recipe-data/manifest.json';
import matchingIndexData from '../../../recipe-data/matching-index.json';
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
import { resetWhatCanICookSessionState } from '@/hooks/useWhatCanICook';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { WhatCanICookPage } from './WhatCanICookPage';

function mockRealCatalogueFetch() {
  const map: Record<string, unknown> = {
    '/recipe-data/manifest.json': manifestData,
    '/recipe-data/search-index.json': searchIndexData,
    '/recipe-data/matching-index.json': matchingIndexData,
    '/recipe-data/ingredients/dictionary.json': dictionaryData,
    '/recipe-data/ingredients/normalization_mappings.json': normalizationData,
    '/recipe-data/ingredients/substitutions.json': substitutionsData,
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

describe('WhatCanICookPage (Blueprint §5.3, §7.1–§7.3; S5-D1..S5-D6)', () => {
  const dbs: CookingBuddyDatabase[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    resetCatalogueLoaderCache();
    resetWhatCanICookSessionState();
    for (const d of dbs.splice(0)) {
      d.close();
      await d.delete();
    }
  });

  it('defaults to Quick Mode, supports alias/category/ambiguous/manual selection, preserves quantities across mode switches, and never fetches recipe chunks', async () => {
    const fetchSpy = mockRealCatalogueFetch();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/what-can-i-cook']}>
        <Routes>
          <Route path="/what-can-i-cook" element={<WhatCanICookPage />} />
          <Route path="/recipes/:recipeId" element={<h1>Recipe Details</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    // Quick Mode is initial default; empty prompt shown before selection
    const quickBtn = await screen.findByRole('button', { name: /Quick Mode/i });
    const detailedBtn = screen.getByRole('button', { name: /Detailed Mode/i });
    expect(quickBtn).toHaveAttribute('aria-pressed', 'true');
    expect(detailedBtn).toHaveAttribute('aria-pressed', 'false');
    expect(
      await screen.findByText(/Select ingredients to see what you can cook/i),
    ).toBeInTheDocument();

    // Confirm zero recipe chunks were fetched
    const fetchedUrls = fetchSpy.mock.calls.map(([u]) => String(u));
    expect(fetchedUrls.some((u) => u.includes('/recipes/recipes-'))).toBe(false);

    // 1. Ambiguous term "lal mirch" never auto-selects; shows 3 explicit candidates
    const input = screen.getByRole('combobox', { name: 'Add ingredients you have' });
    await user.type(input, 'lal mirch{Enter}');
    const disambig = screen.getByRole('region', { name: 'Resolve ambiguous ingredient' });
    expect(within(disambig).getByRole('button', { name: 'Fresh Red Chilli' })).toBeInTheDocument();
    expect(within(disambig).getByRole('button', { name: 'Dry Red Chilli' })).toBeInTheDocument();
    expect(within(disambig).getByRole('button', { name: 'Red Chilli Powder' })).toBeInTheDocument();
    await user.click(within(disambig).getByRole('button', { name: 'Dismiss' }));

    // 2. Unknown manual ingredient stays selected and produces honest empty-match state
    await user.clear(input);
    await user.type(input, 'Dragon Fruit{Enter}');
    expect(screen.getByText('Dragon Fruit (manual)')).toBeInTheDocument();
    expect(screen.getByText(/No matching recipes yet/i)).toBeInTheDocument();

    // Remove manual ingredient
    await user.click(screen.getByRole('button', { name: 'Remove Dragon Fruit (manual)' }));

    // 3. Select Mango via category browsing (category stays open!) and Water via search
    const fruitsTab = screen.getByRole('tab', { name: /Fruits/i });
    await user.click(fruitsTab);
    const fruitsPanel = screen.getByRole('tabpanel', { name: /Fruits/i });
    await user.click(within(fruitsPanel).getByRole('button', { name: 'Mango' }));
    // Category browser stays open after selection
    expect(screen.getByRole('tabpanel', { name: /Fruits/i })).toBeInTheDocument();

    await user.type(input, 'Water{Enter}');

    // Aamras Recipe (3 cups Mango + 0.25 cup Water) is Ready to Cook in Quick Mode!
    const readySection = screen.getByRole('region', { name: /Ready to Cook/i });
    expect(
      within(readySection).getByRole('link', { name: 'Aamras Recipe - Ripe Mango Ras' }),
    ).toBeInTheDocument();

    // 4. Switch to Detailed Mode: without quantities -> Almost Ready with neutral "Quantity unverified" badge (AUD-03)
    await user.click(detailedBtn);
    expect(detailedBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('region', { name: /Ready to Cook/i })).not.toBeInTheDocument();
    const unverifiedAlmost = screen.getByRole('region', { name: /Almost Ready/i });
    expect(within(unverifiedAlmost).getAllByText('Quantity unverified').length).toBeGreaterThan(0);
    expect(
      within(unverifiedAlmost).getAllByText(/Unable to verify quantity/i).length,
    ).toBeGreaterThan(0);

    // Enter incompatible mass unit (500 g) for Mango -> still Unable to verify quantity (no vol->mass)
    const mangoQty = screen.getByLabelText('Quantity for Mango');
    const mangoUnit = screen.getByLabelText('Unit for Mango');
    const waterQty = screen.getByLabelText('Quantity for Water');
    const waterUnit = screen.getByLabelText('Unit for Water');

    await user.type(mangoQty, '500');
    await user.selectOptions(mangoUnit, 'g');
    await user.type(waterQty, '60');
    await user.selectOptions(waterUnit, 'ml');
    expect(screen.queryByRole('region', { name: /Ready to Cook/i })).not.toBeInTheDocument();

    // Enter 1 cup Mango (< 3 cups) -> confirmed Partial shortage
    await user.clear(mangoQty);
    await user.type(mangoQty, '1');
    await user.selectOptions(mangoUnit, 'cup');
    const almostSection = screen.getByRole('region', { name: /Almost Ready/i });
    expect(within(almostSection).getAllByText(/1 Partial/i).length).toBeGreaterThan(0);

    // Enter 720 ml Mango (= 3 cups) -> Ready to Cook verified!
    await user.clear(mangoQty);
    await user.type(mangoQty, '720');
    await user.selectOptions(mangoUnit, 'ml');
    expect(
      within(screen.getByRole('region', { name: /Ready to Cook/i })).getByRole('link', {
        name: 'Aamras Recipe - Ripe Mango Ras',
      }),
    ).toBeInTheDocument();

    // 5. Switch back to Quick Mode and return to Detailed Mode: entered quantities are preserved!
    await user.click(quickBtn);
    expect(screen.getByText('720 ml')).toBeInTheDocument();
    await user.click(detailedBtn);
    expect(screen.getByLabelText('Quantity for Mango')).toHaveValue('720');
    expect(screen.getByLabelText('Unit for Mango')).toHaveValue('ml');
  });

  it('displays neutral D02 disliked-ingredient indicators separate from medical allergy badges without hiding recipes', async () => {
    mockRealCatalogueFetch();
    const user = userEvent.setup();
    const testDb = createDatabase(`cb-stage5-test-${crypto.randomUUID()}`);
    dbs.push(testDb);
    const notifier = new CrossTabChangeNotifier({
      channelName: `cb-stage5-chan-${crypto.randomUUID()}`,
    });

    await initializeDatabase(testDb);
    const settingsRepo = createSettingsRepository(testDb, notifier);
    const prefs = await settingsRepo.getPreferences();
    await settingsRepo.updatePreferences(prefs.revision, {
      dislikedIngredients: [
        {
          id: 'dislike-1',
          kind: 'canonical',
          ingredientId: 'ing-curd',
          displayName: 'Curd',
          normalizedKey: 'curd',
        },
      ],
    });
    await settingsRepo.addAllergy({ allergenId: 'alg-dairy', severity: 'severe' });

    render(
      <DatabaseProvider database={testDb} notifier={notifier}>
        <MemoryRouter initialEntries={['/what-can-i-cook']}>
          <Routes>
            <Route path="/what-can-i-cook" element={<WhatCanICookPage />} />
          </Routes>
        </MemoryRouter>
      </DatabaseProvider>,
    );

    const input = await screen.findByRole('combobox', { name: 'Add ingredients you have' });
    // Recognize Hindi alias "Dahi" -> Curd, and "Condensed Milk"
    await user.type(input, 'Dahi{Enter}');
    await user.type(input, 'Condensed Milk{Enter}');

    // Instant Palkova Recipe (Condensed Milk + Curd) stays visible in Ready to Cook (never hidden!)
    // and displays BOTH its medical allergy conflict badge AND its separate neutral dislike badge
    const readySection = await screen.findByRole('region', { name: /Ready to Cook/i });
    expect(
      within(readySection).getByRole('link', {
        name: 'Instant Palkova Recipe (Milk Based Sweet Recipe)',
      }),
    ).toBeInTheDocument();
    expect(within(readySection).getByText('Contains Milk & Dairy')).toBeInTheDocument();
    expect(within(readySection).getByText('Contains disliked: Curd')).toBeInTheDocument();

    notifier.close();
  });

  it('shows friendly retryable ErrorState when matching index fails to load', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network offline'));
    render(
      <MemoryRouter initialEntries={['/what-can-i-cook']}>
        <Routes>
          <Route path="/what-can-i-cook" element={<WhatCanICookPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Could not load ingredient matching data')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
  });

  it('supports duplicate notice, ambiguous keep-as-manual, CategoryBrowser ARIA keyboard navigation, MatchRecipeCard breakdown, and true See All / Show fewer under StrictMode (AUD-02, AUD-06, AUD-08, AUD2-01)', async () => {
    mockRealCatalogueFetch();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/what-can-i-cook']}>
          <Routes>
            <Route path="/what-can-i-cook" element={<WhatCanICookPage />} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    );

    const input = await screen.findByRole('combobox', { name: 'Add ingredients you have' });

    // 1. Duplicate ingredient notice in UI (AUD-08 #1)
    await user.type(input, 'Potato{Enter}');
    await user.type(input, 'Aloo{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent(/"Potato" is already selected/i);

    // 2. Ambiguous ingredient — Keep as manual (AUD-08 #2)
    await user.type(input, 'lal mirch{Enter}');
    const disambig = screen.getByRole('region', { name: 'Resolve ambiguous ingredient' });
    await user.click(within(disambig).getByRole('button', { name: /Keep “lal mirch” as manual/i }));
    expect(screen.getByText('lal mirch (manual)')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Resolve ambiguous ingredient' }),
    ).not.toBeInTheDocument();

    // 3. CategoryBrowser ARIA wiring + ArrowRight/ArrowLeft/Home/End keyboard navigation + retention across switch (AUD-06, AUD-08 #6)
    const tablist = screen.getByRole('tablist', { name: 'Ingredient categories' });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs.length).toBe(14);
    const firstTab = tabs[0]!;
    const secondTab = tabs[1]!;
    const lastTab = tabs[tabs.length - 1]!;

    // Verify aria-controls & aria-labelledby linkage and roving tabindex
    const initialPanel = screen.getByRole('tabpanel');
    expect(firstTab).toHaveAttribute('tabindex', '0');
    expect(secondTab).toHaveAttribute('tabindex', '-1');
    expect(firstTab.getAttribute('aria-controls')).toBe(initialPanel.id);
    expect(initialPanel.getAttribute('aria-labelledby')).toBe(firstTab.id);

    firstTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(secondTab).toHaveFocus();
    expect(secondTab).toHaveAttribute('aria-selected', 'true');
    expect(secondTab).toHaveAttribute('tabindex', '0');
    expect(firstTab).toHaveAttribute('tabindex', '-1');

    // Select Mango in Fruits (second tab), navigate to End then Home, confirm Mango stays selected!
    await user.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: 'Mango' }));
    secondTab.focus();
    await user.keyboard('{End}');
    expect(lastTab).toHaveFocus();
    expect(lastTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Home}');
    expect(firstTab).toHaveFocus();
    expect(firstTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowLeft}');
    expect(lastTab).toHaveFocus();

    // Both Potato and Mango remain selected after switching categories
    const chipsRegion = screen.getByLabelText('Selected ingredient chips');
    expect(within(chipsRegion).getByText('Potato')).toBeInTheDocument();
    expect(within(chipsRegion).getByText('Mango')).toBeInTheDocument();

    // 4. MatchRecipeCard breakdown toggle (AUD-08 #7)
    const almostSection = screen.getByRole('region', { name: /Almost Ready/i });
    const viewBtn = within(almostSection).getAllByRole('button', { name: 'View ingredients' })[0]!;
    await user.click(viewBtn);
    expect(
      within(almostSection).getByRole('button', { name: 'Hide ingredients' }),
    ).toBeInTheDocument();
    await user.click(within(almostSection).getByRole('button', { name: 'Hide ingredients' }));
    expect(
      within(almostSection).queryByRole('button', { name: 'Hide ingredients' }),
    ).not.toBeInTheDocument();

    // 5. MatchResultGroup true See All -> Show fewer -> collapse reset -> list-change reset (AUD-02, AUD-08 #8)
    await user.click(screen.getByRole('button', { name: 'Clear All' }));
    await user.type(input, 'Mango{Enter}');
    const mangoAlmost = screen.getByRole('region', { name: /Almost Ready/i });
    expect(within(mangoAlmost).getAllByRole('article')).toHaveLength(6);

    const seeAllBtn = within(mangoAlmost).getByRole('button', { name: /^See All \(\d+\)$/i });
    const totalMatchCount = Number(seeAllBtn.textContent?.match(/\d+/)?.[0] ?? 0);
    expect(totalMatchCount).toBeGreaterThan(6);

    // Clicking See All genuinely reveals ALL matching cards and switches button to Show fewer
    await user.click(seeAllBtn);
    expect(within(mangoAlmost).getAllByRole('article')).toHaveLength(totalMatchCount);
    await user.click(within(mangoAlmost).getByRole('button', { name: 'Show fewer' }));
    expect(within(mangoAlmost).getAllByRole('article')).toHaveLength(6);

    // Re-expand, then collapse & re-expand group -> restores initial 6-card limit
    await user.click(within(mangoAlmost).getByRole('button', { name: /^See All \(\d+\)$/i }));
    expect(within(mangoAlmost).getAllByRole('article')).toHaveLength(totalMatchCount);
    const collapseHeaderBtn = within(mangoAlmost).getByRole('button', { name: /Almost Ready/i });
    await user.click(collapseHeaderBtn);
    expect(collapseHeaderBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(collapseHeaderBtn);
    expect(collapseHeaderBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(mangoAlmost).getAllByRole('article')).toHaveLength(6);

    // Re-expand, then change selection (add Water) -> list change automatically resets expansion to 6
    await user.click(within(mangoAlmost).getByRole('button', { name: /^See All \(\d+\)$/i }));
    await user.type(input, 'Water{Enter}');
    const updatedAlmost = screen.getByRole('region', { name: /Almost Ready/i });
    expect(within(updatedAlmost).getAllByRole('article')).toHaveLength(6);

    // Zero React updater purity warnings or errors under StrictMode (AUD2-01)
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('starts master Browse by Category and all 14 inner categories collapsed on mobile (<640px, U3-Q1 C-1) with independent expand/collapse and zero desktop tabpanel in DOM', async () => {
    mockRealCatalogueFetch();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('max-width: 639px'),
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    const user = userEvent.setup();

    const { unmount } = render(
      <MemoryRouter initialEntries={['/what-can-i-cook']}>
        <WhatCanICookPage />
      </MemoryRouter>,
    );

    const mobileAccordion = await screen.findByTestId('mobile-category-accordion');
    // Desktop tablist/tabpanel must NOT be mounted in DOM on mobile (<640px)
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();

    // Master "Browse by Category" accordion starts collapsed by default
    const masterToggle = within(mobileAccordion).getByTestId('mobile-category-master-toggle');
    expect(masterToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('mobile-category-list')).not.toBeInTheDocument();

    // Opening master reveals all 14 category headers, every one starting individually collapsed
    await user.click(masterToggle);
    expect(masterToggle).toHaveAttribute('aria-expanded', 'true');
    const categoryList = screen.getByTestId('mobile-category-list');
    const toggleButtons = within(categoryList).getAllByRole('button');
    expect(toggleButtons).toHaveLength(14);

    for (const btn of toggleButtons) {
      expect(btn).toHaveAttribute('aria-expanded', 'false');
    }

    // Expanding two categories independently keeps both open simultaneously
    const firstCatBtn = toggleButtons[0]!;
    const secondCatBtn = toggleButtons[1]!;

    await user.click(firstCatBtn);
    expect(firstCatBtn).toHaveAttribute('aria-expanded', 'true');
    expect(secondCatBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(secondCatBtn);
    expect(firstCatBtn).toHaveAttribute('aria-expanded', 'true');
    expect(secondCatBtn).toHaveAttribute('aria-expanded', 'true');

    // Selecting an ingredient chip inside an expanded category keeps it open
    const secondPanelId = secondCatBtn.getAttribute('aria-controls')!;
    const secondPanel = document.getElementById(secondPanelId)!;
    await user.click(within(secondPanel).getByRole('button', { name: 'Mango' }));
    expect(secondCatBtn).toHaveAttribute('aria-expanded', 'true');

    // Collapsing the first leaves the second expanded independently
    await user.click(firstCatBtn);
    expect(firstCatBtn).toHaveAttribute('aria-expanded', 'false');
    expect(secondCatBtn).toHaveAttribute('aria-expanded', 'true');

    // Remounting resets mobile categories to collapsed while preserving selected ingredient
    unmount();
    render(
      <MemoryRouter initialEntries={['/what-can-i-cook']}>
        <WhatCanICookPage />
      </MemoryRouter>,
    );
    const remountMaster = await screen.findByTestId('mobile-category-master-toggle');
    expect(remountMaster).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Mango')).toBeInTheDocument();
  });
});
