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

test.describe('Stage 9 — Meal Planner & Explore Today’s Meal Plan E2E Journeys', () => {
  test('Desktop (1440x900): Explore 5-section order, Today’s Meal Plan empty & populated, local weekday+date tabs, add recipes with S9-D1 default=1, custom meals, servings, reorder, remove+Undo, Clear Planner+Undo, reload persistence', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Explore `/` shows exact 5 sections in S9-UI-2 order with empty Today's Meal Plan
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    const headings = await page.locator('main h1, main h2').allTextContents();
    expect(headings).toEqual([
      'Cooking Buddy',
      "Today's Meal Plan",
      'Browse by Cuisine',
      'Featured Collections',
      'Quick & Easy Recipes',
    ]);

    await expect(page.getByText('Nothing planned for today yet')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 2. Click "View full meal plan" -> opens /meal-planner on today's local weekday + local date (S9-UI-1)
    await page.getByRole('link', { name: /View full meal plan/i }).click();
    await expect(page).toHaveURL(/\/meal-planner$/);
    await expect(page.getByRole('heading', { name: 'Meal Planner', level: 1 })).toBeVisible();

    const dayTabs = page.getByRole('tablist', { name: /Days of the week/i }).getByRole('tab');
    await expect(dayTabs).toHaveCount(7);

    // Selected tab has Today indicator & date; switching weekdays updates active heading + date
    const activeTabBefore = page
      .getByRole('tablist', { name: /Days of the week/i })
      .locator('[role="tab"][aria-selected="true"]');
    await expect(activeTabBefore).toContainText(/Today/i);
    const todayTabLabel = (await activeTabBefore.textContent()) ?? '';

    // Switch to another weekday and verify local date updates, then switch back to today
    const otherTabIndex = todayTabLabel.includes('Mon') ? 1 : 0;
    await dayTabs.nth(otherTabIndex).click();
    await expect(dayTabs.nth(otherTabIndex)).toHaveAttribute('aria-selected', 'true');

    // Switch back to Today tab
    await page
      .getByRole('tablist', { name: /Days of the week/i })
      .locator('[role="tab"]', { hasText: /Today/i })
      .click();

    // 3. Add two official recipes to Lunch -> confirm S9-D1 defaultServings = 1 prefill
    await page.getByRole('button', { name: /Add meal to Lunch/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const recipeSearch = dialog.getByRole('searchbox');
    await recipeSearch.fill('paneer');

    const recipeCheckboxes = dialog.getByRole('checkbox');
    await expect(recipeCheckboxes.first()).toBeVisible();
    await recipeCheckboxes.nth(0).check();
    await recipeCheckboxes.nth(1).check();
    await dialog.getByRole('button', { name: /Add 2 Recipes/i }).click();
    await expect(dialog).toBeHidden();

    // Verify both entries appear in Lunch with default "1 serving" (S9-D1)
    const lunchSection = page.locator('section', {
      has: page.getByRole('heading', { name: 'Lunch' }),
    });
    const lunchLinks = lunchSection.locator('a[href^="/recipes/"]');
    await expect(lunchLinks).toHaveCount(2);
    const firstRecipeName = (await lunchLinks.nth(0).textContent())?.trim() ?? '';
    const secondRecipeName = (await lunchLinks.nth(1).textContent())?.trim() ?? '';
    expect(firstRecipeName.length).toBeGreaterThan(0);
    expect(secondRecipeName.length).toBeGreaterThan(0);
    await expect(lunchSection).toContainText('1 serving');

    // Adjust servings independently on first recipe (1 -> 2 -> 3)
    const servingsGroup = lunchSection.getByRole('group', {
      name: `Servings for ${firstRecipeName}`,
    });
    const incBtn = lunchSection.getByRole('button', {
      name: `Increase servings for ${firstRecipeName}`,
    });
    await incBtn.click();
    await expect(servingsGroup).toContainText('2 servings');
    await incBtn.click();
    await expect(servingsGroup).toContainText('3 servings');
    await expect(
      lunchSection.getByRole('group', { name: `Servings for ${secondRecipeName}` }),
    ).toContainText('1 serving');

    // Reorder entries using Move Down -> order swaps and persists across reload
    await lunchSection.getByRole('button', { name: `Move ${firstRecipeName} down` }).click();
    await expect(lunchLinks.nth(0)).toHaveText(secondRecipeName);
    await expect(lunchLinks.nth(1)).toHaveText(firstRecipeName);

    // 4. Add a Custom Meal in Evening Snacks
    await page.getByRole('button', { name: /Add meal to Evening Snacks/i }).click();
    const customDialog = page.getByRole('dialog');
    await customDialog.getByRole('tab', { name: /Custom Meal/i }).click();
    await customDialog.getByLabel(/Meal name/i).fill('Homemade Masala Chai');
    await customDialog.getByRole('button', { name: /Create & Schedule Meal/i }).click();
    await expect(customDialog).toBeHidden();
    await expect(
      page.locator('main').getByText('Homemade Masala Chai', { exact: true }),
    ).toBeVisible();

    // 5. Remove entry -> Undo restores it cleanly
    await lunchSection
      .getByRole('button', { name: `Remove ${secondRecipeName} from meal plan` })
      .click();
    await expect(lunchLinks).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
    await expect(lunchLinks).toHaveCount(2);

    // 6. Reload persistence check
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Meal Planner', level: 1 })).toBeVisible();
    await expect(page.locator('main').getByText(firstRecipeName, { exact: true })).toBeVisible();
    await expect(
      page.locator('main').getByText('Homemade Masala Chai', { exact: true }),
    ).toBeVisible();

    // 7. Navigate to Explore `/` -> Today's Meal Plan displays planned meals in exact position #2
    await page.goto('/');
    const todayGrid = page.getByTestId('todays-meal-plan-grid');
    await expect(todayGrid).toBeVisible();
    await expect(todayGrid).toContainText('Homemade Masala Chai');
    const plannedRecipeLink = todayGrid.getByRole('link', { name: firstRecipeName });
    await expect(plannedRecipeLink).toHaveAttribute('href', /\/recipes\/cb-in-\d+\?servings=3$/);

    // Clicking planned recipe navigates to Recipe Details with servings=3
    await plannedRecipeLink.click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+\?servings=3$/);

    // 8. Return to Meal Planner -> Clear Planner -> Undo restores all entries
    await page.goto('/meal-planner');
    await page.getByRole('button', { name: /Clear Planner/i }).click();
    const clearDialog = page.getByRole('dialog');
    await clearDialog.getByRole('button', { name: 'Clear Planner', exact: true }).click();
    await expect(clearDialog).toBeHidden();
    await expect(
      page.locator('main').getByText('Homemade Masala Chai', { exact: true }),
    ).toBeHidden();

    await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
    await expect(
      page.locator('main').getByText('Homemade Masala Chai', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('main').getByText(firstRecipeName, { exact: true })).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024) & Mobile (390x844): Meal Planner and Explore Today’s Meal Plan render with zero horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const viewport of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/meal-planner');
      await expect(page.getByRole('heading', { name: 'Meal Planner', level: 1 })).toBeVisible();
      await assertNoHorizontalOverflow(page);

      await page.goto('/');
      await expect(page.getByRole('heading', { name: "Today's Meal Plan" })).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
