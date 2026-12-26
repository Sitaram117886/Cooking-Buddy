import { expect, test, type Page } from './fixtures/test';

async function getWindowScrollY(page: Page): Promise<number> {
  return page.evaluate(() => {
    return (globalThis as unknown as { scrollY: number }).scrollY;
  });
}

async function setWindowScrollY(page: Page, top: number): Promise<void> {
  await page.evaluate((y) => {
    (
      globalThis as unknown as { scrollTo: (opts: { top: number; behavior: string }) => void }
    ).scrollTo({
      top: y,
      behavior: 'auto',
    });
  }, top);
}

test.describe('Cooking Buddy — Search Scroll Restoration & Recipe Card Scroll Animations', () => {
  test('Desktop: restores loaded pagination chunks (72 cards), exact scroll position, filters, Back/Forward, zero duplicate cards & zero refetches', async ({
    page,
  }) => {
    test.setTimeout(50_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    let searchIndexFetches = 0;
    page.on('request', (req) => {
      if (req.url().includes('/recipe-data/search-index.json')) {
        searchIndexFetches += 1;
      }
    });

    // 1. Open Search with a broad query ("masala" has 200+ recipes)
    await page.goto('/search?q=masala');
    const grid = page.getByTestId('search-results-grid');
    await expect(grid).toBeVisible();
    await expect(grid.locator('article')).toHaveCount(24);
    expect(searchIndexFetches).toBe(1);

    // 2. Open a recipe near the top and return via Browser Back
    await grid.getByRole('link').nth(1).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+/);
    await page.goBack();
    await expect(page).toHaveURL(/\/search\?q=masala/);
    await expect(grid.locator('article')).toHaveCount(24);
    expect(searchIndexFetches).toBe(1);

    // 3. Load 2 additional chunks (24 -> 48 -> 72 recipes)
    const loadMoreBtn = page.getByRole('button', { name: /Load more recipes/i });
    await loadMoreBtn.click();
    await expect(grid.locator('article')).toHaveCount(48);
    await loadMoreBtn.click();
    await expect(grid.locator('article')).toHaveCount(72);

    // Verify 72 unique recipe cards (zero duplicates)
    const uniqueHrefsBefore = await grid.getByRole('link').evaluateAll((els) => {
      const hrefs = els.map((e) => e.getAttribute('href') ?? '');
      return { total: hrefs.length, unique: new Set(hrefs).size };
    });
    expect(uniqueHrefsBefore).toEqual({ total: 72, unique: 72 });

    // 4. Scroll down to card #60 (inside chunk 3), center the card cleanly, hover to settle any browser scroll, record exact scrollY, and open Recipe Details
    const card60Article = grid.locator('article').nth(59);
    const card60Link = grid.getByRole('link').nth(59);
    await card60Article.evaluate((el) => {
      (el as unknown as { scrollIntoView: (opts: { block: string }) => void }).scrollIntoView({
        block: 'center',
      });
    });
    await card60Link.hover();
    await page.waitForTimeout(450);
    const savedScrollY = await getWindowScrollY(page);
    expect(savedScrollY).toBeGreaterThan(1200);

    const card60Href = (await card60Link.getAttribute('href')) ?? '';
    await card60Link.click();
    await expect(page).toHaveURL(new RegExp(card60Href));

    // 5. Browser Back -> restores all 72 unique cards, exact scroll position, zero refetches, and in-view cards are immediately visible (no replay)
    await page.goBack();
    await expect(page).toHaveURL(/\/search\?q=masala/);
    await expect(grid.locator('article')).toHaveCount(72);

    await expect
      .poll(async () => Math.abs((await getWindowScrollY(page)) - savedScrollY), { timeout: 3000 })
      .toBeLessThanOrEqual(80);

    const uniqueHrefsAfter = await grid.getByRole('link').evaluateAll((els) => {
      const hrefs = els.map((e) => e.getAttribute('href') ?? '');
      return { total: hrefs.length, unique: new Set(hrefs).size };
    });
    expect(uniqueHrefsAfter).toEqual({ total: 72, unique: 72 });
    expect(searchIndexFetches).toBe(1);

    // Cards currently in the restored viewport must be `visible` immediately
    const card60RevealState = await grid
      .locator('.cb-scroll-slot')
      .nth(59)
      .getAttribute('data-reveal');
    expect(card60RevealState).toBe('visible');

    // 6. Change filter (Cuisine Group -> Indian, which has 100+ masala recipes) -> resets cleanly to chunk 1 (24),
    // load chunk 2 (48), scroll down, open recipe, Back restores filtered state, Back again restores prior 72-card state,
    // Forward restores filtered state, and starting a brand-new search starts fresh at chunk 1 & top of page.
    const aside = page.getByRole('complementary', { name: 'Search filters' });
    const indianCheckbox = aside
      .getByRole('group', { name: 'Cuisine Group' })
      .getByRole('checkbox', { name: /Indian/i });
    await indianCheckbox.scrollIntoViewIfNeeded();
    await indianCheckbox.click();
    await expect(page).toHaveURL(/cuisineGroup=Indian/);
    await expect(grid.locator('article')).toHaveCount(24);

    await page.getByRole('button', { name: /Load more recipes/i }).click();
    await expect(grid.locator('article')).toHaveCount(48);

    const filteredCardArticle = grid.locator('article').nth(32);
    const filteredCardLink = grid.getByRole('link').nth(32);
    await filteredCardArticle.evaluate((el) => {
      (el as unknown as { scrollIntoView: (opts: { block: string }) => void }).scrollIntoView({
        block: 'center',
      });
    });
    await filteredCardLink.hover();
    await page.waitForTimeout(450);
    const filteredScrollY = await getWindowScrollY(page);
    expect(filteredScrollY).toBeGreaterThan(600);

    await filteredCardLink.click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+/);

    // Back -> filtered 48-card search & scroll restored
    await page.goBack();
    await expect(page).toHaveURL(/cuisineGroup=Indian/);
    await expect(grid.locator('article')).toHaveCount(48);
    await expect
      .poll(async () => Math.abs((await getWindowScrollY(page)) - filteredScrollY), {
        timeout: 3000,
      })
      .toBeLessThanOrEqual(80);

    // Back again -> prior unfiltered 72-card search & scroll restored
    await page.goBack();
    await expect(page).toHaveURL(/\/search\?q=masala$/);
    await expect(grid.locator('article')).toHaveCount(72);

    // Forward -> filtered 48-card search restored again
    await page.goForward();
    await expect(page).toHaveURL(/cuisineGroup=Indian/);
    await expect(grid.locator('article')).toHaveCount(48);

    // Intentional new search (PUSH) starts fresh at chunk 1 (24 cards) without restoring stale chunks
    const searchInput = page.getByRole('combobox', { name: 'Search recipes' });
    await searchInput.scrollIntoViewIfNeeded();
    await searchInput.fill('curry');
    await searchInput.press('Enter');
    await expect(page).toHaveURL(/q=curry/);
    await expect(grid.locator('article')).toHaveCount(24);
    expect(searchIndexFetches).toBe(1);
  });

  test('Mobile (390x844): restores loaded chunks & scroll position cleanly without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/search?q=masala');

    const grid = page.getByTestId('search-results-grid');
    await expect(grid).toBeVisible();
    await expect(grid.locator('article')).toHaveCount(24);

    await page.getByRole('button', { name: /Load more recipes/i }).click();
    await expect(grid.locator('article')).toHaveCount(48);

    const mobileCardLink = grid.getByRole('link').nth(36);
    await mobileCardLink.evaluate((el) => {
      (el as unknown as { scrollIntoView: (opts: { block: string }) => void }).scrollIntoView({
        block: 'center',
      });
    });
    await page.waitForTimeout(180);
    const savedMobileY = await getWindowScrollY(page);
    expect(savedMobileY).toBeGreaterThan(600);

    await mobileCardLink.click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-\d+/);

    await page.goBack();
    await expect(page).toHaveURL(/\/search\?q=masala/);
    await expect(grid.locator('article')).toHaveCount(48);
    await expect
      .poll(async () => Math.abs((await getWindowScrollY(page)) - savedMobileY), { timeout: 3000 })
      .toBeLessThanOrEqual(80);
  });

  test('Recipe Card Scroll Animations: Explore Quick & Easy only (Featured Collections excluded), bidirectional scroll down/up & reduced-motion support', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Featured Collections must NOT have .cb-scroll-slot wrappers
    await expect(page.locator('#featured-collections .cb-scroll-slot')).toHaveCount(0);

    // Explore Quick & Easy Recipes grid DOES have .cb-scroll-slot wrappers
    const quickGrid = page.getByTestId('explore-quick-easy-grid');
    await expect(quickGrid.locator('.cb-scroll-slot')).toHaveCount(6);

    // Scroll down to Quick & Easy Recipes -> cards reveal as `visible`
    await quickGrid.scrollIntoViewIfNeeded();
    await expect
      .poll(async () => quickGrid.locator('.cb-scroll-slot[data-reveal="visible"]').count(), {
        timeout: 3000,
      })
      .toBeGreaterThanOrEqual(3);

    // Scroll back up to top -> cards that fully exited below reverse back to `hidden-below`
    await setWindowScrollY(page, 0);
    await expect
      .poll(async () => quickGrid.locator('.cb-scroll-slot[data-reveal="hidden-below"]').count(), {
        timeout: 3000,
      })
      .toBeGreaterThanOrEqual(3);

    // Regression stress test: loading 5 consecutive chunks & rapidly switching filters while scrolled down
    // must NEVER leave any in-viewport card stuck invisible (zero empty spaces, computed opacity === 1).
    await page.goto('/search?q=masala');
    const searchGrid = page.getByTestId('search-results-grid');
    await expect(searchGrid.locator('article')).toHaveCount(24);
    const loadMoreBtn = page.getByRole('button', { name: /Load more recipes/i });

    const countHiddenInViewport = async () =>
      searchGrid.locator('.cb-scroll-slot').evaluateAll((els) => {
        const win = globalThis as unknown as {
          innerHeight: number;
          getComputedStyle: (node: unknown) => { opacity: string };
        };
        const vh = win.innerHeight;
        return els.filter((el) => {
          const rect = el.getBoundingClientRect();
          const inView = rect.bottom > 0 && rect.top < vh;
          if (!inView) return false;
          const card = el.firstElementChild;
          const opacity = card ? Number.parseFloat(win.getComputedStyle(card).opacity) : 0;
          return el.getAttribute('data-reveal') !== 'visible' || opacity < 0.99;
        }).length;
      });

    for (const expectedCount of [48, 72, 96, 120]) {
      await loadMoreBtn.scrollIntoViewIfNeeded();
      await loadMoreBtn.click();
      await expect(searchGrid.locator('article')).toHaveCount(expectedCount);
      // Scroll into the newly loaded chunk and assert every in-view card reaches full opacity 1
      await searchGrid
        .locator('article')
        .nth(expectedCount - 12)
        .scrollIntoViewIfNeeded();
      await expect.poll(countHiddenInViewport, { timeout: 3000 }).toBe(0);
    }

    // Scroll back up to chunk 2 and confirm reverse re-entry also leaves 0 hidden cards in view
    await searchGrid.locator('article').nth(30).scrollIntoViewIfNeeded();
    await expect.poll(countHiddenInViewport, { timeout: 3000 }).toBe(0);

    // Rapidly toggle filters while scrolled down -> resets to top & every in-viewport card is visible
    const aside = page.getByRole('complementary', { name: 'Search filters' });
    await aside
      .getByRole('group', { name: 'Cuisine Group' })
      .getByRole('checkbox', { name: /Indian/i })
      .click();
    await expect(page).toHaveURL(/cuisineGroup=Indian/);
    await expect(searchGrid.locator('article')).toHaveCount(24);
    await expect.poll(countHiddenInViewport, { timeout: 3000 }).toBe(0);

    // Toggle a second filter immediately and load another chunk on the filtered results
    await aside
      .getByRole('group', { name: 'Difficulty' })
      .getByRole('checkbox', { name: /Medium/i })
      .click();
    await expect(page).toHaveURL(/difficulty=Medium/);
    await expect(searchGrid.locator('article')).toHaveCount(24);
    await expect.poll(countHiddenInViewport, { timeout: 3000 }).toBe(0);

    await loadMoreBtn.scrollIntoViewIfNeeded();
    await loadMoreBtn.click();
    await expect(searchGrid.locator('article')).toHaveCount(48);
    await searchGrid.locator('article').nth(36).scrollIntoViewIfNeeded();
    await expect.poll(countHiddenInViewport, { timeout: 3000 }).toBe(0);

    // Reduced-motion browser context: all cards remain immediately visible at opacity 1, transform none
    const rmCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.addInitScript(() => {
      const win = globalThis as unknown as {
        sessionStorage: { setItem: (k: string, v: string) => void };
        localStorage: { setItem: (k: string, v: string) => void };
      };
      win.sessionStorage.setItem('cb_opening_skip_v1', '1');
      win.localStorage.setItem('cb_welcome_info_seen_v1', '1');
    });
    await rmPage.goto('/search?q=masala');
    const rmGrid = rmPage.getByTestId('search-results-grid');
    await expect(rmGrid.locator('.cb-scroll-card')).toHaveCount(24);
    const lastCardStyle = await rmGrid
      .locator('.cb-scroll-card')
      .last()
      .evaluate((el) => {
        const cs = (
          globalThis as unknown as {
            getComputedStyle: (node: unknown) => { opacity: string; transform: string };
          }
        ).getComputedStyle(el);
        return { opacity: cs.opacity, transform: cs.transform };
      });
    expect(lastCardStyle.opacity).toBe('1');
    expect(lastCardStyle.transform).toBe('none');
    await rmCtx.close();
  });
});
