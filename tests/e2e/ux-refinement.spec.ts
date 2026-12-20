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

    // UX-D1: Official tagline directly below Cooking Buddy heading; no duplicate header tagline; no old copy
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

    // UX-D1: Tagline visually hidden on mobile; search bar at top
    await expect(page.getByTestId('explore-hero-tagline')).toBeHidden();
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

    // Mobile Ingredients: all categories collapsed by default & independently toggleable + 2-col results + Details sheet
    await page.goto('/what-can-i-cook');
    const mobileAccordion = page.getByTestId('mobile-category-accordion');
    await expect(mobileAccordion).toBeVisible();
    const catButtons = mobileAccordion.locator('button[aria-expanded]');
    expect(await catButtons.count()).toBeGreaterThanOrEqual(2);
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
});
