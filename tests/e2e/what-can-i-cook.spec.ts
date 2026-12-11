import { expect, test } from '@playwright/test';

test.describe('Stage 5 — What Can I Cook? (Ingredient Intelligence)', () => {
  test('Desktop (1440x900): full ingredient intelligence workflow (search, category, ambiguous, manual, Quick/Detailed modes, shortage & uncertainty, dislike/allergy, favourites, zero chunk fetches)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const requestedChunkUrls: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/recipe-data/recipes/recipes-')) {
        requestedChunkUrls.push(url);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    // Pre-seed one D02 disliked ingredient (Curd) and one allergy (alg-dairy) in IndexedDB so we can
    // verify real browser dislike + allergy rendering cleanly without building Stage 9 Settings UI
    await page.evaluate(async () => {
      interface SimpleIdbRequest {
        result: unknown;
        error: unknown;
        onerror: (() => void) | null;
        onsuccess: (() => void) | null;
      }
      interface SimpleObjectStore {
        get(key: string): SimpleIdbRequest;
        put(value: unknown): SimpleIdbRequest;
      }
      interface SimpleTransaction {
        objectStore(name: string): SimpleObjectStore;
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
        error: unknown;
      }
      interface SimpleDb {
        transaction(stores: string[], mode: string): SimpleTransaction;
        close(): void;
      }
      const idb = (globalThis as unknown as { indexedDB: { open(name: string): SimpleIdbRequest } })
        .indexedDB;

      await new Promise<void>((resolve, reject) => {
        const req = idb.open('CookingBuddyDB');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result as SimpleDb;
          const tx = db.transaction(['preferences', 'allergyPreferences'], 'readwrite');
          const prefStore = tx.objectStore('preferences');
          const getReq = prefStore.get('global_preferences');
          getReq.onsuccess = () => {
            const existing = getReq.result as Record<string, unknown> | undefined;
            if (existing) {
              prefStore.put({
                ...existing,
                dislikedIngredients: [
                  {
                    id: 'dislike-e2e-curd',
                    kind: 'canonical',
                    ingredientId: 'ing-curd',
                    displayName: 'Curd',
                    normalizedKey: 'curd',
                  },
                ],
                revision: Number(existing.revision ?? 1) + 1,
                updatedAt: new Date().toISOString(),
              });
            }
          };
          const algStore = tx.objectStore('allergyPreferences');
          algStore.put({
            allergyId: 'algpref-e2e-dairy',
            allergenId: 'alg-dairy',
            severity: 'severe',
            notes: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            deletedAt: null,
            revision: 1,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    });

    // Reload so DatabaseProvider picks up seeded preferences & allergies, then navigate to What Can I Cook?
    await page.reload();
    await page.getByRole('link', { name: 'What Can I Cook?' }).first().click();
    await expect(page).toHaveURL(/\/what-can-i-cook$/);
    await expect(page.getByRole('heading', { name: 'What Can I Cook?' })).toBeVisible();

    // Quick Mode is initial default
    const quickBtn = page.getByRole('button', { name: 'Quick Mode' });
    const detailedBtn = page.getByRole('button', { name: 'Detailed Mode' });
    await expect(quickBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(detailedBtn).toHaveAttribute('aria-pressed', 'false');

    const input = page.getByRole('combobox', { name: 'Add ingredients you have' });

    // 1. Resolve ambiguous term "dhaniya" explicitly (never auto-selected)
    await input.fill('dhaniya');
    await input.press('Enter');
    const disambig = page.getByRole('region', { name: 'Resolve ambiguous ingredient' });
    await expect(disambig).toBeVisible();
    await expect(disambig.getByRole('button', { name: 'Coriander Leaves' })).toBeVisible();
    await expect(disambig.getByRole('button', { name: 'Coriander Seeds' })).toBeVisible();
    await expect(disambig.getByRole('button', { name: 'Coriander Powder' })).toBeVisible();
    await disambig.getByRole('button', { name: 'Coriander Leaves' }).click();
    await expect(disambig).toBeHidden();

    // Remove Coriander Leaves cleanly
    await page.getByRole('button', { name: 'Remove Coriander Leaves' }).click();

    // 2. Add unknown manual ingredient and verify it stays selected without fabricating matches
    await input.fill('Dragon Fruit');
    await input.press('Enter');
    await expect(page.getByText('Dragon Fruit (manual)')).toBeVisible();
    await expect(page.getByText(/No matching recipes yet/i)).toBeVisible();
    await page.getByRole('button', { name: 'Remove Dragon Fruit (manual)' }).click();

    // 3. Add ingredient via Category Browser (category stays open!) and via Search (Hindi alias)
    await page.getByRole('tab', { name: /Fruits/i }).click();
    const fruitsPanel = page.getByRole('tabpanel', { name: /Fruits/i });
    await fruitsPanel.getByRole('button', { name: 'Mango', exact: true }).click();
    await expect(fruitsPanel).toBeVisible();

    await input.fill('Water');
    await input.press('Enter');

    // Verify classification: Aamras Recipe is in Ready to Cook
    const readySection = page.getByRole('region', { name: /Ready to Cook/i });
    await expect(readySection).toBeVisible();
    await expect(
      readySection.getByRole('link', { name: 'Aamras Recipe - Ripe Mango Ras' }),
    ).toBeVisible();

    // 4. Switch to Detailed Mode: missing quantities -> Almost Ready with neutral "Quantity unverified" badge (AUD-03)
    await detailedBtn.click();
    await expect(detailedBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('region', { name: /Ready to Cook/i })).toBeHidden();
    await expect(page.getByText('Quantity unverified').first()).toBeVisible();
    await expect(page.getByText(/Unable to verify quantity/i).first()).toBeVisible();

    // Enter shortage quantity (1 cup Mango, 60 ml Water) -> 1 Partial
    const mangoQty = page.getByLabel('Quantity for Mango');
    const mangoUnit = page.getByLabel('Unit for Mango');
    const waterQty = page.getByLabel('Quantity for Water');
    const waterUnit = page.getByLabel('Unit for Water');

    await mangoQty.fill('1');
    await mangoUnit.selectOption('cup');
    await waterQty.fill('60');
    await waterUnit.selectOption('ml');
    await expect(
      page
        .getByRole('region', { name: /Almost Ready/i })
        .getByText('1 Partial')
        .first(),
    ).toBeVisible();

    // Enter sufficient metric volume (720 ml = 3 cups) -> Ready to Cook!
    await mangoQty.fill('720');
    await mangoUnit.selectOption('ml');
    const readyAfterVerify = page.getByRole('region', { name: /Ready to Cook/i });
    await expect(
      readyAfterVerify.getByRole('link', { name: 'Aamras Recipe - Ripe Mango Ras' }),
    ).toBeVisible();

    // 4b. Verify zero recipe chunks were fetched during all What Can I Cook? matching (S5-D1),
    // then navigate to Recipe Details (which lazily loads its own single chunk in Stage 6)
    // and press Browser Back -> preserves Detailed Mode, ingredients, and quantities (AUD-07, AUD-08 #9)
    expect(requestedChunkUrls).toEqual([]);
    await readyAfterVerify.getByRole('link', { name: 'Aamras Recipe - Ripe Mango Ras' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00054$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/what-can-i-cook$/);
    const chunksAfterRecipeDetailsVisit = requestedChunkUrls.length;
    await expect(page.getByRole('button', { name: 'Detailed Mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByLabel('Quantity for Mango')).toHaveValue('720');
    await expect(page.getByLabel('Unit for Mango')).toHaveValue('ml');
    await expect(page.getByLabel('Quantity for Water')).toHaveValue('60');
    await expect(page.getByLabel('Unit for Water')).toHaveValue('ml');
    await expect(
      page
        .getByRole('region', { name: /Ready to Cook/i })
        .getByRole('link', { name: 'Aamras Recipe - Ripe Mango Ras' }),
    ).toBeVisible();

    // 5. Switch back to Quick Mode and return to Detailed Mode -> quantities preserved!
    await quickBtn.click();
    await expect(quickBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('720 ml')).toBeVisible();
    await detailedBtn.click();
    await expect(page.getByLabel('Quantity for Mango')).toHaveValue('720');
    await expect(page.getByLabel('Unit for Mango')).toHaveValue('ml');

    // 5b. Verify true See All / Show fewer on Almost Ready (AUD-02)
    const almostGroup = page.getByRole('region', { name: /Almost Ready/i });
    const seeAllHeaderBtn = almostGroup.getByRole('button', { name: /^See All \(\d+\)$/i });
    await seeAllHeaderBtn.click();
    await expect(almostGroup.getByRole('button', { name: 'Show fewer' })).toBeVisible();
    await almostGroup.getByRole('button', { name: 'Show fewer' }).click();
    await expect(almostGroup.getByRole('button', { name: /^See All \(\d+\)$/i })).toBeVisible();

    // 6. Verify D02 disliked-ingredient indicator, allergy badge, and Favourite + Undo
    await quickBtn.click();
    await page.getByRole('button', { name: 'Clear All' }).click();
    await input.fill('Dahi');
    await input.press('Enter');
    await input.fill('Condensed Milk');
    await input.press('Enter');

    const readyDairy = page.getByRole('region', { name: /Ready to Cook/i });
    await expect(
      readyDairy.getByRole('link', { name: 'Instant Palkova Recipe (Milk Based Sweet Recipe)' }),
    ).toBeVisible();
    await expect(readyDairy.getByText('Contains Milk & Dairy')).toBeVisible();
    await expect(readyDairy.getByText('Contains disliked: Curd')).toBeVisible();

    const favBtn = readyDairy.locator('button[aria-pressed]').first();
    await favBtn.click();
    await expect(favBtn).toHaveAttribute('aria-pressed', 'true');
    await favBtn.click();
    await expect(favBtn).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(favBtn).toHaveAttribute('aria-pressed', 'true');

    // 7. Verify zero additional recipe chunks were fetched for matching after returning and zero horizontal overflow
    expect(requestedChunkUrls).toHaveLength(chunksAfterRecipeDetailsVisit);
    const bodyBox = await page.locator('body').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.width).toBeLessThanOrEqual(1440);

    // 8. Explore and Search remain unaffected
    await page.getByRole('link', { name: 'Explore' }).first().click();
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024) and Mobile (390x844): What Can I Cook? works cleanly with zero horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Tablet 768x1024
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/what-can-i-cook');
    await expect(page.getByRole('heading', { name: 'What Can I Cook?' })).toBeVisible();

    const input = page.getByRole('combobox', { name: 'Add ingredients you have' });
    await input.fill('Aloo');
    await input.press('Enter');
    await expect(
      page.getByLabel('Selected ingredient chips').getByText('Potato', { exact: true }),
    ).toBeVisible();

    const tabletBody = await page.locator('body').boundingBox();
    expect(tabletBody).not.toBeNull();
    expect(tabletBody!.width).toBeLessThanOrEqual(768);

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Detailed Mode' }).click();
    await expect(page.getByLabel('Quantity for Potato')).toBeVisible();

    const mobileBody = await page.locator('body').boundingBox();
    expect(mobileBody).not.toBeNull();
    expect(mobileBody!.width).toBeLessThanOrEqual(390);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
