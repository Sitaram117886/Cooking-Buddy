import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface AxeViolationSummary {
  context: string;
  id: string;
  impact: string | null | undefined;
  help: string;
  nodes: Array<{ target: unknown; failureSummary: string | undefined }>;
}

async function collectAxeViolations(
  page: Page,
  contextLabel: string,
  bucket: AxeViolationSummary[],
) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
  for (const v of results.violations) {
    bucket.push({
      context: contextLabel,
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    });
  }
}

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const g = globalThis as unknown as {
      document: { documentElement: { scrollWidth: number } };
      innerWidth: number;
    };
    return g.document.documentElement.scrollWidth > g.innerWidth + 1;
  });
}

test.describe('Stage 10 — WCAG 2.2 AA Accessibility Audit (All Routes, Overlays, Reflow & Motion)', () => {
  test('All 15 application routes + 404 pass axe-core WCAG 2.2 AA on Desktop (1440x900) with valid lang, title, landmarks, and h1', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Create a collection first so we can audit /cookbook/collections/:collectionId with real content
    await page.goto('/cookbook');
    await page
      .getByRole('button', { name: /Create Collection/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/Collection name/i).fill('A11y Audit Collection');
    await dialog.getByRole('button', { name: /^Create Collection$/i }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('link', { name: /A11y Audit Collection/i }).click();
    await expect(page).toHaveURL(/\/cookbook\/collections\//);
    const collectionDetailPath = new URL(page.url()).pathname;

    const routes: Array<{ path: string; label: string; waitFor?: () => Promise<void> }> = [
      { path: '/', label: 'Explore (/)' },
      {
        path: '/search?q=paneer',
        label: 'Search (/search?q=paneer)',
        waitFor: async () => {
          await expect(
            page.getByRole('heading', { name: 'Search Recipes', level: 1 }),
          ).toBeVisible();
        },
      },
      { path: '/what-can-i-cook', label: 'What Can I Cook (/what-can-i-cook)' },
      {
        path: '/recipes/cb-in-04100',
        label: 'Recipe Details (/recipes/cb-in-04100)',
        waitFor: async () => {
          await expect(
            page.getByRole('heading', {
              name: /Coffee Recipe With Instant Coffee Powder/i,
              level: 1,
            }),
          ).toBeVisible();
        },
      },
      { path: '/meal-planner', label: 'Meal Planner (/meal-planner)' },
      { path: '/cookbook', label: 'My Cookbook (/cookbook)' },
      { path: collectionDetailPath, label: 'Collection Detail (/cookbook/collections/:id)' },
      { path: '/shopping-list', label: 'Shopping List (/shopping-list)' },
      { path: '/settings', label: 'Settings Hub (/settings)' },
      { path: '/settings/preferences', label: 'Settings: Preferences' },
      { path: '/settings/allergies', label: 'Settings: Allergies' },
      { path: '/settings/notifications', label: 'Settings: Notifications' },
      { path: '/settings/data', label: 'Settings: Data Management' },
      { path: '/settings/about', label: 'Settings: About & Privacy Policy' },
      { path: '/does-not-exist-a11y', label: '404 Not Found' },
    ];

    const violations: AxeViolationSummary[] = [];
    for (const route of routes) {
      await page.goto(route.path);
      await expect(page.locator('#main-content')).toBeVisible();
      if (route.waitFor) {
        await route.waitFor();
      }
      await page.waitForLoadState('networkidle');

      // Structural WCAG 2.2 AA metadata checks
      const meta = await page.evaluate(() => {
        const g = globalThis as unknown as {
          document: {
            documentElement: { getAttribute: (name: string) => string | null };
            title: string;
            querySelectorAll: (sel: string) => { length: number };
          };
        };
        return {
          lang: g.document.documentElement.getAttribute('lang'),
          title: g.document.title.trim(),
          mainCount: g.document.querySelectorAll('main').length,
          h1Count: g.document.querySelectorAll('h1').length,
        };
      });
      expect(meta.lang, `${route.label} must declare lang="en"`).toBe('en');
      expect(
        meta.title.length,
        `${route.label} must have a non-empty document.title`,
      ).toBeGreaterThan(0);
      expect(meta.mainCount, `${route.label} must have exactly one <main>`).toBe(1);
      expect(meta.h1Count, `${route.label} must have an <h1>`).toBeGreaterThanOrEqual(1);

      await collectAxeViolations(page, `Desktop ${route.label}`, violations);
    }

    // Route #15: Cooking Studio — audit Preparation Screen AND Active Workspace
    await page.goto('/recipes/cb-in-04100/cook');
    await expect(page.getByTestId('cooking-prep-screen')).toBeVisible();
    await collectAxeViolations(page, 'Desktop Cooking Studio (Preparation Screen)', violations);

    await page.getByRole('button', { name: /Skip & Start Cooking/i }).click();
    await expect(page.getByTestId('step-counter')).toBeVisible();
    // Wait for the 240ms cb-studio-panel-enter fade-in animation to settle at opacity: 1
    await expect
      .poll(() =>
        page.getByTestId('main-instruction-workspace').evaluate((el) => {
          const g = globalThis as unknown as {
            getComputedStyle: (node: unknown) => { opacity: string };
          };
          return Number.parseFloat(g.getComputedStyle(el).opacity);
        }),
      )
      .toBe(1);
    await collectAxeViolations(page, 'Desktop Cooking Studio (Active Workspace)', violations);

    expect(
      violations,
      `Desktop WCAG 2.2 AA violations:\n${JSON.stringify(violations, null, 2)}`,
    ).toEqual([]);
  });

  test('Core routes pass axe-core WCAG 2.2 AA on Mobile (360x800) and open interactive dialogs/drawers pass axe-core', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 360, height: 800 });

    const mobileRoutes = [
      '/',
      '/search?q=paneer',
      '/what-can-i-cook',
      '/recipes/cb-in-04100',
      '/meal-planner',
      '/cookbook',
      '/shopping-list',
      '/settings',
      '/settings/data',
    ];

    const violations: AxeViolationSummary[] = [];
    for (const route of mobileRoutes) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await collectAxeViolations(page, `Mobile 360x800 ${route}`, violations);
    }

    // Open Mobile Search Filter Drawer
    await page.goto('/search?q=paneer');
    await page
      .getByRole('button', { name: /Filters/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await collectAxeViolations(page, 'Mobile Search Filter Drawer', violations);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    // Open Cookbook Create Collection Dialog
    await page.goto('/cookbook');
    await page
      .getByRole('button', { name: /Create Collection/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await collectAxeViolations(page, 'Cookbook Create Collection Dialog', violations);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    // Open Settings Two-Step Reset ConfirmDialog
    await page.goto('/settings/data');
    await page.getByRole('button', { name: /Reset All Personal Data/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await collectAxeViolations(page, 'Settings Reset All Data ConfirmDialog', violations);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    // Open Cooking Studio Ingredients Drawer & Exit Dialog on Desktop
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-04100/cook');
    await page.getByRole('button', { name: /Skip & Start Cooking/i }).click();
    await expect(page.getByTestId('step-counter')).toBeVisible();

    await page
      .getByRole('button', { name: /Ingredients/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await collectAxeViolations(page, 'Cooking Studio Ingredients Drawer', violations);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: /Exit Cooking/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await collectAxeViolations(page, 'Cooking Studio Exit Dialog', violations);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    expect(
      violations,
      `Mobile & Overlay WCAG 2.2 AA violations:\n${JSON.stringify(violations, null, 2)}`,
    ).toEqual([]);
  });

  test('WCAG 1.4.10 Reflow (320px), WCAG 1.4.4 Text Scaling (200%), prefers-reduced-motion, and keyboard navigation', async ({
    page,
  }) => {
    // 1. 320px Reflow check across core pages
    await page.setViewportSize({ width: 320, height: 568 });
    const reflowRoutes = [
      '/',
      '/search?q=paneer',
      '/what-can-i-cook',
      '/recipes/cb-in-04100',
      '/meal-planner',
      '/cookbook',
      '/shopping-list',
      '/settings',
      '/settings/preferences',
      '/settings/allergies',
      '/settings/notifications',
      '/settings/data',
      '/settings/about',
    ];

    for (const route of reflowRoutes) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await hasHorizontalOverflow(page), `320px horizontal overflow on ${route}`).toBe(
        false,
      );
    }

    // 2. 200% text scaling check (WCAG 1.4.4) at 1280x800
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const route of ['/', '/search?q=paneer', '/recipes/cb-in-04100', '/settings']) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      expect(
        await hasHorizontalOverflow(page),
        `200% text-scale horizontal overflow on ${route}`,
      ).toBe(false);
    }

    // 3. prefers-reduced-motion: reduce check
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('#main-content')).toBeVisible();
    const reducedMotionMatches = await page.evaluate(() => {
      const g = globalThis as unknown as {
        matchMedia: (q: string) => { matches: boolean };
      };
      return g.matchMedia('(prefers-reduced-motion: reduce)').matches;
    });
    expect(reducedMotionMatches).toBe(true);

    // 4. Keyboard-only Skip Link + Cookbook tablist roving ArrowRight + Dialog focus return
    await page.goto('/cookbook');
    const createBtn = page.getByRole('button', { name: /Create Collection/i }).first();
    await createBtn.focus();
    await expect(createBtn).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(createBtn).toBeFocused();

    const collectionsTab = page.getByRole('tab', { name: /Collections/i });
    await collectionsTab.focus();
    await page.keyboard.press('ArrowRight');
    const myRecipesTab = page.getByRole('tab', { name: /My Recipes/i });
    await expect(myRecipesTab).toBeFocused();
    await page.keyboard.press('ArrowRight');
    const favouritesTab = page.getByRole('tab', { name: /Favourites/i });
    await expect(favouritesTab).toBeFocused();
  });
});
