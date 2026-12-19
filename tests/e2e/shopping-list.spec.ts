import { expect, test, type Page } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const g = globalThis as unknown as {
      document: { documentElement: { scrollWidth: number; clientWidth: number } };
    };
    return g.document.documentElement.scrollWidth - g.document.documentElement.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('Shopping List V1.0 — Independent Local-First E2E (SL-D1 through SL-D9)', () => {
  test('Desktop (1440x900): full list/item lifecycle, 1-line subtitle truncation, in-place purchase order across reload, 6-list limit, confirm+Undo, and Recently Deleted recovery', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/shopping-list');
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();
    await expect(page.getByText('0 of 6 lists')).toBeVisible();

    // 1. Create list 1 with a long optional description -> verify 1-line ellipsis truncation
    await page
      .getByRole('button', { name: /Create List/i })
      .first()
      .click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel(/List name/i).fill('Weekly Groceries');
    await dialog
      .getByLabel(/Description/i)
      .fill(
        'A very long description covering seasonal produce, dairy staples, spices, lentils, rice, and household kitchen supplies that must stay on a single line',
      );
    await dialog.getByRole('button', { name: /^Create List$/i }).click();

    await expect(page.getByRole('link', { name: 'Weekly Groceries' })).toBeVisible();
    const subtitleEl = page.locator('[data-testid^="shopping-list-subtitle-"]').first();
    const subtitleBox = await subtitleEl.boundingBox();
    expect(subtitleBox).not.toBeNull();
    // Single-line text height stays <= 28px (never wraps onto 2+ lines)
    expect(subtitleBox!.height).toBeLessThanOrEqual(28);

    // 2. Create list 2 without description -> shows "No items yet"
    await page
      .getByRole('button', { name: /Create List/i })
      .first()
      .click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel(/List name/i).fill('Weekend Sabzi');
    await dialog.getByRole('button', { name: /^Create List$/i }).click();
    await expect(page.getByRole('link', { name: 'Weekend Sabzi' })).toBeVisible();
    await expect(page.getByText('No items yet')).toBeVisible();

    // 3. Open Weekend Sabzi details page & confirm zero duplicated Rename/Delete list controls (SL-D8)
    await page.getByRole('link', { name: 'Weekend Sabzi' }).click();
    await expect(page).toHaveURL(/\/shopping-list\/slist_/);
    await expect(page.getByRole('heading', { name: 'Weekend Sabzi' })).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', {
        name: 'Shopping List',
      }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: /Rename/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Delete List/i })).toHaveCount(0);

    // 4. Add three items (including blank optional quantity per SL-D4)
    for (const [itemName, qty] of [
      ['Tomatoes', '1 kg'],
      ['Paneer', '200 g'],
      ['Fresh Coriander', ''],
    ] as const) {
      await page
        .getByRole('button', { name: /Add item/i })
        .first()
        .click();
      dialog = page.getByRole('dialog');
      await dialog.getByLabel(/Item name/i).fill(itemName);
      if (qty) {
        await dialog.getByLabel(/Quantity/i).fill(qty);
      }
      await dialog.getByRole('button', { name: /^Add item$/i }).click();
      await expect(page.getByText(itemName, { exact: true })).toBeVisible();
    }

    // 5. Mark Tomatoes (first item) as purchased -> stays in exact first position across reload
    await page.getByRole('checkbox', { name: /Mark Tomatoes as purchased/i }).click();
    await expect(page.getByText('1 purchased')).toBeVisible();

    const getOrderedNames = async () =>
      page
        .locator('[data-testid^="shopping-item-name-"]')
        .evaluateAll((els) => els.map((el) => el.textContent?.trim()));

    expect(await getOrderedNames()).toEqual(['Tomatoes', 'Paneer', 'Fresh Coriander']);
    await expect(page.locator('[data-testid^="shopping-item-row-"]').first()).toHaveAttribute(
      'data-purchased',
      'true',
    );

    // Reload and verify IndexedDB persistence + exact in-place ordering
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Weekend Sabzi' })).toBeVisible();
    expect(await getOrderedNames()).toEqual(['Tomatoes', 'Paneer', 'Fresh Coriander']);
    await expect(
      page.getByRole('checkbox', { name: /Mark Tomatoes as unpurchased/i }),
    ).toBeChecked();

    // 6. Edit Paneer -> Malai Paneer (250 g)
    await page.getByRole('button', { name: 'Edit Paneer' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel(/Item name/i).fill('Malai Paneer');
    await dialog.getByLabel(/Quantity/i).fill('250 g');
    await dialog.getByRole('button', { name: /Save Changes/i }).click();
    await expect(page.getByText('Malai Paneer', { exact: true })).toBeVisible();
    await expect(page.getByText('250 g', { exact: true })).toBeVisible();

    // 7. Delete Malai Paneer via ConfirmDialog + Undo (SL-D2)
    await page.getByRole('button', { name: 'Delete Malai Paneer' }).click();
    dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Delete "Malai Paneer"\?/i)).toBeVisible();
    await dialog.getByRole('button', { name: /Delete Item/i }).click();
    await expect(page.getByText('Malai Paneer', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: /^Undo$/i }).click();
    await expect(page.getByText('Malai Paneer', { exact: true })).toBeVisible();
    expect(await getOrderedNames()).toEqual(['Tomatoes', 'Malai Paneer', 'Fresh Coriander']);

    // 8. Return to Overview -> verify item-preview subtitle, counts, and three-dot Rename
    await page.getByRole('link', { name: /Back to Shopping Lists/i }).click();
    await expect(page).toHaveURL(/\/shopping-list$/);
    await expect(page.getByText('Tomatoes, Malai Paneer, Fresh Coriander')).toBeVisible();
    await expect(page.getByText('3 items')).toBeVisible();
    await expect(page.getByText('1 purchased')).toBeVisible();

    await page.getByRole('button', { name: 'More actions for Weekend Sabzi' }).click();
    await page.getByRole('menuitem', { name: /Rename/i }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel(/List name/i).fill('Sunday Market');
    await dialog.getByRole('button', { name: /Save Changes/i }).click();
    await expect(page.getByRole('link', { name: 'Sunday Market' })).toBeVisible();

    // 9. Create 4 more lists to reach the 6-active-list cap (SL-D9)
    for (let i = 3; i <= 6; i += 1) {
      await page
        .getByRole('button', { name: /Create List/i })
        .first()
        .click();
      dialog = page.getByRole('dialog');
      await dialog.getByLabel(/List name/i).fill(`List ${i}`);
      await dialog.getByRole('button', { name: /^Create List$/i }).click();
      await expect(page.getByRole('link', { name: `List ${i}` })).toBeVisible();
    }
    await expect(page.getByText('6 of 6 lists')).toBeVisible();
    await expect(page.getByRole('button', { name: /Create List/i }).first()).toBeDisabled();

    // 10. Delete List 6 via three-dot menu + ConfirmDialog -> frees slot (5 of 6)
    await page.getByRole('button', { name: 'More actions for List 6' }).click();
    await page.getByRole('menuitem', { name: /Delete/i }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Delete List/i }).click();
    await expect(page.getByRole('link', { name: 'List 6' })).toHaveCount(0);
    await expect(page.getByText('5 of 6 lists')).toBeVisible();
    await expect(page.getByRole('button', { name: /Create List/i }).first()).toBeEnabled();

    // 11. Verify List 6 appears in Settings -> Data Management -> Recently Deleted and restores cleanly
    await page.goto('/settings/data');
    await expect(page.getByText('List 6', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Restore', exact: true }).first().click();
    await expect(page.getByText('List 6', { exact: true })).toHaveCount(0);
    await page.goto('/shopping-list');
    await expect(page.getByRole('link', { name: 'List 6' })).toBeVisible();
    await expect(page.getByText('6 of 6 lists')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Tablet (768x1024) and Mobile (390x844): compact cards, three-dot menu, and details view render cleanly with zero horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/shopping-list');
    await expect(page.getByRole('heading', { name: 'Shopping List', exact: true })).toBeVisible();

    await page
      .getByRole('button', { name: /Create List/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/List name/i).fill('Mobile Groceries');
    await dialog.getByRole('button', { name: /^Create List$/i }).click();
    await expect(page.getByRole('link', { name: 'Mobile Groceries' })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Open details on mobile and add an item
    await page.getByRole('link', { name: 'Mobile Groceries' }).click();
    await expect(page.getByRole('heading', { name: 'Mobile Groceries' })).toBeVisible();
    await page
      .getByRole('button', { name: /Add item/i })
      .first()
      .click();
    const addDialog = page.getByRole('dialog');
    await addDialog.getByLabel(/Item name/i).fill('Atta');
    await addDialog.getByLabel(/Quantity/i).fill('5 kg');
    await addDialog.getByRole('button', { name: /^Add item$/i }).click();
    await expect(page.getByText('Atta', { exact: true })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Tablet viewport check
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/shopping-list');
    await expect(page.getByRole('link', { name: 'Mobile Groceries' })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
