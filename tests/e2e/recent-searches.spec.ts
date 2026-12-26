import { expect, test, type Page } from './fixtures/test';

async function getScrollOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = (
      globalThis as unknown as {
        document: { documentElement: { scrollWidth: number; clientWidth: number } };
      }
    ).document;
    return doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
  });
}

test.describe('Cooking Buddy — Native Recent Searches & Autocomplete Suppression', () => {
  test('Desktop: suppresses browser autocomplete, enforces strict qualification, caps at 4 newest-first with dedup, persists across refresh, and clears on Reset All Data', async ({
    page,
  }) => {
    test.setTimeout(45_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 1. Suppress browser autocomplete on Explore search bar
    const exploreForm = page.locator('form[role="search"]').first();
    const exploreInput = page.getByRole('combobox', { name: 'Search recipes' });
    await expect(exploreForm).toHaveAttribute('autocomplete', 'off');
    await expect(exploreInput).toHaveAttribute('autocomplete', 'off');

    // 2. Empty recent-search state: focusing empty input must NOT render an empty dropdown
    await exploreInput.click();
    await expect(page.getByTestId('recent-searches-dropdown')).toHaveCount(0);

    // 3. Partial typing & submitting query without selecting a result saves NOTHING
    await exploreInput.fill('pan');
    await exploreInput.press('Enter');
    await expect(page).toHaveURL(/\/search\?q=pan/);
    await expect(page.getByTestId('search-results-grid')).toBeVisible();

    const searchInput = page.getByRole('combobox', { name: 'Search recipes' });
    await expect(searchInput).toHaveAttribute('autocomplete', 'off');
    await searchInput.fill('');
    await searchInput.click();
    await expect(page.getByTestId('recent-searches-dropdown')).toHaveCount(0);

    // 4. Browsing /search with an EMPTY query and clicking a recipe card must NOT save a Recent Search
    await page.goto('/search');
    const browseFirstLink = page.getByTestId('search-results-grid').getByRole('link').first();
    await expect(browseFirstLink).toBeVisible();
    await browseFirstLink.click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+/);

    await page.goto('/');
    await page.getByRole('combobox', { name: 'Search recipes' }).click();
    await expect(page.getByTestId('recent-searches-dropdown')).toHaveCount(0);

    // 5. Perform active text searches and select 5 distinct recipes -> only latest 4 are kept
    const selected: Array<{ id: string; name: string }> = [];
    const queries = ['paneer', 'dal', 'biryani', 'dosa', 'paratha'];

    for (const q of queries) {
      await page.goto(`/search?q=${q}`);
      const grid = page.getByTestId('search-results-grid');
      await expect(grid).toBeVisible();

      const links = grid.getByRole('link');
      const count = await links.count();
      let chosenIndex = 0;
      for (let i = 0; i < Math.min(count, 8); i += 1) {
        const href = (await links.nth(i).getAttribute('href')) ?? '';
        const id = href.split('/').pop() ?? '';
        if (id && !selected.some((s) => s.id === id)) {
          chosenIndex = i;
          break;
        }
      }

      const targetLink = links.nth(chosenIndex);
      const href = (await targetLink.getAttribute('href')) ?? '';
      const id = href.split('/').pop() ?? '';
      const name = (await targetLink.textContent())?.trim() ?? '';
      selected.push({ id, name });

      await targetLink.click();
      await expect(page).toHaveURL(new RegExp(`/recipes/${id}`));
    }

    // 6. Focus empty search bar on Explore -> shows max 4 newest-first
    await page.goto('/');
    const homeInput = page.getByRole('combobox', { name: 'Search recipes' });
    await homeInput.click();

    const dropdown = page.getByTestId('recent-searches-dropdown');
    await expect(dropdown).toBeVisible();
    const recentOptions = dropdown.getByRole('option');
    await expect(recentOptions).toHaveCount(4);

    const expectedOrder = [selected[4]!.id, selected[3]!.id, selected[2]!.id, selected[1]!.id];
    for (let i = 0; i < 4; i += 1) {
      await expect(recentOptions.nth(i)).toHaveAttribute(
        'data-recent-recipe-id',
        expectedOrder[i]!,
      );
    }

    // 7. Typing immediately hides Recent Searches and displays live Search suggestions
    await homeInput.fill('aloo');
    await expect(page.getByTestId('recent-searches-dropdown')).toHaveCount(0);
    await expect(page.getByTestId('search-suggestions-dropdown')).toBeVisible();

    // 8. Clearing back to empty while focused shows Recent Searches again; selecting 3rd item opens it directly & moves it to top
    await homeInput.fill('');
    await expect(page.getByTestId('recent-searches-dropdown')).toBeVisible();
    const thirdId = expectedOrder[2]!;
    await page
      .getByTestId('recent-searches-dropdown')
      .locator(`[data-recent-recipe-id="${thirdId}"]`)
      .click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${thirdId}`));

    // 9. Persists across page refresh with deduplicated updated order (thirdId now first)
    await page.goto('/search');
    await page.reload();
    const reloadedInput = page.getByRole('combobox', { name: 'Search recipes' });
    await reloadedInput.click();
    const reloadedDropdown = page.getByTestId('recent-searches-dropdown');
    await expect(reloadedDropdown).toBeVisible();
    await expect(reloadedDropdown.getByRole('option')).toHaveCount(4);
    await expect(reloadedDropdown.getByRole('option').first()).toHaveAttribute(
      'data-recent-recipe-id',
      thirdId,
    );

    // 10. Reset All Data clears Recent Searches cleanly
    await page.goto('/settings/data');
    await page.getByRole('button', { name: 'Reset All Personal Data' }).click();
    await page.getByRole('button', { name: 'Continue to Final Confirmation' }).click();
    await page.getByRole('button', { name: 'Yes, Reset All Personal Data' }).click();
    await expect(page.getByText(/reset to factory defaults/i)).toBeVisible({ timeout: 5000 });

    // Re-set welcome flag so modal doesn't intercept homepage check after reset
    await page.evaluate(() => {
      (
        globalThis as unknown as { localStorage: { setItem: (k: string, v: string) => void } }
      ).localStorage.setItem('cb_welcome_info_seen_v1', '1');
    });
    await page.goto('/search');
    await page.getByRole('combobox', { name: 'Search recipes' }).click();
    await expect(page.getByTestId('recent-searches-dropdown')).toHaveCount(0);
  });

  test('Mobile (390x844): responsive Recent Searches dropdown with zero overflow and direct navigation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/search?q=paneer');

    const grid = page.getByTestId('search-results-grid');
    await expect(grid).toBeVisible();
    const firstLink = grid.getByRole('link').first();
    const href = (await firstLink.getAttribute('href')) ?? '';
    const recipeId = href.split('/').pop() ?? '';
    await firstLink.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipeId}`));

    await page.goto('/');
    const input = page.getByRole('combobox', { name: 'Search recipes' });
    await input.click();

    const dropdown = page.getByTestId('recent-searches-dropdown');
    await expect(dropdown).toBeVisible();
    await expect(dropdown.getByRole('option')).toHaveCount(1);
    expect(await getScrollOverflow(page)).toBeLessThanOrEqual(1);

    await dropdown.getByRole('option').first().click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipeId}`));
  });
});
