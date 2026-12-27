import { expect, test } from './fixtures/test';

test.describe('Stage 4 — Explore & Search Discovery Journeys', () => {
  test('Desktop (1440x900): Explore 4 sections, Featured Collection, Search alias/filter/sort, Favourite reload persistence, and Recipe Details link', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Explore loads real 2,594-recipe catalogue and shows all 4 sections
    await expect(page.getByText('2,017 recipes')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Browse by Cuisine' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Featured Collections' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Quick & Easy Recipes' })).toBeVisible();
    await expect(page.getByText('706 recipes')).toBeVisible(); // South Indian Kitchen

    // Click Featured Collection -> Search with collection active chip
    await page.getByRole('link', { name: /30-Minute Meals/i }).click();
    await expect(page).toHaveURL(/\/search\?collection=30-minute-meals/);
    await expect(page.getByText(/Showing 24 of 261 recipes/i)).toBeVisible();

    // Favourite first recipe card, verify persistence across full page reload, then remove & Undo
    const firstFavBtn = page.locator('button[aria-pressed]').first();
    await expect(firstFavBtn).toHaveAttribute('aria-pressed', 'false');
    await firstFavBtn.click();
    await expect(firstFavBtn).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.getByText(/Showing 24 of 261 recipes/i)).toBeVisible();
    const reloadedFavBtn = page.locator('button[aria-pressed]').first();
    await expect(reloadedFavBtn).toHaveAttribute('aria-pressed', 'true');

    // Unfavourite -> Undo toast restores it in real browser IndexedDB
    await reloadedFavBtn.click();
    await expect(reloadedFavBtn).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(reloadedFavBtn).toHaveAttribute('aria-pressed', 'true');

    // Clear collection filter and search Hindi alias "aloo" with Quickest sort
    await page.getByRole('button', { name: 'Clear All', exact: true }).click();
    const searchInput = page.getByRole('combobox', { name: 'Search recipes' });
    await searchInput.fill('aloo');
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible();
    await searchInput.press('Escape'); // closes suggestions without clearing
    await expect(searchInput).toHaveValue('aloo');
    await searchInput.press('Enter');

    await expect(page).toHaveURL(/\/search\?q=aloo/);
    await page.getByLabel('Sort by').selectOption('quickest');
    await expect(page).toHaveURL(/sort=quickest/);

    // Browser back/forward preserves URL-synced search state
    await page.goBack();
    await expect(page).toHaveURL(/\/search\?q=aloo$/);
    await page.goForward();
    await expect(page).toHaveURL(/sort=quickest/);

    // Clicking a recipe card navigates to /recipes/:recipeId
    const firstCardLink = page.locator('article h3 a').first();
    await firstCardLink.click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024): Explore and Search filter drawer work with zero horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/search?cuisineGroup=Continental');

    await expect(page.getByText(/Showing 24 of 413 recipes/i)).toBeVisible();

    // Open ResponsivePanel filter drawer on tablet (<lg)
    await page.getByRole('button', { name: /Filters/i }).click();
    const dialog = page.getByRole('dialog', { name: 'Filter Recipes' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('checkbox', { name: /Dessert/i }).click();
    await dialog.getByRole('button', { name: /Show 89 recipes/i }).click();

    await expect(page.getByText(/Showing 24 of 89 recipes/i)).toBeVisible();

    const bodyBox = await page.locator('body').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.width).toBeLessThanOrEqual(768);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile (390x844): Explore sections, Quick & Easy tabs, and Search bottom sheet filter work cleanly', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.getByText('2,017 recipes')).toBeVisible();
    await page.getByRole('tab', { name: /30–45 mins/i }).click();
    await expect(page.getByRole('link', { name: /See all 30–45 mins/i })).toBeVisible();

    await page.getByRole('link', { name: /See all 30–45 mins/i }).click();
    await expect(page).toHaveURL(/\/search\?time=30_to_45/);
    await expect(page.getByText(/Showing 24 of 811 recipes/i)).toBeVisible();

    // Desktop sidebar stays hidden on mobile; ResponsivePanel drawer scrolls to reach lower filter controls
    await expect(page.getByRole('complementary', { name: 'Search filters' })).toBeHidden();
    await page.getByRole('button', { name: /Filters/i }).click();
    const mobileFilterDialog = page.getByRole('dialog', { name: 'Filter Recipes' });
    await expect(mobileFilterDialog).toBeVisible();
    const mobileClearBtn = mobileFilterDialog.getByRole('button', { name: 'Clear All Filters' });
    await mobileClearBtn.scrollIntoViewIfNeeded();
    await expect(mobileClearBtn).toBeVisible();
    await mobileFilterDialog.getByRole('button', { name: 'Close sheet' }).click();

    const bodyBox = await page.locator('body').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.width).toBeLessThanOrEqual(390);

    // Mobile card interaction: Favourite stays isolated; tapping card image area opens recipe
    const mobileCard = page.locator('article').first();
    const mobileFavBtn = mobileCard.locator('button[aria-pressed]');
    await mobileFavBtn.click();
    await expect(mobileFavBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/search\?time=30_to_45/);

    const mobileSvgBox = await mobileCard.locator('svg').first().boundingBox();
    expect(mobileSvgBox).not.toBeNull();
    await page.mouse.click(
      mobileSvgBox!.x + mobileSvgBox!.width / 2,
      mobileSvgBox!.y + mobileSvgBox!.height / 2,
    );
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+$/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Desktop (1440x900): filter sidebar stays sticky and scrolls independently while results scroll', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/search');
    await expect(page.getByText(/Showing 24 of 2,594 recipes/i)).toBeVisible();

    const headerBox = await page.locator('header').first().boundingBox();
    const aside = page.getByRole('complementary', { name: 'Search filters' });
    await expect(aside).toBeVisible();

    const initialAsideBox = await aside.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(initialAsideBox).not.toBeNull();
    expect(initialAsideBox!.height).toBeLessThanOrEqual(900 - headerBox!.height);

    // Scroll main results down significantly; sticky sidebar must remain pinned below header
    await page.mouse.move(900, 450);
    await page.mouse.wheel(0, 1400);
    await page.waitForTimeout(150);

    const scrolledAsideBox = await aside.boundingBox();
    expect(scrolledAsideBox).not.toBeNull();
    expect(scrolledAsideBox!.y).toBeGreaterThanOrEqual(headerBox!.height);
    expect(scrolledAsideBox!.y).toBeLessThanOrEqual(headerBox!.height + 32);

    // Scroll independently inside the sidebar so bottom controls (Clear All Filters) are reachable
    const clearFiltersBtn = aside.getByRole('button', { name: 'Clear All Filters' });
    await clearFiltersBtn.scrollIntoViewIfNeeded();
    await expect(clearFiltersBtn).toBeVisible();
    const clearBtnBox = await clearFiltersBtn.boundingBox();
    expect(clearBtnBox).not.toBeNull();
    expect(clearBtnBox!.y + clearBtnBox!.height).toBeLessThanOrEqual(900);

    // Confirm zero horizontal overflow
    const bodyBox = await page.locator('body').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.width).toBeLessThanOrEqual(1440);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Desktop (1440x900): searching an exact single-result dish displays Search results and only opens recipe on card click', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    // 1. Exact single-result recipe name + Enter navigates to /search (NOT /recipes/:recipeId)
    const exploreSearch = page.getByRole('combobox', { name: 'Search recipes' });
    await exploreSearch.fill('Pain Viennois | Vienna Bread Recipe');
    await exploreSearch.press('Enter');

    await expect(page).toHaveURL(/\/search\?q=Pain\+Viennois/);
    await expect(page.getByText(/Showing 1 of 1 recipe/i)).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Pain Viennois | Vienna Bread Recipe' }),
    ).toBeVisible();

    // 2. Reload single-result URL directly -> remains on /search
    await page.reload();
    await expect(page).toHaveURL(/\/search\?q=Pain\+Viennois/);
    await expect(page.getByText(/Showing 1 of 1 recipe/i)).toBeVisible();

    // 3. Partial recipe name + Enter -> stays on /search
    const searchBox = page.getByRole('combobox', { name: 'Search recipes' });
    await searchBox.fill('Pain Viennois');
    await searchBox.press('Enter');
    await expect(page).toHaveURL(/\/search\?q=Pain\+Viennois$/);
    await expect(page.getByText(/Showing 1 of 1 recipe/i)).toBeVisible();

    // 4. Select live recipe suggestion with keyboard (ArrowDown + Enter) -> stays on /search
    await searchBox.fill('Pain Vien');
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible();
    await searchBox.press('ArrowDown');
    await searchBox.press('Enter');
    await expect(page).toHaveURL(/\/search\?q=Pain\+Viennois.*Vienna\+Bread\+Recipe/);
    await expect(searchBox).toHaveValue('Pain Viennois | Vienna Bread Recipe');
    await expect(page.getByText(/Showing 1 of 1 recipe/i)).toBeVisible();

    // 5. Select live recipe suggestion with mouse click -> stays on /search
    await searchBox.fill('Pain Vien');
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible();
    await page.getByRole('option', { name: /Pain Viennois \| Vienna Bread Recipe/i }).click();
    await expect(page).toHaveURL(/\/search\?q=Pain\+Viennois.*Vienna\+Bread\+Recipe/);
    await expect(page.getByText(/Showing 1 of 1 recipe/i)).toBeVisible();

    // 6. Explicit click on the recipe card opens /recipes/:recipeId
    await page.getByRole('link', { name: 'Pain Viennois | Vienna Bread Recipe' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00087$/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Desktop (1440x900): entire RecipeCard surface opens recipe while Favourite button stays isolated on Explore and Search', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    // On Explore Quick & Easy card: clicking Favourite toggles without navigating away from /
    const firstExploreCard = page.locator('#quick-and-easy article').first();
    const exploreFavBtn = firstExploreCard.locator('button[aria-pressed]');
    await exploreFavBtn.click();
    await expect(exploreFavBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/$/);

    // Clicking the card's WebP illustration image area (not just the title text) navigates to /recipes/:recipeId
    const exploreImgBox = await firstExploreCard
      .locator('img[data-illustration-asset]')
      .first()
      .boundingBox();
    expect(exploreImgBox).not.toBeNull();
    await page.mouse.click(
      exploreImgBox!.x + exploreImgBox!.width / 2,
      exploreImgBox!.y + exploreImgBox!.height / 2,
    );
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+$/);

    // On Search: clicking card body metadata area navigates; keyboard Enter on focused card link navigates
    await page.goto('/search?q=Pain+Viennois');
    await expect(page.getByText(/Showing 1 of 1 recipe/i)).toBeVisible();
    const searchCard = page.locator('article').first();
    const searchFavBtn = searchCard.locator('button[aria-pressed]');
    await searchFavBtn.click();
    await expect(searchFavBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/search\?q=Pain\+Viennois/);

    const cardLink = searchCard.getByRole('link', { name: 'Pain Viennois | Vienna Bread Recipe' });
    await cardLink.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/recipes\/cb-in-00087$/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
