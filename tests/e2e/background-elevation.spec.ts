import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function readBackdropStyles(page: Page) {
  return page.getByTestId('culinary-background-backdrop').evaluate((el) => {
    const style = (
      globalThis as unknown as {
        getComputedStyle: (node: unknown) => {
          opacity: string;
          display: string;
          pointerEvents: string;
          backgroundImage: string;
          backgroundRepeat: string;
          backgroundSize: string;
        };
      }
    ).getComputedStyle(el);
    return {
      opacity: parseFloat(style.opacity),
      display: style.display,
      pointerEvents: style.pointerEvents,
      backgroundImage: style.backgroundImage,
      backgroundRepeat: style.backgroundRepeat,
      backgroundSize: style.backgroundSize,
    };
  });
}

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

test.describe('Culinary Background Illustrations (Level 3) & Content Elevation', () => {
  test('loads seamless culinary WebP cleanly with exact Level 3 opacities across desktop, tablet, mobile, and subdued Cooking Studio', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    let bgStatus: number | null = null;

    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('response', (res) => {
      if (res.url().includes('/assets/backgrounds/culinary-pattern.webp')) {
        bgStatus = res.status();
      }
    });

    // Desktop (1440x900): opacity 0.22, 1320px seamless repeat
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    const backdrop = page.getByTestId('culinary-background-backdrop');
    await expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    await expect(backdrop).toHaveAttribute('role', 'presentation');
    await expect(backdrop).toHaveAttribute('data-backdrop-tone', 'default');

    const desktopStyles = await readBackdropStyles(page);
    expect(desktopStyles.opacity).toBeCloseTo(0.22, 2);
    expect(desktopStyles.pointerEvents).toBe('none');
    expect(desktopStyles.backgroundRepeat).toBe('repeat');
    expect(desktopStyles.backgroundSize).toBe('1320px 1320px');
    expect(desktopStyles.backgroundImage).toContain('culinary-pattern.webp');
    expect(bgStatus).toBe(200);
    await assertNoHorizontalOverflow(page);

    // Tablet (768x1024): opacity 0.16, 960px seamless repeat
    await page.setViewportSize({ width: 768, height: 1024 });
    const tabletStyles = await readBackdropStyles(page);
    expect(tabletStyles.opacity).toBeCloseTo(0.16, 2);
    expect(tabletStyles.backgroundSize).toBe('960px 960px');
    await assertNoHorizontalOverflow(page);

    // Mobile (390x844 & 320x568): opacity 0.14, 760px seamless repeat
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileStyles = await readBackdropStyles(page);
    expect(mobileStyles.opacity).toBeCloseTo(0.14, 2);
    expect(mobileStyles.backgroundSize).toBe('760px 760px');
    await assertNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 320, height: 568 });
    await assertNoHorizontalOverflow(page);

    // Cooking Studio: subdued opacity 0.04
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-04100/cook');
    await expect(backdrop).toHaveAttribute('data-backdrop-tone', 'subdued');
    const studioStyles = await readBackdropStyles(page);
    expect(studioStyles.opacity).toBeCloseTo(0.04, 2);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('hides decorative culinary backdrop under prefers-contrast: more and forced-colors: active, and passes axe-core WCAG 2.2 AA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/search');
    await expect(page.getByTestId('search-results-grid')).toBeVisible();

    // Standard Level 3 passes axe-core WCAG 2.2 AA on Explore, Search, and Settings Preferences
    for (const route of ['/', '/search', '/settings/preferences']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    }

    // prefers-contrast: more hides decorative backdrop cleanly
    await page.emulateMedia({ contrast: 'more' });
    const highContrastStyles = await readBackdropStyles(page);
    expect(highContrastStyles.display).toBe('none');
    expect(highContrastStyles.opacity).toBe(0);

    // forced-colors: active hides decorative backdrop cleanly
    await page.emulateMedia({ contrast: 'no-preference', forcedColors: 'active' });
    const forcedColorsStyles = await readBackdropStyles(page);
    expect(forcedColorsStyles.display).toBe('none');

    // reduced-motion renders cleanly with zero overflow
    await page.emulateMedia({
      contrast: 'no-preference',
      forcedColors: 'none',
      reducedMotion: 'reduce',
    });
    await assertNoHorizontalOverflow(page);
  });
});
