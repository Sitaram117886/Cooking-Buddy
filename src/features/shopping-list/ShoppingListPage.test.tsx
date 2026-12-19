import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import {
  createDatabase,
  createShoppingListsRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import * as toastUtils from '@/utils/toast';
import { ShoppingListDetailPage } from './ShoppingListDetailPage';
import { ShoppingListPage } from './ShoppingListPage';

describe('Shopping List V1.0 — Overview & Details UI (SL-D1 through SL-D9)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    db = createDatabase(`cb-sl-ui-${crypto.randomUUID()}`);
    notifier = new CrossTabChangeNotifier({ tabId: 'tab_sl_ui' });
    await initializeDatabase(db);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    notifier.close();
    db.close();
    await db.delete();
  });

  function renderShoppingApp(initialEntry = '/shopping-list') {
    const router = createMemoryRouter(
      [
        { path: '/shopping-list', element: <ShoppingListPage /> },
        { path: '/shopping-list/:listId', element: <ShoppingListDetailPage /> },
      ],
      {
        initialEntries: [initialEntry],
      },
    );
    return render(
      <DatabaseProvider database={db} notifier={notifier}>
        <RouterProvider router={router} />
      </DatabaseProvider>,
    );
  }

  it('creates lists, displays counts and 1-line subtitle logic, renames via three-dot menu, and enforces the 6-list limit', async () => {
    const user = userEvent.setup();
    renderShoppingApp('/shopping-list');

    expect(await screen.findByText(/No shopping lists yet/i)).toBeInTheDocument();
    expect(screen.getByText('0 of 6 lists')).toBeInTheDocument();

    // Create first list with description
    await user.click(screen.getAllByRole('button', { name: /Create List/i })[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/List name/i), 'Weekly Groceries');
    await user.type(within(dialog).getByLabelText(/Description/i), 'Fresh produce and dairy');
    await user.click(within(dialog).getByRole('button', { name: /^Create List$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('link', { name: 'Weekly Groceries' })).toBeInTheDocument();
    expect(screen.getByText('Fresh produce and dairy')).toBeInTheDocument();
    expect(screen.getByText('0 items')).toBeInTheDocument();
    expect(screen.getByText('0 purchased')).toBeInTheDocument();

    // Create second list without description -> shows "No items yet"
    await user.click(screen.getByRole('button', { name: /Create List/i }));
    const dialog2 = await screen.findByRole('dialog');
    await user.type(within(dialog2).getByLabelText(/List name/i), 'Spices Restock');
    await user.click(within(dialog2).getByRole('button', { name: /^Create List$/i }));

    expect(await screen.findByRole('link', { name: 'Spices Restock' })).toBeInTheDocument();
    expect(screen.getByText('No items yet')).toBeInTheDocument();

    // Open three-dot menu on Spices Restock with keyboard & click Rename (SL-D5, SL-D8)
    const menuButton = screen.getByRole('button', { name: 'More actions for Spices Restock' });
    await user.click(menuButton);
    const menu = screen.getByRole('menu', { name: 'Actions for Spices Restock' });
    await user.click(within(menu).getByRole('menuitem', { name: /Rename/i }));

    const renameDialog = await screen.findByRole('dialog');
    const nameInput = within(renameDialog).getByLabelText(/List name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Masala Pantry');
    await user.type(within(renameDialog).getByLabelText(/Description/i), 'Whole spices');
    await user.click(within(renameDialog).getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByRole('link', { name: 'Masala Pantry' })).toBeInTheDocument();
    expect(screen.getByText('Whole spices')).toBeInTheDocument();

    // Fill remaining 4 slots to hit the 6-list limit (SL-D9)
    const repo = createShoppingListsRepository(db, notifier);
    for (let i = 3; i <= 6; i += 1) {
      await repo.createList({ name: `Extra List ${i}` });
    }

    await waitFor(() => {
      expect(screen.getByText('6 of 6 lists')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Create List/i })).toBeDisabled();
    expect(screen.getByText(/reached the maximum of 6 active shopping lists/i)).toBeInTheDocument();
  });

  it('opens full-page details without list Rename/Delete actions (SL-D8), manages items, preserves in-place purchased order, and confirms item deletion with Undo (SL-D2)', async () => {
    const user = userEvent.setup();
    const undoCallbacks: Array<() => void | Promise<void>> = [];
    vi.spyOn(toastUtils, 'showUndoToast').mockImplementation((_msg, opts) => {
      undoCallbacks.push(opts.onUndo);
      return 'mock-toast';
    });

    const repo = createShoppingListsRepository(db, notifier);
    const list = await repo.createList({ name: 'Dinner Prep' });
    const item1 = await repo.addItem(list.listId, { name: 'Onions', quantity: '1 kg' });
    const item2 = await repo.addItem(list.listId, { name: 'Paneer', quantity: '200 g' });
    const item3 = await repo.addItem(list.listId, { name: 'Coriander' });

    renderShoppingApp('/shopping-list');

    // Overview card shows item preview subtitle in exact original order
    expect(await screen.findByText('Onions, Paneer, Coriander')).toBeInTheDocument();
    expect(screen.getByText('3 items')).toBeInTheDocument();

    // Tap card to navigate to dedicated details page
    await user.click(screen.getByRole('link', { name: 'Dinner Prep' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Dinner Prep' }),
    ).toBeInTheDocument();

    // SL-D8: No Rename or Delete List controls on the Details page
    expect(screen.queryByRole('button', { name: /Rename/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete List/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More actions/i })).not.toBeInTheDocument();

    // Add a 4th item via Add item modal
    await user.click(screen.getByRole('button', { name: /Add item/i }));
    const addDialog = await screen.findByRole('dialog');
    await user.type(within(addDialog).getByLabelText(/Item name/i), 'Ghee');
    await user.type(within(addDialog).getByLabelText(/Quantity/i), '500 ml');
    await user.click(within(addDialog).getByRole('button', { name: /^Add item$/i }));

    expect(await screen.findByText('Ghee')).toBeInTheDocument();
    expect(screen.getByText('500 ml')).toBeInTheDocument();

    // Purchase first item (Onions) -> stays in index 0 with checked box, strikethrough & muted class
    await user.click(screen.getByRole('checkbox', { name: /Mark Onions as purchased/i }));

    await waitFor(() => {
      const rows = screen.getAllByTestId(/^shopping-item-row-/);
      expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual([
        `shopping-item-row-${item1.itemId}`,
        `shopping-item-row-${item2.itemId}`,
        `shopping-item-row-${item3.itemId}`,
        rows[3]?.getAttribute('data-testid'),
      ]);
      expect(rows[0]).toHaveAttribute('data-purchased', 'true');
    });

    expect(screen.getByTestId(`shopping-item-name-${item1.itemId}`)).toHaveClass('line-through');
    expect(screen.getByTestId(`shopping-item-qty-${item1.itemId}`)).toHaveClass('line-through');
    expect(screen.getByText('1 purchased')).toBeInTheDocument();

    // Edit second item (Paneer -> Malai Paneer, 250 g)
    await user.click(screen.getByRole('button', { name: 'Edit Paneer' }));
    const editDialog = await screen.findByRole('dialog');
    const editName = within(editDialog).getByLabelText(/Item name/i);
    await user.clear(editName);
    await user.type(editName, 'Malai Paneer');
    const editQty = within(editDialog).getByLabelText(/Quantity/i);
    await user.clear(editQty);
    await user.type(editQty, '250 g');
    await user.click(within(editDialog).getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByText('Malai Paneer')).toBeInTheDocument();
    expect(screen.getByText('250 g')).toBeInTheDocument();

    // SL-D2: Delete item requires ConfirmDialog, then soft-deletes with Undo restoring exact order
    await user.click(screen.getByRole('button', { name: 'Delete Malai Paneer' }));
    const confirmDialog = await screen.findByRole('dialog');
    expect(within(confirmDialog).getByText(/Delete "Malai Paneer"\?/i)).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole('button', { name: /Delete Item/i }));

    await waitFor(() => {
      expect(screen.queryByText('Malai Paneer')).not.toBeInTheDocument();
      expect(undoCallbacks).toHaveLength(1);
    });

    // Trigger Undo -> Malai Paneer returns in slot 1 (between Onions and Coriander)
    await undoCallbacks[0]!();
    expect(await screen.findByText('Malai Paneer')).toBeInTheDocument();
    const rowsAfterUndo = screen.getAllByTestId(/^shopping-item-row-/);
    expect(rowsAfterUndo[0]).toHaveAttribute('data-testid', `shopping-item-row-${item1.itemId}`);
    expect(rowsAfterUndo[1]).toHaveAttribute('data-testid', `shopping-item-row-${item2.itemId}`);
    expect(rowsAfterUndo[2]).toHaveAttribute('data-testid', `shopping-item-row-${item3.itemId}`);
  });

  it('deletes a list via overview three-dot menu with ConfirmDialog and restores it on Undo', async () => {
    const user = userEvent.setup();
    const undoCallbacks: Array<() => void | Promise<void>> = [];
    vi.spyOn(toastUtils, 'showUndoToast').mockImplementation((_msg, opts) => {
      undoCallbacks.push(opts.onUndo);
      return 'mock-toast';
    });

    const repo = createShoppingListsRepository(db, notifier);
    const list = await repo.createList({ name: 'Festival Shopping' });
    await repo.addItem(list.listId, { name: 'Cardamom', quantity: '50 g' });

    renderShoppingApp('/shopping-list');
    expect(await screen.findByRole('link', { name: 'Festival Shopping' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More actions for Festival Shopping' }));
    const menu = screen.getByRole('menu', { name: 'Actions for Festival Shopping' });
    await user.click(within(menu).getByRole('menuitem', { name: /Delete/i }));

    const confirmDialog = await screen.findByRole('dialog');
    expect(within(confirmDialog).getByText(/Delete "Festival Shopping"\?/i)).toBeInTheDocument();
    expect(within(confirmDialog).getByText(/and its 1 item/i)).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole('button', { name: /Delete List/i }));

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Festival Shopping' })).not.toBeInTheDocument();
      expect(undoCallbacks).toHaveLength(1);
    });

    await undoCallbacks[0]!();
    expect(await screen.findByRole('link', { name: 'Festival Shopping' })).toBeInTheDocument();
    expect(screen.getByText('Cardamom')).toBeInTheDocument();
  });
});
