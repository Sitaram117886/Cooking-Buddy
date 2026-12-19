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

test.describe('Stage 8 — My Cookbook E2E Journeys', () => {
  test('Desktop (1440x900): full Favourites, Collections (incl. duplicate name, collage, multi-add, Undo), Notes & Recipe Details sync, Private Ratings sync, History + linked sessionNotes, Unavailable resilience, and independent Shopping List', async ({
    page,
    browserName,
  }) => {
    test.setTimeout(60_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Explore -> Favourite a recipe -> My Cookbook -> Unfavourite -> Undo -> Reload
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();

    const firstFavButton = page.getByRole('button', { name: /Save .+ to favourites/i }).first();
    const favAriaLabel = (await firstFavButton.getAttribute('aria-label')) ?? '';
    const favouritedRecipeName = favAriaLabel
      .replace(/^Save\s+/i, '')
      .replace(/\s+to favourites$/i, '');

    await firstFavButton.click();
    await expect(
      page.getByRole('button', { name: `Remove ${favouritedRecipeName} from favourites` }),
    ).toBeVisible();

    await page.goto('/cookbook?tab=favourites');
    await expect(page.getByRole('heading', { name: 'My Cookbook', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: favouritedRecipeName })).toBeVisible();

    await page
      .getByRole('button', { name: `Remove ${favouritedRecipeName} from favourites` })
      .click();
    await expect(page.getByRole('button', { name: 'Undo' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByRole('link', { name: favouritedRecipeName })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('link', { name: favouritedRecipeName })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 2. Collections: create two collections with duplicate name -> rename -> add multiple recipes -> verify collage & count -> remove + Undo -> delete + Undo -> reload
    await page.getByRole('tab', { name: /Collections/i }).click();
    await expect(page).toHaveURL(/\/cookbook\?tab=collections/);

    await page.getByRole('button', { name: 'Create Collection' }).click();
    await page.getByLabel('Collection name').fill('Weekend Specials');
    await page.getByRole('dialog').getByRole('button', { name: 'Create Collection' }).click();
    await expect(page.getByRole('link', { name: 'Weekend Specials' })).toHaveCount(1);

    // Duplicate collection name allowed
    await page.getByRole('button', { name: 'Create Collection' }).click();
    await page.getByLabel('Collection name').fill('Weekend Specials');
    await page.getByRole('dialog').getByRole('button', { name: 'Create Collection' }).click();
    await expect(page.getByRole('link', { name: 'Weekend Specials' })).toHaveCount(2);

    // Rename the first collection
    await page.getByRole('button', { name: 'Edit collection Weekend Specials' }).first().click();
    await page.getByLabel('Collection name').fill('Sunday Comforts');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByRole('link', { name: 'Sunday Comforts' })).toBeVisible();

    // Open collection detail & add 3 recipes via S8-D4 local search picker
    await page.getByRole('link', { name: 'Sunday Comforts' }).click();
    await expect(page.getByRole('heading', { name: 'Sunday Comforts', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Add Recipes' }).first().click();

    const searchBox = page.getByRole('searchbox', { name: 'Search recipes to add' });
    await searchBox.fill('paneer');
    const pickerList = page.getByRole('list', { name: 'Search results for collection' });
    const checkboxes = pickerList.getByRole('checkbox');
    await expect(checkboxes.first()).toBeVisible();
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();
    await checkboxes.nth(2).check();
    await page.getByRole('button', { name: 'Add 3 Recipes' }).click();

    await expect(page.getByText('Recipes in this Collection (3)')).toBeVisible();
    await expect(page.locator('[data-cover-mode="auto"]')).toHaveAttribute(
      'data-collage-count',
      '3',
    );

    // Remove first recipe & Undo
    await page
      .getByRole('button', { name: /^Remove .+ from Sunday Comforts$/i })
      .first()
      .click();
    await expect(page.getByText('Recipes in this Collection (2)')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByText('Recipes in this Collection (3)')).toBeVisible();

    // S8-D2: Upload a valid 1x1 PNG custom cover Blob -> persists across reload -> Revert to Auto Collage
    // Note: Playwright's default ephemeral WebKit context behaves like Safari Private Browsing
    // (in-memory IDB rejects Blobs). Verify the friendly Private Browsing guidance here, while
    // cross-browser-storage.spec.ts verifies real disk-backed WebKit IndexedDB Blob persistence.
    const tinyPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2c8AAAAASUVORK5CYII=';
    await page.getByRole('button', { name: /Edit & Cover/i }).click();
    await page.getByLabel('Upload custom cover image').setInputFiles({
      name: 'custom-cover.png',
      mimeType: 'image/png',
      buffer: Buffer.from(tinyPngBase64, 'base64'),
    });
    await expect(page.getByRole('button', { name: /Revert to Auto Collage/i })).toBeVisible();
    await page.getByRole('button', { name: 'Save Changes' }).click();

    if (browserName === 'webkit') {
      await expect(
        page.getByRole('alert').filter({ hasText: /Private Browsing mode does not support/i }),
      ).toBeVisible();
      await page.getByRole('button', { name: /Revert to Auto Collage/i }).click();
      await page.getByRole('button', { name: 'Save Changes' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page.locator('[data-cover-mode="auto"]')).toHaveAttribute(
        'data-collage-count',
        '3',
      );
    } else {
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page.locator('[data-cover-mode="custom"]')).toBeVisible();

      await page.reload();
      await expect(page.locator('[data-cover-mode="custom"]')).toBeVisible();

      await page.getByRole('button', { name: /Edit & Cover/i }).click();
      await page.getByRole('button', { name: /Revert to Auto Collage/i }).click();
      await page.getByRole('button', { name: 'Save Changes' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page.locator('[data-cover-mode="auto"]')).toHaveAttribute(
        'data-collage-count',
        '3',
      );
    }

    // Delete collection & Undo -> verify restoration & persistence across reload
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete Collection' }).click();
    await expect(page).toHaveURL(/\/cookbook/);
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByRole('link', { name: 'Sunday Comforts' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('link', { name: 'Sunday Comforts' })).toBeVisible();

    // 3. Personal Notes: add XSS-like plain-text note -> edit -> verify sync on Recipe Details -> delete + Undo
    await page.getByRole('tab', { name: /Notes/i }).click();
    await expect(page).toHaveURL(/\/cookbook\?tab=notes/);
    await page.getByRole('button', { name: 'Add Note' }).click();
    await page.getByRole('searchbox', { name: 'Search recipes' }).fill('dal');
    const firstPickedRecipeBtn = page
      .getByRole('list', { name: 'Choose a recipe' })
      .getByRole('button')
      .first();
    await expect(firstPickedRecipeBtn).toBeVisible();
    await firstPickedRecipeBtn.click();

    const modalNoteInput = page.getByLabel('Personal note');
    await modalNoteInput.fill('<b>Plain text only</b> Add roasted jeera on top');
    await page.getByRole('button', { name: 'Save Note' }).click();
    await expect(page.getByText('<b>Plain text only</b> Add roasted jeera on top')).toBeVisible();

    // Edit note inline
    await page.getByRole('button', { name: 'Edit personal note' }).first().click();
    const editBox = page.getByLabel('Edit personal note');
    await editBox.fill('<b>Plain text only</b> Add roasted jeera and ghee');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('<b>Plain text only</b> Add roasted jeera and ghee')).toBeVisible();

    // Open linked recipe -> verify Personal Notes count synced on Recipe Details
    const firstNoteGroupLink = page.locator('[data-testid^="note-group-"] h3 a').first();
    const noteRecipeHref = (await firstNoteGroupLink.getAttribute('href')) ?? '';
    await firstNoteGroupLink.click();
    await expect(page.getByRole('button', { name: /Personal Notes \(1\)/i })).toBeVisible();

    // 4. Private Personal Rating on Recipe Details -> verify sync in My Cookbook Ratings tab & update -> clear + Undo
    await page.getByRole('button', { name: /Rate .+ 5 out of 5/i }).click();
    await expect(page.getByText('Your rating: 5/5')).toBeVisible();

    await page.goto('/cookbook?tab=ratings');
    await expect(page.getByText('Your rating: 5/5')).toBeVisible();
    await page
      .getByRole('button', { name: /Rate .+ 4 out of 5/i })
      .first()
      .click();
    await expect(page.getByText('Your rating: 4/5')).toBeVisible();

    await page.goto(noteRecipeHref);
    await expect(page.getByText('Your rating: 4/5')).toBeVisible();

    // 5 & 6. Seed completed history + linked session note AND an unavailable recipe ID in IndexedDB
    await page.evaluate(async () => {
      type IdbLike = {
        open(name: string): {
          onerror: (() => void) | null;
          onsuccess: (() => void) | null;
          error: unknown;
          result: {
            transaction(
              stores: string[],
              mode: string,
            ): {
              objectStore(name: string): { put(value: unknown): void };
              oncomplete: (() => void) | null;
              onerror: (() => void) | null;
              error: unknown;
            };
            close(): void;
          };
        };
      };
      const idbFactory = (globalThis as unknown as { indexedDB: IdbLike }).indexedDB;
      const openReq = idbFactory.open('CookingBuddyDB');
      await new Promise<void>((resolve, reject) => {
        openReq.onerror = () => reject(openReq.error);
        openReq.onsuccess = () => {
          const idb = openReq.result;
          const now = '2026-12-11T12:00:00.000Z';
          const tx = idb.transaction(
            ['cookingSessions', 'cookingHistory', 'sessionNotes', 'favourites', 'personalNotes'],
            'readwrite',
          );
          tx.objectStore('cookingSessions').put({
            sessionId: 'sess-e2e-1',
            recipeId: 'cb-in-99999',
            status: 'Completed',
            servings: 3,
            activeDurationSeconds: 1860,
            currentStepIndex: 0,
            currentTaskId: 'task-1',
            startedAt: now,
            lastActiveAt: now,
            completedAt: now,
            abandonedAt: null,
            recipeSnapshot: {
              snapshotVersion: 1,
              catalogueVersion: '1.0.0',
              recipeId: 'cb-in-99999',
              name: 'Unavailable Dish',
              description: null,
              cuisineDisplay: 'Indian',
              courseDisplay: 'Dinner',
              baseServings: 3,
              selectedServings: 3,
              ingredients: [],
              allergenInfo: {
                verifiedAllergenIds: [],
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
            },
            taskStates: [],
            timers: [],
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            revision: 1,
          });
          tx.objectStore('cookingHistory').put({
            historyId: 'hist-e2e-1',
            sessionId: 'sess-e2e-1',
            recipeId: 'cb-in-99999',
            completedAt: now,
            servings: 3,
            activeDurationSeconds: 1860,
            personalRating: 5,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            revision: 1,
          });
          tx.objectStore('sessionNotes').put({
            noteId: 'snote-e2e-1',
            sessionId: 'sess-e2e-1',
            historyId: 'hist-e2e-1',
            stepIndex: 0,
            content: 'Session note linked to unavailable recipe cook',
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            revision: 1,
          });
          tx.objectStore('favourites').put({
            recipeId: 'cb-in-99999',
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            revision: 1,
          });
          tx.objectStore('personalNotes').put({
            noteId: 'pnote-e2e-unavail',
            recipeId: 'cb-in-99999',
            content: 'Preserved note for unavailable recipe',
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            revision: 1,
          });
          tx.oncomplete = () => {
            idb.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    });

    await page.goto('/cookbook?tab=history');
    await expect(page.getByText('Recipe Unavailable')).toBeVisible();
    await expect(page.getByText('31 min')).toBeVisible();
    await expect(page.getByText('Session rating: 5/5 (Private)')).toBeVisible();

    await page.getByRole('button', { name: /1 session note/i }).click();
    await expect(page.getByText('Session note linked to unavailable recipe cook')).toBeVisible();

    // Delete history entry -> Undo -> verify history + linked session note restored
    await page
      .getByRole('button', { name: /Delete cooking history entry/i })
      .first()
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete Entry' }).click();
    await expect(page.getByText('No completed cooking sessions yet')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(page.getByText('Session rating: 5/5 (Private)')).toBeVisible();
    await page.getByRole('button', { name: /1 session note/i }).click();
    await expect(page.getByText('Session note linked to unavailable recipe cook')).toBeVisible();

    // Verify unavailable recipe preserved in Favourites too
    await page.getByRole('tab', { name: /Favourites/i }).click();
    await expect(page.getByText('Recipe Unavailable')).toBeVisible();

    // 7. Shopping List loads cleanly as an independent local-first feature
    await page.goto('/shopping-list');
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create List/i }).first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024) and Mobile (390x844): all 6 My Cookbook tabs render cleanly without horizontal overflow or console errors', async ({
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
      for (const tab of [
        'collections',
        'my-recipes',
        'favourites',
        'notes',
        'ratings',
        'history',
      ]) {
        await page.goto(`/cookbook?tab=${tab}`);
        await expect(page.getByRole('heading', { name: 'My Cookbook', level: 1 })).toBeVisible();
        await assertNoHorizontalOverflow(page);
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
