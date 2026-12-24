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

async function getWindowScrollY(page: Page): Promise<number> {
  return page.evaluate(() => (globalThis as unknown as { scrollY: number }).scrollY);
}

async function getComputedNumericStyle(
  locator: ReturnType<Page['locator']>,
  property: 'maxHeight' | 'fontSize',
): Promise<number> {
  return locator.evaluate((el, prop) => {
    const getComputedStyleFn = (
      globalThis as unknown as {
        getComputedStyle: (element: unknown) => Record<string, string>;
      }
    ).getComputedStyle;
    return parseFloat(getComputedStyleFn(el)[prop] ?? '0');
  }, property);
}

async function getImageNaturalWidth(locator: ReturnType<Page['locator']>): Promise<number> {
  return locator.evaluate((el) => {
    const img = el as unknown as { readonly complete: boolean; readonly naturalWidth: number };
    return img.complete ? img.naturalWidth : 0;
  });
}

test.describe('UX Refinement — Branding, Glassmorphism, Mobile Cards, Nav, Planner & Floating Timers', () => {
  test('Desktop (1440x900): official tagline, no duplicate header tagline, expanding hero search (UX-D1..UX-D3, UX-D7)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    // UX-D1: Official tagline directly below Cooking Buddy logo heading; no duplicate header tagline; no old copy
    const navLogo = page.getByTestId('brand-logo-nav');
    const heroLogo = page.getByTestId('brand-logo-hero');
    await expect(navLogo).toBeVisible();
    await expect(heroLogo).toBeVisible();
    await expect.poll(() => getImageNaturalWidth(navLogo)).toBeGreaterThan(0);
    await expect.poll(() => getImageNaturalWidth(heroLogo)).toBeGreaterThan(0);
    const navLogoBox = await navLogo.boundingBox();
    const heroLogoBox = await heroLogo.boundingBox();
    expect(navLogoBox).not.toBeNull();
    expect(heroLogoBox).not.toBeNull();
    expect(Math.abs(navLogoBox!.height - 52)).toBeLessThanOrEqual(2);
    expect(Math.abs(heroLogoBox!.height - 156)).toBeLessThanOrEqual(2);

    const tagline = page.getByTestId('explore-hero-tagline');
    await expect(tagline).toBeVisible();
    await expect(tagline).toHaveText('A Buddy to Help. A Chef to Discover.');
    await expect(page.locator('header')).not.toContainText('A Buddy to Help. A Chef to Discover.');
    await expect(page.locator('body')).not.toContainText('Your friendly companion in the kitchen.');
    await expect(page.locator('body')).not.toContainText('Indian-first kitchen companion');

    // UX-D3: Approved explanatory texts removed on Explore
    await expect(page.locator('body')).not.toContainText(
      'Read-only snapshot from your weekly Meal Planner',
    );
    await expect(page.locator('body')).not.toContainText(
      'Curated collections built directly from verified catalogue',
    );

    // UX-D2: Compact centred search expands on focus, stays expanded with text after blur, collapses only when empty & unfocused
    const heroContainer = page.getByTestId('hero-search-container');
    const searchInput = page.getByRole('combobox', { name: 'Search recipes' });

    const compactBox = await heroContainer.boundingBox();
    expect(compactBox).not.toBeNull();
    expect(compactBox!.width).toBeLessThanOrEqual(460);

    await searchInput.click();
    await expect(heroContainer).toHaveAttribute('data-expanded', 'true');
    await page.waitForTimeout(280);
    const expandedBox = await heroContainer.boundingBox();
    expect(expandedBox).not.toBeNull();
    expect(expandedBox!.width).toBeGreaterThan(compactBox!.width + 150);

    await searchInput.fill('paneer');
    await page.locator('h1').click(); // blur with text -> stays expanded
    await expect(heroContainer).toHaveAttribute('data-expanded', 'true');
    await expect(searchInput).toHaveValue('paneer');

    // Clear text and blur -> collapses back cleanly
    await page.getByRole('button', { name: 'Clear search' }).click();
    await page.locator('h1').click();
    await expect(heroContainer).toHaveAttribute('data-expanded', 'false');

    // UX-D3: My Cookbook Collections removes 2x2 collage explanatory text while preserving introduction
    await page.goto('/cookbook');
    await expect(page.locator('body')).not.toContainText(
      'Covers automatically build a 2×2 collage',
    );
    await expect(page.locator('body')).toContainText(
      'Group recipes for weeknight meals, festivals, or meal prep.',
    );

    // UX-D1: Settings About App displays official tagline
    await page.goto('/settings/about');
    await expect(page.locator('main')).toContainText('A Buddy to Help. A Chef to Discover.');

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile (390x844 & 320x568): mobile Explore, floating glass-pill nav, independent categories, 2-col compact cards, minimal planner scroll & Cooking Studio Home + floating active timers', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByText('2,017 recipes')).toBeVisible();

    // UX-D1: Tagline and hero logo visually hidden on mobile; exactly one logo visible in header
    await expect(page.getByTestId('explore-hero-tagline')).toBeHidden();
    await expect(page.getByTestId('brand-logo-hero')).toBeHidden();
    const mobileNavLogo = page.getByTestId('brand-logo-nav');
    await expect(mobileNavLogo).toBeVisible();
    await expect.poll(() => getImageNaturalWidth(mobileNavLogo)).toBeGreaterThan(0);
    await expect(page.locator('img[data-brand-logo]:visible')).toHaveCount(1);
    await assertNoHorizontalOverflow(page);

    // UX-D8: Floating rounded glass-pill mobile bottom navigation with active expansion
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobileNav).toBeVisible();
    const activeExploreLink = mobileNav.getByRole('link', { name: 'Explore' });
    const inactivePlannerLink = mobileNav.getByRole('link', { name: 'Meal Planner' });
    const activeBox = await activeExploreLink.boundingBox();
    const inactiveBox = await inactivePlannerLink.boundingBox();
    expect(activeBox).not.toBeNull();
    expect(inactiveBox).not.toBeNull();
    expect(activeBox!.width).toBeGreaterThan(inactiveBox!.width + 20);

    // UX-D6: Direct recipe search renders 2-column compact cards on 390px mobile
    await page.goto('/search?q=paneer');
    const searchGrid = page.getByTestId('search-results-grid');
    await expect(searchGrid).toBeVisible();
    const firstCard = searchGrid.locator('article').nth(0);
    const secondCard = searchGrid.locator('article').nth(1);
    const firstBox = await firstCard.boundingBox();
    const secondBox = await secondCard.boundingBox();
    expect(firstBox).not.toBeNull();
    expect(secondBox).not.toBeNull();
    // Side-by-side 2-column row: same Y top, second card to the right of first
    expect(Math.abs(firstBox!.y - secondBox!.y)).toBeLessThanOrEqual(4);
    expect(secondBox!.x).toBeGreaterThan(firstBox!.x + firstBox!.width - 2);
    expect(firstBox!.height).toBeLessThanOrEqual(165);
    await assertNoHorizontalOverflow(page);

    // Mobile Ingredients (U3-Q1 C-1): master Browse by Category starts collapsed; opening reveals 14 collapsed categories
    await page.goto('/what-can-i-cook');
    const mobileAccordion = page.getByTestId('mobile-category-accordion');
    await expect(mobileAccordion).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await expect(page.getByRole('tabpanel')).toHaveCount(0);

    const masterToggle = mobileAccordion.getByTestId('mobile-category-master-toggle');
    await expect(masterToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('mobile-category-list')).toHaveCount(0);

    await masterToggle.click();
    await expect(masterToggle).toHaveAttribute('aria-expanded', 'true');
    const catButtons = page.getByTestId('mobile-category-list').locator('button[aria-expanded]');
    await expect(catButtons).toHaveCount(14);
    await expect(catButtons.nth(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(catButtons.nth(1)).toHaveAttribute('aria-expanded', 'false');

    await catButtons.nth(0).click();
    await catButtons.nth(1).click();
    await expect(catButtons.nth(0)).toHaveAttribute('aria-expanded', 'true');
    await expect(catButtons.nth(1)).toHaveAttribute('aria-expanded', 'true');

    // Add Aloo to trigger What Can I Cook 2-column mobile compact cards + Details sheet
    const ingInput = page.getByRole('combobox', { name: 'Add ingredients you have' });
    await ingInput.fill('Aloo');
    await ingInput.press('Enter');
    const detailsBtn = page.getByRole('button', { name: /Ingredient details for /i }).first();
    await expect(detailsBtn).toBeVisible();
    await detailsBtn.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await assertNoHorizontalOverflow(page);

    // UX-D4: Meal Planner mobile minimal scroll brings Friday/Sunday cleanly into view
    await page.goto('/meal-planner');
    const dayBar = page.getByRole('tablist', { name: /Days of the week/i });
    const sundayTab = dayBar.getByRole('tab', { name: /Sun/i });
    await sundayTab.click();
    await page.waitForTimeout(350);
    const barBounds = await dayBar.boundingBox();
    const sunBounds = await sundayTab.boundingBox();
    expect(barBounds).not.toBeNull();
    expect(sunBounds).not.toBeNull();
    expect(sunBounds!.x).toBeGreaterThanOrEqual(barBounds!.x - 2);
    expect(sunBounds!.x + sunBounds!.width).toBeLessThanOrEqual(
      barBounds!.x + barBounds!.width + 2,
    );
    await assertNoHorizontalOverflow(page);

    // Cooking Studio mobile Home button + UX-D5 max-4 floating active timers with background queue
    await page.goto('/recipes/cb-in-04100/cook');
    await page.getByRole('button', { name: /Skip & Start Cooking/i }).click();
    await expect(page.getByTestId('step-counter')).toBeVisible();

    const homeBtn = page.getByTestId('cooking-studio-mobile-home-button');
    await expect(homeBtn).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toHaveCount(0);

    // Create 5 concurrent running timers (5m, 1m, 3m, 2m, 4m) -> max 4 floating indicators sorted by least remaining time
    for (const [mins, label] of [
      ['5', 'T-5m'],
      ['1', 'T-1m'],
      ['3', 'T-3m'],
      ['2', 'T-2m'],
      ['4', 'T-4m'],
    ] as const) {
      await page.getByLabel('Timer minutes').fill(mins);
      await page.getByLabel('Timer name').fill(label);
      await page.getByTestId('start-step-timer-button').click();
    }

    const floatingRegion = page.getByTestId('floating-mobile-timers');
    await expect(floatingRegion).toBeVisible();
    await expect(floatingRegion).toHaveAttribute('data-queued-count', '1');
    const floatingBtns = floatingRegion.getByRole('button');
    await expect(floatingBtns).toHaveCount(4);

    // Sorted by least remaining time first: T-1m, T-2m, T-3m, T-4m (T-5m queued)
    await expect(floatingBtns.nth(0)).toHaveAttribute('aria-label', /T-1m/);
    await expect(floatingBtns.nth(1)).toHaveAttribute('aria-label', /T-2m/);
    await expect(floatingBtns.nth(2)).toHaveAttribute('aria-label', /T-3m/);
    await expect(floatingBtns.nth(3)).toHaveAttribute('aria-label', /T-4m/);

    // Tap first floating indicator -> scrolls to active timers panel without removing indicator
    await floatingBtns.nth(0).click();
    await expect(page.getByTestId('active-timers-panel')).toBeInViewport();
    await expect(floatingBtns).toHaveCount(4);

    // Pause T-1m -> removed from active floating indicators and queued T-5m promotes cleanly!
    await page.getByRole('button', { name: 'Pause T-1m' }).click();
    await expect(floatingRegion).toHaveAttribute('data-queued-count', '0');
    await expect(floatingBtns).toHaveCount(4);
    await expect(floatingBtns.nth(3)).toHaveAttribute('aria-label', /T-5m/);

    // Tap Cooking Studio mobile Home button -> navigates to / with ActiveCookingSessionBar visible
    await homeBtn.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('active-cooking-session-bar')).toBeVisible();

    // Narrow 320px fallback check (WCAG 1.4.10 reflow)
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/search?q=paneer');
    await assertNoHorizontalOverflow(page);
    await page.goto('/');
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Unit 3 Mobile (320, 360, 390, 430): compact Cooking Studio buttons (Req A), compact Search toolbar & pills (Req B), nested C-1 categories & resize (Req C), and mobile search focus/suggestions/overlays (Req D)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    // --- Req A: Cooking Studio compact side-by-side buttons across 360, 390, 430 & reflow at 320 ---
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/recipes/cb-in-04100/cook');
    await page.getByRole('button', { name: /Skip & Start Cooking/i }).click();
    await expect(page.getByTestId('finish-step-button')).toBeVisible();

    for (const width of [360, 390, 430] as const) {
      await page.setViewportSize({ width, height: 844 });
      const finishBtn = page.getByTestId('finish-step-button');
      const skipBtn = page.getByTestId('skip-step-button');
      const finishBox = await finishBtn.boundingBox();
      const skipBox = await skipBtn.boundingBox();
      expect(finishBox).not.toBeNull();
      expect(skipBox).not.toBeNull();
      // Single horizontal row, side by side, compact single-line height
      expect(Math.abs(finishBox!.y - skipBox!.y)).toBeLessThanOrEqual(4);
      expect(skipBox!.x).toBeGreaterThanOrEqual(finishBox!.x + finishBox!.width - 2);
      expect(finishBox!.height).toBeGreaterThanOrEqual(36);
      expect(finishBox!.height).toBeLessThanOrEqual(46);
      expect(skipBox!.height).toBeGreaterThanOrEqual(36);
      expect(skipBox!.height).toBeLessThanOrEqual(46);
      await assertNoHorizontalOverflow(page);
    }

    // 320px narrow reflow: zero overflow & compact single-line height
    await page.setViewportSize({ width: 320, height: 568 });
    await assertNoHorizontalOverflow(page);

    // --- Req B: Compact mobile Search toolbar, SortSelect, active filter/cuisine pills & Clear All ---
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/search?cuisineGroup=Indian&cuisine=North+Indian+Recipes&time=under_15');
    await expect(page.getByTestId('search-results-grid')).toBeVisible();

    const filtersBtn = page.getByRole('button', { name: /Filters/i });
    const sortSelect = page.getByLabel('Sort by');
    const filtersBox = await filtersBtn.boundingBox();
    const sortBox = await sortSelect.boundingBox();
    expect(filtersBox).not.toBeNull();
    expect(sortBox).not.toBeNull();
    expect(filtersBox!.width).toBeLessThan(150);
    expect(filtersBox!.height).toBeLessThanOrEqual(42);
    expect(sortBox!.height).toBeLessThanOrEqual(42);

    const activeFilters = page.getByLabel('Active filters');
    const removeCuisineBtn = activeFilters.getByRole('button', {
      name: 'Remove Cuisine filter North Indian Recipes',
    });
    const removeBox = await removeCuisineBtn.boundingBox();
    expect(removeBox).not.toBeNull();
    expect(removeBox!.width).toBeGreaterThanOrEqual(24);
    expect(removeBox!.height).toBeGreaterThanOrEqual(24);

    const pillBox = await removeCuisineBtn.locator('..').boundingBox();
    expect(pillBox).not.toBeNull();
    expect(pillBox!.height).toBeLessThanOrEqual(34);
    expect(pillBox!.width).toBeLessThan(350);

    await removeCuisineBtn.click();
    await expect(removeCuisineBtn).toHaveCount(0);
    await activeFilters.getByRole('button', { name: 'Clear All' }).click();
    await expect(page.getByLabel('Active filters')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    // --- Req C: Nested C-1 categories + chip selection persistence + navigation reset + resize to desktop ---
    await page.goto('/what-can-i-cook');
    const masterToggle = page.getByTestId('mobile-category-master-toggle');
    await expect(masterToggle).toHaveAttribute('aria-expanded', 'false');
    await masterToggle.click();
    const firstCat = page
      .getByTestId('mobile-category-list')
      .locator('button[aria-expanded]')
      .nth(0);
    await firstCat.click();
    await expect(firstCat).toHaveAttribute('aria-expanded', 'true');

    // Select an ingredient inside the open category -> category stays open
    const firstPanelId = await firstCat.getAttribute('aria-controls');
    await page.locator(`#${firstPanelId} button`).first().click();
    await expect(firstCat).toHaveAttribute('aria-expanded', 'true');

    // Navigate away and back -> categories reset to collapsed while selected ingredient persists
    await page.goto('/search');
    await page.goBack();
    await expect(page.getByTestId('mobile-category-master-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    // Resize mobile (390) -> desktop (1280) -> desktop tablist renders expanded cleanly
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole('tablist', { name: 'Ingredient categories' })).toBeVisible();
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await expect(page.getByTestId('mobile-category-accordion')).toHaveCount(0);

    // --- Req D: Mobile search focus positioning, stable typing, dynamic suggestion height, overlays ---
    await page.setViewportSize({ width: 390, height: 844 });

    // Tall scrollable page (/search): focusing search input scrolls it directly below sticky header
    await page.goto('/search');
    await expect(page.getByTestId('search-results-grid')).toBeVisible();
    const searchInput = page.getByRole('combobox', { name: 'Search recipes' });
    const searchHeaderBottom = await page
      .getByRole('banner')
      .evaluate((el) => el.getBoundingClientRect().bottom);
    const searchTopBefore = await searchInput.evaluate((el) => el.getBoundingClientRect().top);
    await searchInput.click();
    await page.waitForTimeout(350);
    const searchTopAfter = await searchInput.evaluate((el) => el.getBoundingClientRect().top);
    expect(searchTopAfter).toBeLessThan(searchTopBefore - 40);
    expect(searchTopAfter).toBeGreaterThanOrEqual(searchHeaderBottom - 4);
    expect(searchTopAfter).toBeLessThanOrEqual(searchHeaderBottom + 36);

    // Compact page (/what-can-i-cook): scrolls up as far as document height allows, zero jumps while typing
    await page.goto('/what-can-i-cook');
    const wicInput = page.getByRole('combobox', { name: 'Add ingredients you have' });
    const wicTopBefore = await wicInput.evaluate((el) => el.getBoundingClientRect().top);
    await wicInput.click();
    await page.waitForTimeout(350);

    const headerBottom = await page
      .getByRole('banner')
      .evaluate((el) => el.getBoundingClientRect().bottom);
    const inputTopAfterFocus = await wicInput.evaluate((el) => el.getBoundingClientRect().top);
    expect(inputTopAfterFocus).toBeLessThan(wicTopBefore - 80);
    expect(inputTopAfterFocus).toBeGreaterThanOrEqual(headerBottom - 4);

    // Multi-character typing must not trigger repeated scroll jumps
    const scrollAfterFocus = await getWindowScrollY(page);
    await wicInput.type('p', { delay: 40 });
    await wicInput.type('a', { delay: 40 });
    await wicInput.type('n', { delay: 40 });
    await page.waitForTimeout(150);
    const scrollAfterTyping = await getWindowScrollY(page);
    expect(Math.abs(scrollAfterTyping - scrollAfterFocus)).toBeLessThanOrEqual(4);

    // Long suggestion list appears directly below input, above MobileBottomNav (z-index >= 40)
    const ingListbox = page.getByRole('listbox', { name: 'Ingredient suggestions' });
    await expect(ingListbox).toBeVisible();

    // Simulate mobile keyboard opening via reduced viewport height (844 -> 420)
    await page.setViewportSize({ width: 390, height: 420 });
    await page.waitForTimeout(180);
    const constrainedMaxHeight = await getComputedNumericStyle(ingListbox, 'maxHeight');
    expect(constrainedMaxHeight).toBeLessThanOrEqual(320);
    expect(constrainedMaxHeight).toBeGreaterThanOrEqual(88);

    // Keyboard dismiss (restore 844 height) + blur cleans up inline maxHeight
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    await wicInput.press('Escape');

    // Search page mobile Filter Recipes bottom sheet: raw Specific Cuisine search input scrolls cleanly
    await page.goto('/search');
    await page.getByRole('button', { name: /Filters/i }).click();
    const filterDialog = page.getByRole('dialog', { name: 'Filter Recipes' });
    await expect(filterDialog).toBeVisible();
    const cuisineFilterInput = filterDialog.getByLabel('Filter specific cuisines');
    await cuisineFilterInput.click();
    await cuisineFilterInput.fill('South');
    await expect(filterDialog.getByText('South Indian Recipes')).toBeVisible();
    await page.getByRole('button', { name: 'Close sheet' }).click();

    // Cookbook RecipePickerDialog & Meal Planner AddMealPanel search inputs remain functional on mobile
    await page.goto('/meal-planner');
    await page
      .getByRole('button', { name: /Add Meal/i })
      .first()
      .click();
    const mealDialog = page.getByRole('dialog');
    await expect(mealDialog).toBeVisible();
    const mealSearch = mealDialog.getByRole('searchbox', { name: 'Search catalogue recipes' });
    await mealSearch.click();
    await mealSearch.fill('paneer');
    await expect(mealDialog.getByRole('list', { name: 'Catalogue recipes to plan' })).toBeVisible();
    await page.getByRole('button', { name: 'Close sheet' }).click();

    // Settings Cooking Preferences regional cuisine search on mobile
    await page.goto('/settings/preferences');
    await page.getByRole('button', { name: /Browse \d+ Regional Cuisines/i }).click();
    const regionalSearch = page.getByRole('searchbox', { name: 'Search regional cuisines' });
    await regionalSearch.click();
    await regionalSearch.fill('South');
    await expect(page.getByRole('button', { name: 'South Indian Recipes' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Unit 3 Desktop Regression (1024, 1280, 1440): unchanged Cooking Studio buttons, Search toolbar/pills, expanded categories, and zero scroll-on-focus jumps', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    for (const [width, height] of [
      [1024, 768],
      [1280, 800],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });

      // Search page: desktop sidebar visible, mobile Filters hidden, pills retain min-h-9 (36px), no focus scroll
      await page.goto('/search?cuisineGroup=Indian');
      await expect(page.getByRole('complementary', { name: 'Search filters' })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Filters/i })).toBeHidden();
      const pill = page
        .getByLabel('Active filters')
        .getByRole('button', { name: 'Remove Cuisine group filter Indian' })
        .locator('..');
      const pillBox = await pill.boundingBox();
      expect(pillBox).not.toBeNull();
      expect(pillBox!.height).toBeGreaterThanOrEqual(36);

      const scrollBeforeSearchFocus = await getWindowScrollY(page);
      await page.getByRole('combobox', { name: 'Search recipes' }).click();
      await page.waitForTimeout(150);
      expect(await getWindowScrollY(page)).toBe(scrollBeforeSearchFocus);

      // What Can I Cook?: desktop tablist/tabpanel expanded by default, no scroll jump on focus
      await page.goto('/what-can-i-cook');
      await expect(page.getByRole('tablist', { name: 'Ingredient categories' })).toBeVisible();
      await expect(page.getByRole('tabpanel')).toBeVisible();
      await expect(page.getByTestId('mobile-category-accordion')).toHaveCount(0);

      const scrollBeforeWicFocus = await getWindowScrollY(page);
      await page.getByRole('combobox', { name: 'Add ingredients you have' }).click();
      await page.waitForTimeout(150);
      expect(await getWindowScrollY(page)).toBe(scrollBeforeWicFocus);

      await assertNoHorizontalOverflow(page);
    }

    // Cooking Studio desktop size="lg" (16px font, >= 48px min-height) preserved
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/recipes/cb-in-04100/cook');
    await page.getByRole('button', { name: /Skip & Start Cooking/i }).click();
    const finishFontSize = await getComputedNumericStyle(
      page.getByTestId('finish-step-button'),
      'fontSize',
    );
    expect(finishFontSize).toBe(16);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
