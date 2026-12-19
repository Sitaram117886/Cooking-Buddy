import { expect, test } from '@playwright/test';

test.describe('Stage 1 Foundation smoke checks', () => {
  test('loads Explore directly without console or page errors and navigates primary routes', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Cooking Buddy' })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', {
        name: 'What Can I Cook?',
      })
      .click();
    await expect(page).toHaveURL(/\/what-can-i-cook$/);
    await expect(page.getByRole('heading', { name: 'What Can I Cook?' })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', {
        name: 'Shopping List',
      })
      .click();
    await expect(page).toHaveURL(/\/shopping-list$/);
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create List/i }).first()).toBeVisible();

    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

    await page.goto('/non-existent-route');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
