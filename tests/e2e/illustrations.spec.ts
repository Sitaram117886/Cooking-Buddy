import { expect, test, type Locator } from './fixtures/test';

interface BrowserImageElement {
  readonly complete: boolean;
  readonly naturalWidth: number;
}

async function getLoadedImageWidth(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    const imgEl = el as unknown as BrowserImageElement;
    return imgEl.complete ? imgEl.naturalWidth : 0;
  });
}

test.describe('Hand-Drawn Recipe Illustrations — Local Delivery, Consistency & Fallbacks', () => {
  test('Explore, Search, and Recipe Details load local WebP illustrations with zero broken or external image requests across desktop, tablet, and mobile', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const externalImageRequests: string[] = [];
    const failedImageResponses: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      if (req.resourceType() === 'image') {
        const url = new URL(req.url());
        if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
          externalImageRequests.push(req.url());
        }
      }
    });
    page.on('response', (res) => {
      if (res.request().resourceType() === 'image' && res.status() >= 400) {
        failedImageResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Desktop (1280x800) — Explore page renders approved local WebP illustrations
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Featured Collections' })).toBeVisible();

    const exploreImgs = page.locator('img[data-illustration-asset]');
    await expect(exploreImgs.first()).toBeVisible();
    const exploreImgCount = await exploreImgs.count();
    expect(exploreImgCount).toBeGreaterThanOrEqual(5);

    // Featured Collections: Snacks & Appetizers now renders newly integrated food-054 with AI badge
    const snacksCollectionImg = page
      .locator('#featured-collections img[data-illustration-asset="food-054"]')
      .first();
    await snacksCollectionImg.scrollIntoViewIfNeeded();
    await expect(snacksCollectionImg).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(snacksCollectionImg)).toBeGreaterThan(0);
    await expect(
      page.locator('#featured-collections').getByTestId('ai-illustration-disclosure'),
    ).toHaveCount(4);

    for (let i = 0; i < exploreImgCount; i += 1) {
      const img = exploreImgs.nth(i);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(async () => getLoadedImageWidth(img)).toBeGreaterThan(0);
    }

    // 2. Search page — Indian recipe mapped to approved food-001 renders local illustration
    await page.goto('/search?q=Sweet+Potato+Dal');
    const dalCardLink = page.getByRole('link', { name: /Sweet Potato Dal Recipe/i }).first();
    await expect(dalCardLink).toBeVisible();
    const dalCardImg = page.locator('img[data-illustration-asset="food-001"]').first();
    await expect(dalCardImg).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(dalCardImg)).toBeGreaterThan(0);

    // 3. Recipe Details — same recipe (cb-in-00396) displays identical food-001 hero at 4:3
    await dalCardLink.click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00396/);
    const heroImg = page.locator('img[data-illustration-asset="food-001"]').first();
    await expect(heroImg).toBeVisible();
    await expect(heroImg).toHaveAttribute('loading', 'eager');
    await expect.poll(async () => getLoadedImageWidth(heroImg)).toBeGreaterThan(0);

    // 4. Tablet (768x1024) — Paneer Gravy recipe (cb-in-00065 -> food-002) & newly integrated Rajma (cb-in-00341 -> food-010)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/recipes/cb-in-00065');
    const paneerHero = page.locator('img[data-illustration-asset="food-002"]').first();
    await expect(paneerHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(paneerHero)).toBeGreaterThan(0);

    await page.goto('/recipes/cb-in-00341');
    const rajmaHero = page.locator('img[data-illustration-asset="food-010"]').first();
    await expect(rajmaHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(rajmaHero)).toBeGreaterThan(0);

    await page.goto('/recipes/cb-in-00200');
    const bainganHero = page.locator('img[data-illustration-asset="food-022"]').first();
    await expect(bainganHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(bainganHero)).toBeGreaterThan(0);

    await page.goto('/recipes/cb-in-01397');
    const lemonRiceHero = page.locator('img[data-illustration-asset="food-035"]').first();
    await expect(lemonRiceHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(lemonRiceHero)).toBeGreaterThan(0);

    // 5. Mobile (390x844) — Batch 03 (food-047), Batch 04 (food-048, food-054, food-059), and Batch 05 (food-060, food-065, food-071) render with expanded AI disclosure, while pending food-074 falls back to SVG + coming-soon note
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/recipes/cb-in-01509');
    const pohaHero = page.locator('img[data-illustration-asset="food-047"]').first();
    await expect(pohaHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(pohaHero)).toBeGreaterThan(0);

    await page.goto('/recipes/cb-in-00133');
    const parathaHero = page.locator('img[data-illustration-asset="food-048"]').first();
    await expect(parathaHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(parathaHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00037');
    const samosaHero = page.locator('img[data-illustration-asset="food-054"]').first();
    await expect(samosaHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(samosaHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00147');
    const chipsHero = page.locator('img[data-illustration-asset="food-059"]').first();
    await expect(chipsHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(chipsHero)).toBeGreaterThan(0);

    await page.goto('/recipes/cb-in-00393');
    const coconutChutneyHero = page.locator('img[data-illustration-asset="food-060"]').first();
    await expect(coconutChutneyHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(coconutChutneyHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00730');
    const pickleHero = page.locator('img[data-illustration-asset="food-065"]').first();
    await expect(pickleHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(pickleHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00583');
    const gardenSaladHero = page.locator('img[data-illustration-asset="food-071"]').first();
    await expect(gardenSaladHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(gardenSaladHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00226');
    await expect(page.getByRole('heading', { name: /Spaghetti Aglio Olio/i })).toBeVisible();
    const overviewSection = page.locator('#overview');
    await expect(overviewSection.locator('svg[role="img"]')).toBeVisible();
    await expect(overviewSection.getByTestId('missing-illustration-message')).toBeVisible();
    await expect(overviewSection.getByTestId('ai-illustration-disclosure')).toHaveCount(0);

    expect(externalImageRequests).toEqual([]);
    expect(failedImageResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
