import { expect, test } from '@playwright/test';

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

    const bodyBox = await page.locator('body').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.width).toBeLessThanOrEqual(390);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
