import { expect, test } from '@playwright/test';

test.describe('Stage 3 Responsive Application Shell', () => {
  test('Desktop (1440x900): shows horizontal top nav, Profile icon, keyboard focus, and all five destinations', async ({
    browserName,
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const desktopNav = page.getByRole('navigation', { name: 'Primary navigation' });
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(desktopNav).toBeVisible();
    await expect(mobileNav).toBeHidden();

    // Exactly five primary destinations, no Home tab
    await expect(desktopNav.getByRole('link')).toHaveCount(5);
    await expect(desktopNav.getByRole('link', { name: /^Home$/i })).toHaveCount(0);

    // Navigate all primary routes and check active aria-current
    for (const [label, urlPattern] of [
      ['What Can I Cook?', /\/what-can-i-cook$/],
      ['Meal Planner', /\/meal-planner$/],
      ['My Cookbook', /\/cookbook$/],
      ['Shopping List', /\/shopping-list$/],
      ['Explore', /\/$/],
    ] as const) {
      const link = desktopNav.getByRole('link', { name: label });
      await link.click();
      await expect(page).toHaveURL(urlPattern);
      await expect(link).toHaveAttribute('aria-current', 'page');
    }

    // Shopping List renders independent local-first overview
    await desktopNav.getByRole('link', { name: 'Shopping List' }).click();
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create List/i }).first()).toBeVisible();

    // Profile icon at top-right opens Settings
    const profileLink = page.getByRole('link', { name: 'Profile and Settings' });
    await expect(profileLink).toBeVisible();
    await profileLink.click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(profileLink).toHaveAttribute('aria-current', 'page');

    // Keyboard focus check (macOS WebKit focuses links via Alt+Tab by default)
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    await expect(page.locator(':focus')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile (390x844): shows fixed bottom nav with >=44px touch targets, Profile icon, and navigates all routes', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const desktopNav = page.getByRole('navigation', { name: 'Primary navigation' });
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(desktopNav).toBeHidden();
    await expect(mobileNav).toBeVisible();

    // Verify 5 links and >=44px height touch targets
    const mobileLinks = mobileNav.getByRole('link');
    await expect(mobileLinks).toHaveCount(5);
    const linkCount = await mobileLinks.count();
    for (let i = 0; i < linkCount; i++) {
      const box = await mobileLinks.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }

    // Profile button at top-right meets >=44x44px touch target and opens Settings
    const profileLink = page.getByRole('link', { name: 'Profile and Settings' });
    await expect(profileLink).toBeVisible();
    const profileBox = await profileLink.boundingBox();
    expect(profileBox).not.toBeNull();
    expect(profileBox!.height).toBeGreaterThanOrEqual(44);
    expect(profileBox!.width).toBeGreaterThanOrEqual(44);

    // Navigate via mobile fixed bottom nav
    await mobileNav.getByRole('link', { name: 'Meal Planner' }).click();
    await expect(page).toHaveURL(/\/meal-planner$/);
    await expect(mobileNav.getByRole('link', { name: 'Meal Planner' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await mobileNav.getByRole('link', { name: 'Shopping List' }).click();
    await expect(page).toHaveURL(/\/shopping-list$/);
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create List/i }).first()).toBeVisible();

    await profileLink.click();
    await expect(page).toHaveURL(/\/settings$/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024): shows horizontal top nav with all five destinations and zero horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');

    const desktopNav = page.getByRole('navigation', { name: 'Primary navigation' });
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(desktopNav).toBeVisible();
    await expect(mobileNav).toBeHidden();

    // All five destinations remain intact, visible, and within the 768px viewport bounds
    const expectedLabels = [
      'Explore',
      'What Can I Cook?',
      'Meal Planner',
      'My Cookbook',
      'Shopping List',
    ];
    await expect(desktopNav.getByRole('link')).toHaveCount(5);

    for (const label of expectedLabels) {
      const link = desktopNav.getByRole('link', { name: label });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(768);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    const profileLink = page.getByRole('link', { name: 'Profile and Settings' });
    await expect(profileLink).toBeVisible();
    const profileBox = await profileLink.boundingBox();
    expect(profileBox).not.toBeNull();
    expect(profileBox!.x + profileBox!.width).toBeLessThanOrEqual(768);

    const headerBox = await page.locator('header').first().boundingBox();
    expect(headerBox).not.toBeNull();
    expect(headerBox!.width).toBeLessThanOrEqual(768);

    // Confirm no horizontal overflow at exact 640px breakpoint either
    await page.setViewportSize({ width: 640, height: 800 });
    for (const label of expectedLabels) {
      const link = desktopNav.getByRole('link', { name: label });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(640);
    }

    // Navigate via tablet nav
    await desktopNav.getByRole('link', { name: 'What Can I Cook?' }).click();
    await expect(page).toHaveURL(/\/what-can-i-cook$/);
    await expect(desktopNav.getByRole('link', { name: 'What Can I Cook?' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
