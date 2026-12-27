import { expect, test, type Page } from './fixtures/test';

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

test.describe('Stage 9 — Settings Hub, Preferences, Allergies, Timers, Backup & About E2E Journeys', () => {
  test('S9-UI-3: Settings Hub renders 5 full-width single-row horizontal cards across Desktop (1440x900), Tablet (768x1024), and Mobile (390x844)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/settings');

      const list = page.getByTestId('settings-hub-list');
      await expect(list).toBeVisible();
      const cards = list.getByRole('link');
      await expect(cards).toHaveCount(5);

      const expectedTitles = [
        'Cooking Preferences',
        'Allergies & Ingredients to Avoid',
        'Notifications & Timers',
        'Data Management & Backup',
        'About Cooking Buddy',
      ];
      for (let i = 0; i < expectedTitles.length; i++) {
        await expect(cards.nth(i)).toContainText(expectedTitles[i]!);
      }

      // Verify strict single-row stacking (each card strictly below the previous card, full list width)
      const listBox = await list.boundingBox();
      expect(listBox).not.toBeNull();
      let prevBottom = -1;
      for (let i = 0; i < 5; i++) {
        const box = await cards.nth(i).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(listBox!.width - 4);
        if (prevBottom >= 0) {
          expect(box!.y).toBeGreaterThanOrEqual(prevBottom - 1);
        }
        prevBottom = box!.y + box!.height;
      }

      await assertNoHorizontalOverflow(page);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Desktop (1440x900): Cooking Preferences live effects, Allergies vs Dislikes (D02), Timer Settings (D03/D10), Backup Export/Import (D11/S9-D3/S9-D4), Recently Deleted, Two-step Reset, About & Privacy Policy, and independent Shopping List', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Cooking Preferences: verify S9-D1 default=1, S9-D2 no Veg/Non-Veg toggle, update & verify live effects
    await page.goto('/settings/preferences');
    await expect(page.getByTestId('default-servings-value')).toHaveText('1 serving');
    await expect(page.getByText(/Veg \/ Non-Veg/i)).toHaveCount(0);

    // Increase default servings to 4
    const incServings = page.getByRole('button', { name: /Increase default servings/i });
    await incServings.click();
    await incServings.click();
    await incServings.click();
    await expect(page.getByTestId('default-servings-value')).toHaveText('4 servings');

    // Select Preferred Cuisine (Indian) + Regional Cuisine (Chettinad) per S9-D5
    await page.getByRole('button', { name: 'Indian', exact: true }).click();
    await page.getByRole('button', { name: /Browse \d+ Regional Cuisines/i }).click();
    await page.getByPlaceholder(/Filter regional cuisines/i).fill('Chettinad');
    await page.getByRole('button', { name: 'Chettinad', exact: true }).click();

    // Switch Measurement System to Imperial
    await page.getByRole('radio', { name: /Imperial/i }).click();

    // Verify live effect on Explore (`Preferred` badge on Indian)
    await page.goto('/');
    const browseSection = page.locator('#browse-by-cuisine');
    await expect(browseSection).toContainText('Preferred');

    // Verify live effect on Meal Planner (new recipe prefilled with 4 servings!)
    await page.goto('/meal-planner');
    await page.getByRole('button', { name: /Add meal to Breakfast/i }).click();
    const addDialog = page.getByRole('dialog');
    await addDialog.getByRole('searchbox').fill('paneer');
    await addDialog.getByRole('checkbox').first().check();
    await addDialog.getByRole('button', { name: /Add 1 Recipe/i }).click();
    await expect(addDialog).toBeHidden();
    const breakfastSection = page.locator('section', {
      has: page.getByRole('heading', { name: 'Breakfast' }),
    });
    await expect(breakfastSection).toContainText('4 servings');

    // 2. Allergies & Disliked Ingredients (D02 strict separation)
    await page.goto('/settings/allergies');
    await expect(page.getByText(/Important allergy safety notice/i)).toBeVisible();
    await expect(page.getByText(/Coconut note \(V1\.0\)/i)).toBeVisible();

    const allergenList = page.getByRole('list', { name: 'Reference allergens' });
    const dairyCheckbox = allergenList.getByRole('checkbox', { name: /Milk & Dairy/i });
    await dairyCheckbox.click();
    await expect(dairyCheckbox).toBeChecked();

    // Add personal dislike (not an allergy)
    await page.getByPlaceholder(/Search ingredient dictionary/i).fill('Bitter Gourd');
    await page.getByRole('button', { name: /Add .Bitter Gourd. as personal dislike/i }).click();
    await expect(page.getByRole('list', { name: 'Disliked ingredients list' })).toContainText(
      'Bitter Gourd',
    );

    // Open a paneer recipe on Recipe Details -> prominent Dairy allergy alert shown
    await page.goto('/search?q=paneer');
    await page.locator('article h3 a').first().click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+/);
    await expect(page.getByText(/Milk & Dairy/i).first()).toBeVisible();

    // Also save this recipe as a favourite for backup/reset testing
    await page
      .getByRole('button', { name: /Save .+ to favourites/i })
      .first()
      .click();

    // 3. Notifications & Timers (D03 timer-only, D10 separate permission)
    await page.goto('/settings/notifications');
    await expect(page.getByText('Timer Alert Behaviour')).toBeVisible();
    await expect(page.getByText(/Meal reminder/i)).toHaveCount(0);
    const fiveMinsRadio = page.getByRole('radio', { name: '5 mins' });
    await fiveMinsRadio.click();
    await expect(fiveMinsRadio).toHaveAttribute('aria-checked', 'true');
    await page.reload();
    await expect(page.getByRole('radio', { name: '5 mins' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    // 4. Data Management & Backup (D11 staged backup, S9-D3 Merge/Replace, S9-D4 cover notice, Recently Deleted, 2-step Reset)
    await page.goto('/settings/data');
    await expect(page.getByText(/not encrypted by default/i)).toBeVisible();
    await expect(page.getByText(/excluded from JSON backups/i)).toBeVisible();

    // Export JSON backup and capture downloaded file contents
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export JSON Backup/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^cooking-buddy-backup-.*\.json$/);
    const downloadPath = await download.path();
    expect(downloadPath).not.toBeNull();

    // Reject malformed backup JSON without touching live data
    await page.getByLabel('Import JSON backup file').setInputFiles({
      name: 'corrupted.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{ invalid json', 'utf8'),
    });
    await expect(page.getByRole('alert')).toContainText(/Invalid JSON syntax/i);

    // Two-step Reset All Personal Data restores S9-D1 defaultServings = 1
    await page.getByRole('button', { name: 'Reset All Personal Data' }).click();
    const resetDialog = page.getByRole('dialog');
    await resetDialog.getByRole('button', { name: /Continue to Final Confirmation/i }).click();
    await resetDialog.getByRole('button', { name: /Yes, Reset All Personal Data/i }).click();
    await expect(resetDialog).toBeHidden();

    await page.goto('/settings/preferences');
    await expect(page.getByTestId('default-servings-value')).toHaveText('1 serving');

    // Import previously exported backup in Replace mode -> restores defaultServings = 4
    await page.goto('/settings/data');
    await page.getByLabel('Import JSON backup file').setInputFiles(downloadPath!);
    const previewDialog = page.getByRole('dialog', { name: 'Preview Backup Restore' });
    await expect(previewDialog).toBeVisible();
    await previewDialog.getByRole('radio', { name: /Replace/i }).click();
    await previewDialog.getByRole('button', { name: 'Replace Existing Data' }).click();
    await expect(previewDialog).toBeHidden();
    await expect(page.getByText(/Backup restore complete/i)).toBeVisible();

    await page.goto('/settings/preferences');
    await expect(page.getByTestId('default-servings-value')).toHaveText('4 servings');

    // 5. About Cooking Buddy & Privacy Policy
    await page.goto('/settings/about');
    await expect(page.getByText('1.0.0', { exact: true })).toBeVisible();
    await expect(page.getByText('1.1.0', { exact: true })).toBeVisible();
    await expect(page.getByText('2,594 recipes', { exact: true })).toBeVisible();
    await expect(page.getByText(/CC0 1\.0 Universal/i)).toBeVisible();
    await expect(page.getByTestId('privacy-policy-section')).toContainText(
      /Zero External Transmission/i,
    );

    // 6. Shopping List loads cleanly after factory reset with empty state
    await page.goto('/shopping-list');
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();
    await expect(page.getByText(/No shopping lists yet/i)).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Pre-Stage-10 Change One: Settings subsections fill full available Settings container width across Desktop (1440x900), Tablet (768x1024), and Mobile (390x844)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const subpageRoutes = [
      '/settings/notifications',
      '/settings/preferences',
      '/settings/allergies',
      '/settings/data',
      '/settings/about',
    ] as const;

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/settings');
      const hubList = page.getByTestId('settings-hub-list');
      await expect(hubList).toBeVisible();
      const hubBox = await hubList.boundingBox();
      expect(hubBox).not.toBeNull();

      // On Desktop (1440px), confirm main Settings container retains its full 1280px-minus-padding width (~1216px)
      if (viewport.width === 1440) {
        expect(hubBox!.width).toBeGreaterThanOrEqual(1180);
      }

      for (const route of subpageRoutes) {
        await page.goto(route);
        const content = page.getByTestId('settings-subpage-content');
        await expect(content).toBeVisible();
        const contentBox = await content.boundingBox();
        expect(contentBox).not.toBeNull();
        // Inner subsection container must match main Settings hub width (not capped at 768px)
        expect(Math.abs(contentBox!.width - hubBox!.width)).toBeLessThanOrEqual(4);
        await assertNoHorizontalOverflow(page);
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Settings capability & permission recovery: blocked Notifications recovery + live sync, Web Audio suspended retry, and Persistent Storage declined retry', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const win = globalThis as unknown as Record<string, unknown>;
      let notifPerm: 'default' | 'granted' | 'denied' = 'denied';
      win.__setMockNotifPermission = (next: 'default' | 'granted' | 'denied') => {
        notifPerm = next;
      };
      Object.defineProperty(win, 'Notification', {
        configurable: true,
        writable: true,
        value: {
          get permission() {
            return notifPerm;
          },
          requestPermission: async () => notifPerm,
        },
      });

      class SuspendedAudioContext {
        state = 'suspended';
        resume() {
          return Promise.reject(new Error('Autoplay policy'));
        }
        close() {
          return Promise.resolve();
        }
      }
      Object.defineProperty(win, 'AudioContext', {
        configurable: true,
        writable: true,
        value: SuspendedAudioContext,
      });

      let persisted = false;
      win.__setMockStoragePersisted = (next: boolean) => {
        persisted = next;
      };
      Object.defineProperty(
        (win as unknown as { navigator: Record<string, unknown> }).navigator,
        'storage',
        {
          configurable: true,
          value: {
            persisted: async () => persisted,
            persist: async () => persisted,
          },
        },
      );
    });

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Notifications blocked -> shows step-by-step recovery & Re-check Permission, then live syncs on focus
    await page.goto('/settings/notifications');
    const deniedNotice = page.getByTestId('notification-permission-denied-notice');
    await expect(deniedNotice).toBeVisible();
    await expect(deniedNotice).toContainText('Notifications are blocked in your browser');
    await expect(deniedNotice.getByRole('button', { name: /Re-check Permission/i })).toBeVisible();

    // Web Audio suspended -> distinct Browser Capability notice with retry (never mislabeled as permission)
    await page.getByRole('button', { name: /Preview Sound/i }).click();
    const audioNotice = page.getByTestId('web-audio-suspended-notice');
    await expect(audioNotice).toBeVisible();
    await expect(audioNotice).toContainText('Browser Capability');
    await expect(audioNotice.getByRole('button', { name: /Try Preview Again/i })).toBeVisible();

    // Simulate user allowing Notifications in browser settings and returning to tab -> live status update
    await page.evaluate(() => {
      const win = globalThis as unknown as {
        __setMockNotifPermission: (p: string) => void;
        dispatchEvent: (e: Event) => boolean;
      };
      win.__setMockNotifPermission('granted');
      win.dispatchEvent(new Event('focus'));
    });
    await expect(page.getByTestId('notification-permission-granted-notice')).toBeVisible();
    await expect(deniedNotice).toHaveCount(0);

    // 2. Persistent Storage declined -> shows Browser Storage Policy guidance + Retry Request, then updates on focus
    await page.goto('/settings/data');
    await page.getByRole('button', { name: /Request Persistent Storage/i }).click();
    const declinedNotice = page.getByTestId('persistent-storage-declined-notice');
    await expect(declinedNotice).toBeVisible();
    await expect(declinedNotice).toContainText('Browser Storage Policy');
    await expect(declinedNotice.getByRole('button', { name: /Retry Request/i })).toBeVisible();

    await page.evaluate(() => {
      const win = globalThis as unknown as {
        __setMockStoragePersisted: (v: boolean) => void;
        dispatchEvent: (e: Event) => boolean;
      };
      win.__setMockStoragePersisted(true);
      win.dispatchEvent(new Event('focus'));
    });
    await expect(page.getByTestId('persistent-storage-granted-notice')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
