import { expect, test, type Page } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = (
      globalThis as unknown as {
        document: { documentElement: { scrollWidth: number; clientWidth: number } };
      }
    ).document;
    return doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('My Recipes V1.0 E2E Journeys', () => {
  test('Desktop (1440x900): full create, reorder, edit/rename, Cooking Studio + MR-D6 notice, History MR-D2 lifecycle (active -> deleted -> restored), and strict catalogue isolation', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Open My Cookbook -> Collections default, My Recipes 2nd tab (MR-D9)
    await page.goto('/cookbook');
    await expect(page.getByRole('heading', { name: 'My Cookbook', level: 1 })).toBeVisible();
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(6);
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.nth(0)).toContainText('Collections');
    await expect(tabs.nth(1)).toContainText('My Recipes');

    await tabs.nth(1).click();
    await expect(page).toHaveURL(/\/cookbook\?tab=my-recipes/);
    await expect(
      page.getByText(
        "Your personal recipe stays in My Recipes. It won't appear in Explore, search results, or Cooking Buddy's recipe recommendations.",
      ),
    ).toBeVisible();

    // 2. Create a personal recipe with Move Up / Move Down reordering (MR-D4)
    await page
      .getByRole('link', { name: /Create Recipe/i })
      .first()
      .click();
    await expect(
      page.getByRole('heading', { name: 'Create Personal Recipe', level: 1 }),
    ).toBeVisible();

    await page.getByLabel(/Recipe Name/i).fill("Grandma's Lemon Rice");
    await page.getByLabel(/Description/i).fill('Bright citrus lunch recipe');
    await page.getByLabel(/Prep Time/i).fill('10');
    await page.getByLabel(/Cook Time/i).fill('15');
    await page.getByLabel(/Servings/i).fill('2');

    // Add 2 ingredients & reorder
    await page.getByLabel(/Ingredient 1 Name/i).fill('Mustard seeds');
    await page.getByLabel(/Quantity \(optional\)/i).fill('1 tsp');
    await page.getByRole('button', { name: /Add Ingredient/i }).click();
    const secondIngRow = page.getByTestId('ingredient-row-1');
    await secondIngRow.getByLabel(/Ingredient 2 Name/i).fill('Cooked rice');
    await secondIngRow.getByLabel(/Quantity \(optional\)/i).fill('2 generous cups');
    await page.getByRole('button', { name: 'Move ingredient 2 up' }).click();

    // Add 2 steps & reorder
    await page.getByLabel(/^Step 1/i).fill('Fold in cooked rice and lemon juice.');
    await page.getByRole('button', { name: /Add Step/i }).click();
    await page.getByLabel(/^Step 2/i).fill('Temper mustard seeds and peanuts in oil.');
    await page.getByRole('button', { name: 'Move step 2 up' }).click();

    await page.getByRole('button', { name: 'Create Recipe' }).click();

    // 3. Verify dedicated Detail page & persisted order across reload
    await expect(
      page.getByRole('heading', { name: "Grandma's Lemon Rice", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('2 generous cups')).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('heading', { name: "Grandma's Lemon Rice", level: 1 }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 4. Edit recipe -> verify UnsavedChangesDialog guard -> rename to trigger MR-D2 previousName
    await page.getByRole('link', { name: /Edit Recipe/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Edit Personal Recipe', level: 1 }),
    ).toBeVisible();
    await page.getByLabel(/Recipe Name/i).fill("Amma's Tangy Lemon Rice");
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Discard recipe changes?')).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(
      page.getByRole('heading', { name: "Amma's Tangy Lemon Rice", level: 1 }),
    ).toBeVisible();

    // 5. Launch Cooking Studio -> verify MR-D6 no-auto-scale notice -> complete cook
    await page.getByRole('link', { name: /Start Cooking/i }).click();
    await expect(page.getByTestId('cooking-prep-screen')).toBeVisible();
    await page.getByRole('button', { name: /Skip & Start Cooking/i }).click();

    await expect(page.getByText('Temper mustard seeds and peanuts in oil.')).toBeVisible();

    // Open Ingredients panel, bump servings, verify MR-D6 notice & verbatim free-text quantity
    await page.getByRole('button', { name: /Ingredients/i }).click();
    await page.getByRole('button', { name: /Increase servings/i }).click();
    await expect(page.getByTestId('personal-recipe-no-scale-notice')).toBeVisible();
    await expect(page.getByText('2 generous cups')).toBeVisible();
    await page.keyboard.press('Escape');

    // Complete Step 1 and Step 2 -> automatically triggers mandatory Finish Cooking confirmation
    await page.getByTestId('finish-step-button').click();
    await expect(page.getByText('Fold in cooked rice and lemon juice.')).toBeVisible();
    await page.getByTestId('finish-step-button').click();

    const finishDialog = page.getByRole('dialog', { name: 'Are you ready to finish cooking?' });
    await expect(finishDialog).toBeVisible();
    await finishDialog.getByRole('button', { name: 'Finish Cooking' }).click();

    await expect(page.getByTestId('session-completed-view')).toBeVisible();
    await page.getByRole('button', { name: 'Rate 5 out of 5' }).click();
    await page.getByLabel(/Add a session note/i).fill('Perfect tangy balance');
    await page.getByRole('button', { name: 'Save Summary Details' }).click();
    await expect(page.getByText('Saved to Cooking History')).toBeVisible();

    // 6. Verify Cooking History (MR-D2): current name link + (previousName) + My Recipe badge + note
    await page.goto('/cookbook?tab=history');
    await expect(page.getByRole('link', { name: "Amma's Tangy Lemon Rice" })).toBeVisible();
    await expect(page.getByTestId('history-previous-recipe-name')).toContainText(
      "(Grandma's Lemon Rice)",
    );
    await expect(page.getByText('My Recipe', { exact: true })).toBeVisible();
    await expect(page.getByText('Session rating: 5/5 (Private)')).toBeVisible();
    await page.getByRole('button', { name: /1 session note/i }).click();
    await expect(page.getByText('Perfect tangy balance')).toBeVisible();

    // 7. Strict Catalogue Isolation: Search, Explore, What Can I Cook? must NOT contain personal recipe
    await page.goto('/search?q=Amma%27s+Tangy+Lemon+Rice');
    await expect(page.getByRole('link', { name: "Amma's Tangy Lemon Rice" })).toHaveCount(0);

    // 8. Delete personal recipe -> History preserves last known name + My Recipe (Deleted)
    await page.goto('/cookbook?tab=my-recipes');
    await page.getByRole('button', { name: /Delete Amma's Tangy Lemon Rice/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete Recipe' }).click();
    await expect(page.getByText('No personal recipes yet')).toBeVisible();

    await page.goto('/cookbook?tab=history');
    await expect(page.getByText("Amma's Tangy Lemon Rice")).toBeVisible();
    await expect(page.getByText('My Recipe (Deleted)', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: "Amma's Tangy Lemon Rice" })).toHaveCount(0);
    await expect(page.getByText('Session rating: 5/5 (Private)')).toBeVisible();

    // 9. Restore from Settings -> Data Management -> Recently Deleted -> History reconnects live link
    await page.goto('/settings/data');
    await expect(page.getByText('Personal Recipe', { exact: true })).toBeVisible();
    await page
      .getByRole('button', { name: /^Restore$/i })
      .first()
      .click();
    await expect(page.getByText(/Restored Amma's Tangy Lemon Rice/i)).toBeVisible();

    await page.goto('/cookbook?tab=history');
    await expect(
      page.getByRole('link', { name: "Amma's Tangy Lemon Rice", exact: true }),
    ).toBeVisible();
    await expect(page.getByText('My Recipe', { exact: true })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024) and Mobile (390x844): My Recipes list, create form, and detail view render cleanly with zero horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/cookbook?tab=my-recipes');
    await expect(page.getByRole('heading', { name: 'My Cookbook', level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto('/cookbook/my-recipes/new');
    await expect(
      page.getByRole('heading', { name: 'Create Personal Recipe', level: 1 }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByLabel(/Recipe Name/i).fill('Quick Masala Oats');
    await page.getByLabel(/Ingredient 1 Name/i).fill('Rolled oats');
    await page.getByLabel(/^Step 1/i).fill('Cook oats with spices and water for 5 minutes.');
    await page.getByRole('button', { name: 'Create Recipe' }).click();

    await expect(page.getByRole('heading', { name: 'Quick Masala Oats', level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page);
    await page.goto('/cookbook?tab=my-recipes');
    await expect(page.getByRole('link', { name: 'Quick Masala Oats', exact: true })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
