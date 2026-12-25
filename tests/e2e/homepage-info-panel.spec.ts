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

async function getBodyOverflow(page: Page): Promise<string> {
  return page.evaluate(() => {
    const doc = (globalThis as unknown as { document: { body: { style: { overflow: string } } } })
      .document;
    return doc.body.style.overflow;
  });
}

test.describe('Cooking Buddy — Homepage Information Parchment & AI-Illustration Disclosures', () => {
  test('First visit: Opening completes -> parchment auto-unrolls downwards with stationary top roller -> 2-page flow -> reverse roll-up -> reload does not auto-open -> ⓘ reopens', async ({
    page,
  }) => {
    test.setTimeout(35_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Opening Experience plays first
    const opening = page.getByTestId('opening-experience');
    await expect(opening).toBeVisible();
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0);

    // 2. Wait for natural 6s Opening completion -> Welcome Parchment auto-opens immediately
    await expect(opening).toHaveCount(0, { timeout: 9000 });
    const dialog = page.getByTestId('homepage-info-dialog');
    const backdrop = page.getByTestId('homepage-info-backdrop');
    await expect(dialog).toBeVisible({ timeout: 2500 });

    // Record top roller Y while unfolding and once fully open to confirm it stays stationary
    const topRoller = page.getByTestId('parchment-roller-top');
    const bottomRoller = page.getByTestId('parchment-roller-bottom');
    const initialTopBox = await topRoller.boundingBox();
    expect(initialTopBox).not.toBeNull();

    await expect(backdrop).toHaveAttribute('data-motion-state', 'open', { timeout: 2500 });
    const openTopBox = await topRoller.boundingBox();
    const openBottomBox = await bottomRoller.boundingBox();
    const dialogBox = await dialog.boundingBox();

    expect(openTopBox).not.toBeNull();
    expect(openBottomBox).not.toBeNull();
    expect(dialogBox).not.toBeNull();
    // Top roller stays stationary
    expect(Math.abs(openTopBox!.y - initialTopBox!.y)).toBeLessThanOrEqual(2);
    // Bottom roller rests below top roller by ~75–85% of viewport height
    expect(openBottomBox!.y).toBeGreaterThan(openTopBox!.y + 450);
    expect(dialogBox!.width).toBeGreaterThan(760);
    expect(dialogBox!.height).toBeGreaterThan(560);

    // 3. Page 1 = Quick Kitchen Guide
    await expect(page.getByTestId('parchment-page-1')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Quick Kitchen Guide' })).toBeVisible();
    await expect(page.getByText(/2,594 curated Indian and international recipes/i)).toBeVisible();
    expect(await getBodyOverflow(page)).toBe('hidden');
    await assertNoHorizontalOverflow(page);

    // 4. Switch to Page 2 = About Cooking Buddy
    await page.getByTestId('parchment-next-button').click();
    const page2 = page.getByTestId('parchment-page-2');
    await expect(page2).toBeVisible();
    await expect(page2.getByRole('heading', { name: 'About Cooking Buddy' })).toBeVisible();
    await expect(page2.getByText('A Buddy to Help. A Chef to Discover.')).toBeVisible();
    await expect(page2.getByText(/AI-generated illustrations/i)).toBeVisible();

    const logoWidth = await page.getByTestId('parchment-brand-logo').evaluate((el) => {
      const img = el as unknown as { complete: boolean; naturalWidth: number };
      return img.complete ? img.naturalWidth : 0;
    });
    expect(logoWidth).toBeGreaterThan(0);

    // 5. Dismiss via Start Cooking -> reverse roll-up -> cleanly unmounted and scroll restored
    await page.getByTestId('parchment-start-cooking-button').click();
    await expect(dialog).toHaveCount(0, { timeout: 2000 });
    expect(await getBodyOverflow(page)).toBe('');

    // 6. Browser reload replays Opening, but must NOT auto-open welcome panel again
    await page.reload();
    await expect(page.getByTestId('opening-experience')).toBeVisible();
    await page.getByTestId('opening-skip-button').click();
    await expect(page.getByTestId('opening-experience')).toHaveCount(0, { timeout: 1500 });
    await page.waitForTimeout(350);
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0);

    // 7. Bottom-right ⓘ trigger remains visible and reopens the parchment on click
    const trigger = page.getByTestId('homepage-info-trigger');
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(page.getByTestId('homepage-info-dialog')).toBeVisible();
    await expect(page.getByTestId('parchment-page-1')).toBeVisible();

    // 8. Escape dismisses cleanly
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0, { timeout: 2000 });
    expect(await getBodyOverflow(page)).toBe('');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('First-visit auto-open still works after Opening Skip, Escape, and prefers-reduced-motion: reduce', async ({
    browser,
  }) => {
    // A. Skip button during Opening
    const skipCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const skipPage = await skipCtx.newPage();
    await skipPage.goto('/');
    await skipPage.getByTestId('opening-skip-button').click();
    await expect(skipPage.getByTestId('opening-experience')).toHaveCount(0, { timeout: 1500 });
    await expect(skipPage.getByTestId('homepage-info-dialog')).toBeVisible({ timeout: 2000 });
    await skipCtx.close();

    // B. Escape key during Opening -> welcome panel opens and stays open (Escape does not double-dismiss it)
    const escCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const escPage = await escCtx.newPage();
    await escPage.goto('/');
    await expect(escPage.getByTestId('opening-experience')).toBeVisible();
    await escPage.keyboard.press('Escape');
    await expect(escPage.getByTestId('opening-experience')).toHaveCount(0, { timeout: 1500 });
    await expect(escPage.getByTestId('homepage-info-dialog')).toBeVisible({ timeout: 2000 });
    await escPage.waitForTimeout(400);
    await expect(escPage.getByTestId('homepage-info-dialog')).toBeVisible();
    await escCtx.close();

    // C. Reduced motion -> Opening skipped, welcome panel auto-opens immediately without rolling animation
    const rmCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto('/');
    await expect(rmPage.getByTestId('opening-experience')).toHaveCount(0);
    await expect(rmPage.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'open',
    );
    await rmPage.getByTestId('homepage-info-close-button').click();
    await expect(rmPage.getByTestId('homepage-info-dialog')).toHaveCount(0);
    await rmCtx.close();
  });

  test('Reset All Data clears cb_welcome_info_seen_v1 and re-enables first-visit welcome parchment', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByTestId('opening-skip-button').click();
    await expect(page.getByTestId('homepage-info-dialog')).toBeVisible({ timeout: 2000 });
    await page.getByTestId('homepage-info-close-button').click();
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0, { timeout: 2000 });

    // Verify flag is persisted
    const seenBefore = await page.evaluate(() => {
      const storage = (
        globalThis as unknown as { localStorage: { getItem: (k: string) => string | null } }
      ).localStorage;
      return storage.getItem('cb_welcome_info_seen_v1');
    });
    expect(seenBefore).toBe('1');

    // Navigate to Settings -> Data Management and execute two-step Reset All Data
    await page.goto('/settings/data');
    await page.getByRole('button', { name: 'Reset All Personal Data' }).click();
    await page.getByRole('button', { name: 'Continue to Final Confirmation' }).click();
    await page.getByRole('button', { name: 'Yes, Reset All Personal Data' }).click();
    await expect(page.getByText(/reset to factory defaults/i)).toBeVisible({ timeout: 5000 });

    const seenAfter = await page.evaluate(() => {
      const storage = (
        globalThis as unknown as { localStorage: { getItem: (k: string) => string | null } }
      ).localStorage;
      return storage.getItem('cb_welcome_info_seen_v1');
    });
    expect(seenAfter).toBeNull();

    // Navigating back to homepage automatically re-shows the welcome parchment
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Explore' })
      .click();
    await expect(page.getByTestId('homepage-info-dialog')).toBeVisible({ timeout: 2500 });
  });

  test('Mobile (390x844 & 320x568) & Tablet (768x1024): responsive parchment, dynamic ⓘ clearance above MobileBottomNav, and AI-illustration disclosures', async ({
    page,
  }) => {
    // Seed flags so we inspect mobile layout and disclosures directly
    await page.addInitScript(() => {
      try {
        const win = globalThis as unknown as {
          sessionStorage: { setItem: (k: string, v: string) => void };
          localStorage: { setItem: (k: string, v: string) => void };
        };
        win.sessionStorage.setItem('cb_opening_skip_v1', '1');
        win.localStorage.setItem('cb_welcome_info_seen_v1', '1');
      } catch {
        // Ignore
      }
    });

    // 1. Desktop AI disclosure checks (Featured Collections badge, standard RecipeCard badge, Cuisine 80px omitted)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Featured Collections' })).toBeVisible();

    const featuredSection = page.locator('#featured-collections');
    const featuredBadges = featuredSection.getByTestId('ai-illustration-disclosure');
    await expect(featuredBadges.first()).toBeVisible();
    await expect(featuredBadges.first()).toHaveText('AI-generated illustration');

    // Browse by Cuisine 80px thumbnails must NOT render disclosure badges
    const cuisineSection = page.locator('#browse-by-cuisine');
    await expect(cuisineSection.getByTestId('ai-illustration-disclosure')).toHaveCount(0);

    // Quick & Easy RecipeCards with real illustrations show badge disclosure on desktop
    const quickEasySection = page.locator('#quick-and-easy');
    const quickEasyAssets = quickEasySection.locator('[data-illustration-asset]');
    const quickEasyAssetCount = await quickEasyAssets.count();
    if (quickEasyAssetCount > 0) {
      await expect(
        quickEasySection.getByTestId('ai-illustration-disclosure').first(),
      ).toBeVisible();
    }

    // Recipe Details hero: illustrated recipe shows expanded AI disclosure (no coming-soon message)
    await page.goto('/recipes/cb-in-00396');
    const heroCaption = page.locator('#overview').getByTestId('ai-illustration-disclosure');
    await expect(heroCaption).toBeVisible();
    await expect(heroCaption).toHaveAttribute('data-disclosure-mode', 'caption');
    await expect(heroCaption).toHaveText(
      'About this image: This image is an AI-generated illustration created to visually represent the recipe. The actual dish you prepare may look different in appearance, presentation, or ingredients.',
    );
    await expect(page.locator('#overview').getByTestId('missing-illustration-message')).toHaveCount(
      0,
    );

    // Recipe Details hero: recipe genuinely without an illustration (`food-099` pending) shows coming-soon message & zero AI disclosure
    await page.goto('/recipes/cb-in-00026');
    await expect(page.locator('#overview').getByTestId('missing-illustration-message')).toHaveText(
      'Illustration coming soon. The recipe instructions are ready for you!',
    );
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toHaveCount(
      0,
    );

    // Recipe Details hero: recipe genuinely without an illustration (`food-099` pending) shows coming-soon message & zero AI disclosure
    await page.goto('/recipes/cb-in-00026');
    await expect(
      page.locator('#overview').getByTestId('missing-illustration-message'),
    ).toHaveText('Illustration coming soon. The recipe instructions are ready for you!');
    await expect(
      page.locator('#overview').getByTestId('ai-illustration-disclosure'),
    ).toHaveCount(0);

    // 2. Mobile 390x844: ⓘ trigger clears MobileBottomNav and opens cleanly
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const trigger = page.getByTestId('homepage-info-trigger');
    await expect(trigger).toBeVisible();
    const triggerBox = await trigger.boundingBox();
    const mobileNavBox = await page
      .getByRole('navigation', { name: 'Mobile navigation' })
      .boundingBox();
    expect(triggerBox).not.toBeNull();
    expect(mobileNavBox).not.toBeNull();
    // Bottom of ⓘ trigger sits cleanly ABOVE top of MobileBottomNav
    expect(triggerBox!.y + triggerBox!.height).toBeLessThanOrEqual(mobileNavBox!.y);

    await trigger.click();
    await expect(page.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'open',
      { timeout: 2500 },
    );
    await assertNoHorizontalOverflow(page);
    await page.getByTestId('homepage-info-close-button').click();
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0, { timeout: 2000 });

    // 3. Small mobile 320x568: zero overflow when parchment is open
    await page.setViewportSize({ width: 320, height: 568 });
    await trigger.click();
    await expect(page.getByTestId('homepage-info-dialog')).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByTestId('parchment-next-button').click();
    await expect(page.getByTestId('parchment-page-2')).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByTestId('homepage-info-close-button').click();
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0, { timeout: 2000 });

    // 4. Tablet 768x1024: zero overflow
    await page.setViewportSize({ width: 768, height: 1024 });
    await trigger.click();
    await expect(page.getByTestId('homepage-info-dialog')).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByTestId('homepage-info-close-button').click();
    await expect(page.getByTestId('homepage-info-dialog')).toHaveCount(0, { timeout: 2000 });
  });
});
