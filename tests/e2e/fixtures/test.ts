import { expect, test as base } from '@playwright/test';

/**
 * Shared Playwright test fixture for existing feature, accessibility, and performance suites.
 * Pre-seeds the opt-out `cb_opening_skip_v1` sessionStorage key and `cb_welcome_info_seen_v1`
 * localStorage key so tests asserting immediate homepage interaction, cold-load targets, or
 * axe-core audits bypass the 6-second intro and first-visit welcome modal without any
 * test-environment detection in production code.
 */
export const test = base.extend({
  page: async ({ page }, providePage) => {
    await page.addInitScript(() => {
      try {
        const win = globalThis as unknown as {
          sessionStorage: { setItem: (key: string, value: string) => void };
          localStorage: { setItem: (key: string, value: string) => void };
        };
        win.sessionStorage.setItem('cb_opening_skip_v1', '1');
        win.localStorage.setItem('cb_welcome_info_seen_v1', '1');
      } catch {
        // Ignore restricted contexts
      }
    });
    await providePage(page);
  },
});

export { expect };
export type { Locator, Page } from '@playwright/test';
