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

    // Featured Collections: all 6 of 6 collections now render local WebP illustrations with AI badges (food-054 Snacks, food-074 Continental Table, food-090 Desserts)
    const snacksCollectionImg = page
      .locator('#featured-collections img[data-illustration-asset="food-054"]')
      .first();
    await snacksCollectionImg.scrollIntoViewIfNeeded();
    await expect(snacksCollectionImg).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(snacksCollectionImg)).toBeGreaterThan(0);

    const continentalCollectionImg = page
      .locator('#featured-collections img[data-illustration-asset="food-074"]')
      .first();
    await continentalCollectionImg.scrollIntoViewIfNeeded();
    await expect(continentalCollectionImg).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(continentalCollectionImg)).toBeGreaterThan(0);

    const dessertsCollectionImg = page
      .locator('#featured-collections img[data-illustration-asset="food-090"]')
      .first();
    await dessertsCollectionImg.scrollIntoViewIfNeeded();
    await expect(dessertsCollectionImg).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(dessertsCollectionImg)).toBeGreaterThan(0);

    await expect(
      page.locator('#featured-collections').getByTestId('ai-illustration-disclosure'),
    ).toHaveCount(6);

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

    // 5. Mobile (390x844) — Batch 03..06 assets render with expanded AI disclosure, while pending food-084 falls back to SVG + coming-soon note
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

    // Batch 06 assets: food-072 (Broth/Shorba), food-074 (Spaghetti Aglio Olio), food-081 (Pizza), food-083 (Muffins)
    await page.goto('/recipes/cb-in-00080');
    const brothHero = page.locator('img[data-illustration-asset="food-072"]').first();
    await expect(brothHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(brothHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00226');
    await expect(page.getByRole('heading', { name: /Spaghetti Aglio Olio/i })).toBeVisible();
    const spaghettiHero = page.locator('img[data-illustration-asset="food-074"]').first();
    await expect(spaghettiHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(spaghettiHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );
    await expect(page.locator('#overview').getByTestId('missing-illustration-message')).toHaveCount(
      0,
    );

    await page.goto('/recipes/cb-in-00178');
    const pizzaHero = page.locator('img[data-illustration-asset="food-081"]').first();
    await expect(pizzaHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(pizzaHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00639');
    const muffinsHero = page.locator('img[data-illustration-asset="food-083"]').first();
    await expect(muffinsHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(muffinsHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    // Batch 07 assets: food-084 (Artisan Bread), food-090 (Indian Kheer), food-095 (Gulab Jamun)
    await page.goto('/recipes/cb-in-00087');
    const breadHero = page.locator('img[data-illustration-asset="food-084"]').first();
    await expect(breadHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(breadHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );
    await expect(page.locator('#overview').getByTestId('missing-illustration-message')).toHaveCount(
      0,
    );

    await page.goto('/recipes/cb-in-00400');
    const kheerHero = page.locator('img[data-illustration-asset="food-090"]').first();
    await expect(kheerHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(kheerHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    await page.goto('/recipes/cb-in-00173');
    const gulabJamunHero = page.locator('img[data-illustration-asset="food-095"]').first();
    await expect(gulabJamunHero).toBeVisible();
    await expect.poll(async () => getLoadedImageWidth(gulabJamunHero)).toBeGreaterThan(0);
    await expect(page.locator('#overview').getByTestId('ai-illustration-disclosure')).toContainText(
      'About this image:',
    );

    // Batch 08 final assets (101/101 complete): food-096 (Ice Cream), food-097 (Kulfi),
    // food-098 (Masala Chai), food-099 (Lassi), food-100 (Citrus Coolers), food-101 (Cappuccino Coffee)
    for (const [recipeId, assetId] of [
      ['cb-in-00034', 'food-096'],
      ['cb-in-00609', 'food-097'],
      ['cb-in-03658', 'food-098'],
      ['cb-in-00026', 'food-099'],
      ['cb-in-00411', 'food-100'],
      ['cb-in-00429', 'food-101'],
    ] as const) {
      await page.goto(`/recipes/${recipeId}`);
      const hero = page.locator(`img[data-illustration-asset="${assetId}"]`).first();
      await expect(hero).toBeVisible();
      await expect.poll(async () => getLoadedImageWidth(hero)).toBeGreaterThan(0);
      await expect(
        page.locator('#overview').getByTestId('ai-illustration-disclosure'),
      ).toContainText('About this image:');
      await expect(
        page.locator('#overview').getByTestId('missing-illustration-message'),
      ).toHaveCount(0);
    }

    expect(externalImageRequests).toEqual([]);
    expect(failedImageResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
