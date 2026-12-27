import { expect, test, type Locator, type Page } from '@playwright/test';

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

async function getLoadedImageWidth(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    const img = el as unknown as { readonly complete: boolean; readonly naturalWidth: number };
    return img.complete ? img.naturalWidth : 0;
  });
}

async function seedWelcomeSeen(target: { addInitScript: (fn: () => void) => Promise<unknown> }) {
  await target.addInitScript(() => {
    try {
      (
        globalThis as unknown as {
          localStorage: { setItem: (key: string, value: string) => void };
        }
      ).localStorage.setItem('cb_welcome_info_seen_v1', '1');
    } catch {
      // Ignore restricted contexts
    }
  });
}

test.describe('Cooking Buddy — 6-Second Activation-Gated Opening Experience', () => {
  test.beforeEach(async ({ page }) => {
    // Isolate Opening Experience assertions from the first-visit Homepage Welcome panel
    await seedWelcomeSeen(page);
  });

  test('Desktop (1440x900): plays full 6s sequence, replays on refresh at /, does NOT replay on internal SPA nav, and replays in new session', async ({
    browser,
    page,
  }) => {
    test.setTimeout(30_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const overlay = page.getByTestId('opening-experience');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute('data-opening-active', 'true');
    await expect(overlay).toHaveAttribute('data-opening-phase', 'reel');

    // Exact 11 dishes and exact 5-dish final arrangement
    await expect(overlay.locator('[data-opening-dish]')).toHaveCount(11);
    await expect(overlay.locator('[data-opening-slot="far-left"]')).toHaveAttribute(
      'data-opening-dish',
      'food-043',
    );
    await expect(overlay.locator('[data-opening-slot="near-left"]')).toHaveAttribute(
      'data-opening-dish',
      'food-002',
    );
    await expect(overlay.locator('[data-opening-slot="center"]')).toHaveAttribute(
      'data-opening-dish',
      'food-034',
    );
    await expect(overlay.locator('[data-opening-slot="near-right"]')).toHaveAttribute(
      'data-opening-dish',
      'food-039',
    );
    await expect(overlay.locator('[data-opening-slot="far-right"]')).toHaveAttribute(
      'data-opening-dish',
      'food-004',
    );

    // Wait until reel settles (~1.5s) and verify progressive size & opacity hierarchy
    await page.waitForTimeout(1450);
    const hierarchy = await overlay.evaluate((el) => {
      const getStyle = (
        globalThis as unknown as {
          getComputedStyle: (n: unknown) => { opacity: string };
        }
      ).getComputedStyle;
      const measure = (slot: string) => {
        const node = el.querySelector(`[data-opening-slot="${slot}"]`) as {
          getBoundingClientRect: () => { width: number };
        };
        return {
          width: node.getBoundingClientRect().width,
          opacity: parseFloat(getStyle(node).opacity),
        };
      };
      return {
        farLeft: measure('far-left'),
        nearLeft: measure('near-left'),
        center: measure('center'),
        nearRight: measure('near-right'),
        farRight: measure('far-right'),
      };
    });

    expect(hierarchy.center.width).toBeGreaterThan(hierarchy.nearLeft.width);
    expect(hierarchy.nearLeft.width).toBeGreaterThan(hierarchy.farLeft.width);
    expect(hierarchy.center.width).toBeGreaterThan(hierarchy.nearRight.width);
    expect(hierarchy.nearRight.width).toBeGreaterThan(hierarchy.farRight.width);
    expect(hierarchy.center.opacity).toBeCloseTo(1, 1);
    expect(hierarchy.nearLeft.opacity).toBeLessThan(1);
    expect(hierarchy.farLeft.opacity).toBeLessThan(hierarchy.nearLeft.opacity);

    await expect
      .poll(() => getLoadedImageWidth(page.getByTestId('opening-mascot')))
      .toBeGreaterThan(0);
    await expect
      .poll(() => getLoadedImageWidth(page.getByTestId('opening-logo')))
      .toBeGreaterThan(0);
    await assertNoHorizontalOverflow(page);

    // Verify 6-second phase progression (1.8s mascot -> 3.1s logo -> 4.5s reveal -> 6.0s unmount)
    await expect(overlay).toHaveAttribute('data-opening-phase', 'mascot', { timeout: 2500 });
    await expect(overlay).toHaveAttribute('data-opening-phase', 'logo', { timeout: 2500 });
    await expect(overlay).toHaveAttribute('data-opening-phase', 'reveal', { timeout: 2500 });
    await expect(overlay).toHaveCount(0, { timeout: 3000 });

    // Homepage underneath is already loaded and usable
    await expect(page.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    // Internal SPA route navigation back to / must NOT replay
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Meal Planner' })
      .click();
    await expect(page).toHaveURL(/\/meal-planner$/);
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Explore' })
      .click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('opening-experience')).toHaveCount(0);

    // Genuine browser refresh/reload at / MUST replay the complete opening animation
    await page.reload();
    await expect(page.getByTestId('opening-experience')).toBeVisible();
    await expect(page.getByTestId('opening-experience')).toHaveAttribute(
      'data-opening-active',
      'true',
    );
    await page.getByTestId('opening-skip-button').click();
    await expect(page.getByTestId('opening-experience')).toHaveCount(0, { timeout: 1000 });

    // Genuinely new browser session ALSO plays
    const freshContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const freshPage = await freshContext.newPage();
    await freshPage.goto('/');
    await expect(freshPage.getByTestId('opening-experience')).toBeVisible();
    await freshContext.close();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Premature prerender / hidden background tab does NOT consume the animation until activated and visible', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();

    // Simulate Chromium omnibox speculative prerendering (document.prerendering = true, visibilityState = 'hidden')
    await page.addInitScript(() => {
      const doc = (globalThis as unknown as { document: Record<string, unknown> }).document;
      let isPrerendering = true;
      let visState = 'hidden';
      Object.defineProperty(doc, 'prerendering', {
        configurable: true,
        get: () => isPrerendering,
      });
      Object.defineProperty(doc, 'visibilityState', {
        configurable: true,
        get: () => visState,
      });
      (
        globalThis as unknown as {
          __activatePrerenderedDoc: () => void;
        }
      ).__activatePrerenderedDoc = () => {
        isPrerendering = false;
        visState = 'visible';
        (doc as unknown as EventTarget).dispatchEvent(new Event('prerenderingchange'));
        (doc as unknown as EventTarget).dispatchEvent(new Event('visibilitychange'));
      };
    });

    await page.goto('/');
    const overlay = page.getByTestId('opening-experience');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute('data-opening-active', 'false');
    await expect(overlay).toHaveAttribute('data-opening-phase', 'pending');
    await expect(page.getByTestId('opening-culinary-reel')).toHaveCount(0);

    // Wait 2.5 seconds while still prerendering/hidden — animation must NOT start or advance!
    await page.waitForTimeout(2500);
    await expect(overlay).toHaveAttribute('data-opening-active', 'false');
    await expect(overlay).toHaveAttribute('data-opening-phase', 'pending');

    // User presses Enter -> document activates and becomes visible -> full 6s timeline starts NOW from reel phase!
    await page.evaluate(() => {
      (
        globalThis as unknown as { __activatePrerenderedDoc: () => void }
      ).__activatePrerenderedDoc();
    });

    await expect(overlay).toHaveAttribute('data-opening-active', 'true');
    await expect(overlay).toHaveAttribute('data-opening-phase', 'reel');
    await expect(page.getByTestId('opening-culinary-reel')).toBeVisible();

    // Confirm phase still progresses normally after activation (mascot arrives ~1.8s later)
    await expect(overlay).toHaveAttribute('data-opening-phase', 'mascot', { timeout: 2500 });
    await page.getByTestId('opening-skip-button').click();
    await expect(overlay).toHaveCount(0, { timeout: 1000 });
    await ctx.close();
  });

  test('Skip button and Escape key dismiss the opening immediately and reveal usable homepage', async ({
    browser,
  }) => {
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await seedWelcomeSeen(ctx1);
    const page1 = await ctx1.newPage();
    await page1.goto('/');
    await expect(page1.getByTestId('opening-experience')).toBeVisible();
    await page1.getByTestId('opening-skip-button').click();
    await expect(page1.getByTestId('opening-experience')).toHaveCount(0, { timeout: 1000 });
    await expect(page1.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();
    await ctx1.close();

    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await seedWelcomeSeen(ctx2);
    const page2 = await ctx2.newPage();
    await page2.goto('/');
    await expect(page2.getByTestId('opening-experience')).toBeVisible();
    await page2.keyboard.press('Escape');
    await expect(page2.getByTestId('opening-experience')).toHaveCount(0, { timeout: 1000 });
    await expect(page2.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();
    await ctx2.close();
  });

  test('Respects prefers-reduced-motion by skipping intro entirely', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('opening-experience')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();
  });

  test('Deep-link entries bypass the intro and navigating internally from a deep link to / does NOT unexpectedly replay', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await seedWelcomeSeen(ctx);
    const p = await ctx.newPage();

    await p.goto('/search?q=paneer');
    await expect(p.getByTestId('opening-experience')).toHaveCount(0);

    // Internal SPA navigation from deep link to `/` must NOT trigger intro
    await p
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Explore' })
      .click();
    await expect(p).toHaveURL(/\/$/);
    await expect(p.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();
    await expect(p.getByTestId('opening-experience')).toHaveCount(0);
    await ctx.close();

    // Cooking Studio deep link also bypasses intro
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p2 = await ctx2.newPage();
    await p2.goto('/recipes/cb-in-00001/cook');
    await expect(p2.getByTestId('opening-experience')).toHaveCount(0);
    await ctx2.close();
  });

  test('Responsive viewports (Tablet 768px, Mobile 390px, Narrow Mobile 320px) render cleanly with zero horizontal overflow', async ({
    browser,
  }) => {
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      const ctx = await browser.newContext({ viewport: vp });
      const p = await ctx.newPage();
      const pageErrors: string[] = [];
      p.on('pageerror', (e) => pageErrors.push(e.message));

      await p.goto('/');
      const overlay = p.getByTestId('opening-experience');
      await expect(overlay).toBeVisible();
      await assertNoHorizontalOverflow(p);
      await expect
        .poll(() => getLoadedImageWidth(p.getByTestId('opening-mascot')))
        .toBeGreaterThan(0);
      await expect
        .poll(() => getLoadedImageWidth(p.getByTestId('opening-logo')))
        .toBeGreaterThan(0);
      await p.getByTestId('opening-skip-button').click();
      await expect(overlay).toHaveCount(0, { timeout: 1000 });
      await assertNoHorizontalOverflow(p);
      expect(pageErrors).toEqual([]);
      await ctx.close();
    }
  });

  test('Asset load failure does not freeze animation or cause page errors', async ({ page }) => {
    test.setTimeout(15_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.route('**/assets/illustrations/384/food-001.webp', (route) =>
      route.fulfill({ status: 500, body: '' }),
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const overlay = page.getByTestId('opening-experience');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('[data-opening-fallback="food-001"]')).toBeVisible();
    await expect(overlay).toHaveCount(0, { timeout: 8000 });
    await expect(page.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
