import { webkit } from '@playwright/test';
import { expect, test, type Page } from './fixtures/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Valid 1x1 terracotta PNG (67 bytes) so real Chromium, WebKit, and Firefox <img> decoders succeed.
const VALID_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const VALID_1X1_PNG = Buffer.from(VALID_1X1_PNG_BASE64, 'base64');

function attachErrorTrackers(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const httpErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('requestfailed', (req) => {
    // Ignore intentionally cancelled requests during fast navigation
    const failure = req.failure()?.errorText ?? 'unknown';
    if (!/ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i.test(failure)) {
      failedRequests.push(`${req.method()} ${req.url()} (${failure})`);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, failedRequests, httpErrors };
}

test.describe('Stage 10 — Cross-Browser Real-IndexedDB, Blob Storage & Network Integrity', () => {
  test('Real IndexedDB Blob custom collection cover persists and decodes across reloads, excludes Blob from JSON backup (S9-D4), and reverts cleanly', async ({
    page: defaultPage,
    browserName,
    baseURL,
  }) => {
    // Playwright's default WebKit context is ephemeral (equivalent to Safari Private Browsing),
    // where WebKit's in-memory IDB backing store blocks Blob persistence. Use a real disk-backed
    // persistent WebKit profile to verify standard Safari IndexedDB Blob persistence & decoding.
    let persistentDir: string | null = null;
    let persistentContext: Awaited<ReturnType<typeof webkit.launchPersistentContext>> | null = null;
    let page = defaultPage;

    if (browserName === 'webkit') {
      persistentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-webkit-idb-'));
      persistentContext = await webkit.launchPersistentContext(persistentDir, {
        baseURL,
        viewport: { width: 1280, height: 800 },
        acceptDownloads: true,
      });
      page = persistentContext.pages()[0] ?? (await persistentContext.newPage());
    }

    try {
      const errors = attachErrorTrackers(page);
      await page.setViewportSize({ width: 1280, height: 800 });

      // 1. Create a collection in My Cookbook with a genuine PNG Blob cover
      await page.goto('/cookbook');
      await page
        .getByRole('button', { name: /Create Collection/i })
        .first()
        .click();
      const createDialog = page.getByRole('dialog');
      await createDialog.getByLabel(/Collection name/i).fill('WebKit Blob Cover Test');
      await createDialog.getByLabel('Upload custom cover image').setInputFiles({
        name: 'cover.png',
        mimeType: 'image/png',
        buffer: VALID_1X1_PNG,
      });

      await expect(
        createDialog.getByRole('button', { name: /Revert to Auto Collage/i }),
      ).toBeVisible();
      await createDialog.getByRole('button', { name: /^Create Collection$/i }).click();
      await expect(createDialog).toBeHidden();

      // 2. Verify custom cover rendered and decoded cleanly before reload
      const customCoverImg = page.getByRole('img', {
        name: 'WebKit Blob Cover Test custom cover',
      });
      await expect(customCoverImg).toBeVisible();
      await expect
        .poll(async () =>
          customCoverImg.evaluate((el) => {
            const img = el as unknown as { complete: boolean; naturalWidth: number };
            return img.complete && img.naturalWidth > 0;
          }),
        )
        .toBe(true);

      // 3. Reload the browser and verify real IndexedDB Blob retrieval + decode (critical for Safari/WebKit)
      await page.reload();
      const reloadedImg = page.getByRole('img', {
        name: 'WebKit Blob Cover Test custom cover',
      });
      await expect(reloadedImg).toBeVisible();
      await expect
        .poll(async () =>
          reloadedImg.evaluate((el) => {
            const img = el as unknown as { complete: boolean; naturalWidth: number };
            return img.complete && img.naturalWidth > 0;
          }),
        )
        .toBe(true);

      // 4. Verify S9-D4 JSON backup export excludes binary Blob cleanly while preserving collection
      await page.goto('/settings/data');
      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: /Export JSON Backup/i }).click();
      const download = await downloadPromise;
      const downloadPath = await download.path();
      expect(downloadPath).not.toBeNull();
      const exported = JSON.parse(fs.readFileSync(downloadPath!, 'utf8')) as {
        excludedCustomCoverCount: number;
        data: {
          collections: Array<{
            name: string;
            coverType: string;
            customCover: unknown;
            customCoverExcluded?: boolean;
          }>;
        };
      };
      expect(exported.excludedCustomCoverCount).toBe(1);
      const exportedCol = exported.data.collections.find(
        (c) => c.name === 'WebKit Blob Cover Test',
      );
      expect(exportedCol).toBeDefined();
      expect(exportedCol?.coverType).toBe('auto');
      expect(exportedCol?.customCover).toBeNull();
      expect(exportedCol?.customCoverExcluded).toBe(true);

      // 5. Open Collection Detail, reject an invalid >5MB file non-destructively, then Revert to Auto Collage
      await page.goto('/cookbook');
      await page.getByRole('link', { name: /WebKit Blob Cover Test/i }).click();
      await expect(page).toHaveURL(/\/cookbook\/collections\//);
      await page.getByRole('button', { name: /Edit & Cover/i }).click();
      const editDialog = page.getByRole('dialog');

      // Reject oversized file (>5 MB) without corrupting existing cover
      await editDialog.getByLabel('Upload custom cover image').setInputFiles({
        name: 'oversize.png',
        mimeType: 'image/png',
        buffer: Buffer.alloc(5 * 1024 * 1024 + 64, 1),
      });
      await expect(editDialog.getByText(/Image is too large/i)).toBeVisible();

      // Revert to Auto Collage and verify persistence after reload
      await editDialog.getByRole('button', { name: /Revert to Auto Collage/i }).click();
      await editDialog.getByRole('button', { name: /Save Changes/i }).click();
      await expect(editDialog).toBeHidden();

      await page.reload();
      await expect(
        page.getByRole('img', { name: /WebKit Blob Cover Test collection cover illustration/i }),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');

      expect(errors.consoleErrors).toEqual([]);
      expect(errors.pageErrors).toEqual([]);
      expect(errors.failedRequests).toEqual([]);
      expect(errors.httpErrors).toEqual([]);
    } finally {
      if (persistentContext) {
        await persistentContext.close();
      }
      if (persistentDir) {
        fs.rmSync(persistentDir, { recursive: true, force: true });
      }
    }
  });

  test('Real IndexedDB Recently Deleted & Restore survive reload, and all core routes load with zero failed network requests', async ({
    page,
  }) => {
    const errors = attachErrorTrackers(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Save then remove a favourite on Recipe Details -> verify Recently Deleted persists across reload
    await page.goto('/recipes/cb-in-04100');
    await expect(
      page.getByRole('heading', { name: /Coffee Recipe With Instant Coffee Powder/i, level: 1 }),
    ).toBeVisible();
    const saveBtn = page.getByRole('button', { name: /Save .+ to favourites/i }).first();
    await saveBtn.click();
    const removeBtn = page.getByRole('button', { name: /Remove .+ from favourites/i }).first();
    await expect(removeBtn).toBeVisible();
    await removeBtn.click();
    await expect(saveBtn).toBeVisible();

    await page.goto('/settings/data');
    const deletedList = page.getByRole('list', { name: 'Recently deleted items' });
    await expect(deletedList).toBeVisible();
    await page.reload();
    await expect(page.getByRole('list', { name: 'Recently deleted items' })).toBeVisible();
    await page.getByRole('button', { name: 'Restore' }).first().click();
    await expect(page.getByText('Recently Deleted is empty.')).toBeVisible();

    // Verify restored favourite persists on My Cookbook after reload
    await page.goto('/cookbook?tab=favourites');
    await expect(page.getByText(/Coffee Recipe With Instant Coffee Powder/i).first()).toBeVisible();

    // Sweep every major route to confirm zero 4xx/5xx, zero failed requests, and zero console/page errors
    const coreRoutes = [
      '/',
      '/search?q=paneer',
      '/what-can-i-cook',
      '/meal-planner',
      '/cookbook',
      '/shopping-list',
      '/settings',
      '/settings/preferences',
      '/settings/allergies',
      '/settings/notifications',
      '/settings/about',
    ];
    for (const route of coreRoutes) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
      await page.waitForLoadState('networkidle');
    }

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  });
});
