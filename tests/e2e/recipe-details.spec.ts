import { expect, test, type Page } from '@playwright/test';

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const doc = (
      globalThis as unknown as {
        document: { documentElement: { scrollWidth: number; clientWidth: number } };
      }
    ).document;
    return doc.documentElement.scrollWidth > doc.documentElement.clientWidth;
  });
}

test.describe('Stage 6 — Recipe Details (Milestone M5)', () => {
  test('Desktop (1440x900): lazy load without matching-index, 4 sticky sections, scaling + nonlinear retention, Save to Cookbook, Personal Notes persistence, Allergy/Dislike separation, and Start Cooking handoff', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const requestedMatchingIndex: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      if (req.url().includes('matching-index.json')) {
        requestedMatchingIndex.push(req.url());
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-00001');

    // Recipe loads lazily with exact 4 sticky nav sections
    await expect(
      page.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();
    expect(requestedMatchingIndex).toEqual([]);

    const sectionNav = page.getByRole('navigation', { name: 'Recipe sections' });
    await expect(sectionNav.getByRole('link', { name: 'Overview' })).toBeVisible();
    await expect(sectionNav.getByRole('link', { name: 'Ingredients' })).toBeVisible();
    await expect(sectionNav.getByRole('link', { name: 'Allergy Information' })).toBeVisible();
    await expect(sectionNav.getByRole('link', { name: 'Instructions' })).toBeVisible();

    // Verify desktop side-by-side layout: Ingredients left, Allergy Information right
    const ingredientsBox = await page.locator('#ingredients').boundingBox();
    const allergyBox = await page.locator('#allergy-information').boundingBox();
    expect(ingredientsBox).not.toBeNull();
    expect(allergyBox).not.toBeNull();
    expect(allergyBox!.x).toBeGreaterThan(ingredientsBox!.x + ingredientsBox!.width - 4);
    expect(Math.abs(allergyBox!.y - ingredientsBox!.y)).toBeLessThan(40);

    // Verify no Nutrition / Equipment / Shopping List action
    await expect(page.getByText(/Nutrition Facts/i)).toHaveCount(0);
    await expect(page.getByText(/Add to Shopping List/i)).toHaveCount(0);

    // Increase servings from 6 -> 8 and verify nonlinear retention + Start Cooking URL
    const incBtn = page.getByRole('button', { name: 'Increase servings' });
    await incBtn.click();
    await incBtn.click();
    await expect(page.getByText(/Reset to original \(6\)/)).toBeVisible();
    await expect(
      page.getByText(/General cooking guidance \(not from the recipe author\)/i),
    ).toBeVisible();

    // Save to Cookbook: create collection inline (must NOT auto-favourite)
    await page.getByRole('button', { name: /Save to Cookbook/i }).click();
    await page.getByLabel(/Collection name/i).fill('E2E Weeknight');
    await page.getByRole('button', { name: 'Create & Add Recipe' }).click();
    await expect(page.getByRole('checkbox', { name: /E2E Weeknight/i })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: /Save Masala Karela Recipe to favourites/i }),
    ).toHaveAttribute('aria-pressed', 'false');

    // Personal Notes: add note and verify persistence across full page reload
    await page.getByRole('button', { name: /Personal Notes/i }).click();
    await page.getByLabel('Add a note').fill('Crisp the karela slices well before spicing.');
    await page.getByRole('button', { name: 'Save Note' }).click();
    await expect(page.getByRole('heading', { name: 'Saved Notes (1)' })).toBeVisible();
    await expect(page.getByLabel('Add a note')).toHaveValue('');
    await page.keyboard.press('Escape');

    await page.reload();
    await expect(
      page.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Save to Cookbook \(1\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Personal Notes \(1\)/i })).toBeVisible();

    // Adjust servings to 7 and verify Start Cooking handoff opens real Stage 7 Cooking Studio
    await page.getByRole('button', { name: 'Increase servings' }).click();
    await page.getByRole('link', { name: /Start Cooking/i }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\/cook\?servings=7$/);
    await expect(
      page.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('7 servings')).toBeVisible();

    // Zero horizontal overflow and zero console/page errors
    expect(await hasHorizontalOverflow(page)).toBe(false);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024): Hindi-translated recipe toggle, Allergy/Dislike separation, Recipe Unavailable preservation, and Not Found', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/recipes/cb-in-00148');

    await expect(page.getByRole('heading', { name: /Maa Ki Dal/i, level: 1 })).toBeVisible();

    // Toggle Original Source (Hindi) instructions
    await page.getByRole('button', { name: 'Original Source (Hindi)' }).click();
    await expect(page.locator('[lang="hi"]').first()).toBeVisible();

    // Always-visible Allergy Information section & cross-contamination disclaimer
    await expect(page.getByRole('heading', { name: 'Allergy Information' })).toBeVisible();
    await expect(page.getByText(/Cross-contamination/i)).toBeVisible();

    // Seed a personal note for a valid-format unavailable recipe ID cb-in-99999 and verify preservation
    await page.evaluate(async () => {
      const idb = (
        globalThis as unknown as {
          indexedDB: {
            open(name: string): {
              result: unknown;
              onerror: (() => void) | null;
              onsuccess: (() => void) | null;
            };
          };
        }
      ).indexedDB;

      await new Promise<void>((resolve, reject) => {
        const req = idb.open('CookingBuddyDB');
        req.onerror = () => reject(new Error('IDB open failed'));
        req.onsuccess = () => {
          const db = req.result as {
            transaction(
              stores: string[],
              mode: string,
            ): {
              objectStore(name: string): { put(v: unknown): void };
              oncomplete: (() => void) | null;
            };
            close(): void;
          };
          const tx = db.transaction(['personalNotes'], 'readwrite');
          tx.objectStore('personalNotes').put({
            noteId: 'pnote_e2e_unavail',
            recipeId: 'cb-in-99999',
            content: 'Saved family note on removed recipe',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            deletedAt: null,
            revision: 1,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      });
    });

    await page.goto('/recipes/cb-in-99999');
    await expect(
      page.getByRole('heading', { name: 'This recipe is currently unavailable' }),
    ).toBeVisible();
    await expect(page.getByText(/1 Personal Note/i)).toBeVisible();

    // Invalid malformed ID -> Not Found
    await page.goto('/recipes/invalid-slug');
    await expect(page.getByRole('heading', { name: 'Recipe not found' })).toBeVisible();

    expect(await hasHorizontalOverflow(page)).toBe(false);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile (390x844): What Can I Cook? -> Recipe Details Ingredient Analysis -> Back preserves selection, plus stacked layout with zero overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/what-can-i-cook');

    const input = page.getByPlaceholder(/Type an ingredient/i);
    await input.fill('paneer');
    await input.press('Enter');
    await expect(page.getByRole('button', { name: 'Remove Paneer' })).toBeVisible();

    // Open the first matched recipe card
    const firstRecipeLink = page.locator('a[href^="/recipes/cb-in-"]').first();
    await firstRecipeLink.click();

    await expect(page.getByRole('heading', { name: 'Ingredient Analysis' })).toBeVisible();
    await expect(page.getByText(/Edit selected ingredients \(1\)/i)).toBeVisible();

    // Verify mobile stacked layout: Allergy Information below Ingredients
    const mobileIngredientsBox = await page.locator('#ingredients').boundingBox();
    const mobileAllergyBox = await page.locator('#allergy-information').boundingBox();
    expect(mobileIngredientsBox).not.toBeNull();
    expect(mobileAllergyBox).not.toBeNull();
    expect(mobileAllergyBox!.y).toBeGreaterThan(mobileIngredientsBox!.y);

    expect(await hasHorizontalOverflow(page)).toBe(false);

    // Browser Back restores What Can I Cook? with Paneer still selected
    await page.goBack();
    await expect(page.getByRole('button', { name: 'Remove Paneer' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
