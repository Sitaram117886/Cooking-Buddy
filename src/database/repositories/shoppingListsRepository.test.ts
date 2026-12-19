// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ConstraintViolationError,
  createDatabase,
  createShoppingListsRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  isDatabaseChangeEvent,
  MAX_ACTIVE_SHOPPING_LISTS,
  purgeExpiredRecentlyDeleted,
  resetAllPersonalData,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  type CookingBuddyDatabase,
  type DatabaseChangeEvent,
} from '@/database';

describe('shoppingListsRepository — CRUD, 6-list limit, ordering, updatedAt & recovery (SL-D1–SL-D9)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    db = createDatabase(`cb-sl-repo-${crypto.randomUUID()}`);
    notifier = new CrossTabChangeNotifier({ tabId: 'tab_sl_test' });
    await initializeDatabase(db);
  });

  afterEach(async () => {
    notifier.close();
    db.close();
    await db.delete();
  });

  it('supports list CRUD, duplicate names (SL-D7), updatedAt desc sorting, and parent updatedAt refresh on every item mutation (SL-D6)', async () => {
    const repo = createShoppingListsRepository(db, notifier);

    const list1 = await repo.createList(
      { name: 'Weekly Groceries', description: 'Produce & dairy' },
      { now: '2026-12-19T08:00:00.000Z' },
    );
    // Duplicate list name allowed (SL-D7)
    const list2 = await repo.createList(
      { name: 'Weekly Groceries', description: null },
      { now: '2026-12-19T08:05:00.000Z' },
    );

    expect((await repo.listActiveLists()).map((l) => l.listId)).toEqual([
      list2.listId,
      list1.listId,
    ]);

    // Add items (duplicate item names & optional blank quantity allowed per SL-D4, SL-D7)
    const itemA = await repo.addItem(
      list1.listId,
      { name: 'Tomatoes', quantity: '1 kg' },
      { now: '2026-12-19T08:10:00.000Z' },
    );
    const itemB = await repo.addItem(
      list1.listId,
      { name: 'Tomatoes', quantity: '   ' },
      { now: '2026-12-19T08:11:00.000Z' },
    );
    const itemC = await repo.addItem(
      list1.listId,
      { name: 'Coriander', quantity: '2 bunches' },
      { now: '2026-12-19T08:12:00.000Z' },
    );

    expect(itemB.quantity).toBeNull();
    expect([itemA.position, itemB.position, itemC.position]).toEqual([0, 1, 2]);
    // Adding items updated list1.updatedAt -> list1 now sorts ahead of list2
    expect((await repo.listActiveLists()).map((l) => l.listId)).toEqual([
      list1.listId,
      list2.listId,
    ]);
    expect((await repo.getListById(list1.listId))?.updatedAt).toBe('2026-12-19T08:12:00.000Z');

    // Toggle purchased keeps exact original position and updates parent updatedAt
    const purchasedA = await repo.toggleItemPurchased(itemA.itemId, itemA.revision, {
      now: '2026-12-19T08:15:00.000Z',
    });
    expect(purchasedA.isPurchased).toBe(true);
    expect(purchasedA.position).toBe(0);
    expect((await repo.listItemsByListId(list1.listId)).map((i) => i.itemId)).toEqual([
      itemA.itemId,
      itemB.itemId,
      itemC.itemId,
    ]);
    expect((await repo.getListById(list1.listId))?.updatedAt).toBe('2026-12-19T08:15:00.000Z');

    // Unpurchase updates parent updatedAt too
    const unpurchasedA = await repo.toggleItemPurchased(purchasedA.itemId, purchasedA.revision, {
      now: '2026-12-19T08:16:00.000Z',
    });
    expect(unpurchasedA.isPurchased).toBe(false);
    expect((await repo.getListById(list1.listId))?.updatedAt).toBe('2026-12-19T08:16:00.000Z');

    // Edit item preserves position and updates parent updatedAt
    const editedB = await repo.updateItem(
      itemB.itemId,
      itemB.revision,
      { name: 'Cherry Tomatoes', quantity: '250 g' },
      { now: '2026-12-19T08:17:00.000Z' },
    );
    expect(editedB.position).toBe(1);
    expect(editedB.name).toBe('Cherry Tomatoes');
    expect(editedB.quantity).toBe('250 g');
    expect((await repo.getListById(list1.listId))?.updatedAt).toBe('2026-12-19T08:17:00.000Z');

    // Optimistic concurrency rejects stale revision
    await expect(repo.updateItem(itemB.itemId, itemB.revision, { name: 'Stale' })).rejects.toThrow(
      RevisionConflictError,
    );

    // Rename list edits both name and optional description (SL-D5)
    const latestList1 = (await repo.getListById(list1.listId))!;
    const renamed = await repo.updateList(
      list1.listId,
      latestList1.revision,
      { name: 'Sunday Sabzi', description: 'Local market run' },
      { now: '2026-12-19T08:18:00.000Z' },
    );
    expect(renamed.name).toBe('Sunday Sabzi');
    expect(renamed.description).toBe('Local market run');

    // Soft-delete item updates parent updatedAt and restores back to exact original position on Undo
    const deletedB = await repo.softDeleteItem(editedB.itemId, editedB.revision, {
      now: '2026-12-19T08:19:00.000Z',
    });
    expect((await repo.getListById(list1.listId))?.updatedAt).toBe('2026-12-19T08:19:00.000Z');
    expect((await repo.listItemsByListId(list1.listId)).map((i) => i.itemId)).toEqual([
      itemA.itemId,
      itemC.itemId,
    ]);

    // Adding a new item after deletion gets position 3, so restoring B (position 1) restores exact slot
    const itemD = await repo.addItem(
      list1.listId,
      { name: 'Ginger' },
      { now: '2026-12-19T08:20:00.000Z' },
    );
    expect(itemD.position).toBe(3);

    const restoredB = await restoreRecentlyDeletedRecord(db, deletedB.deletedRecordId, {
      now: '2026-12-19T08:21:00.000Z',
      notifier,
    });
    expect(restoredB.restored).toEqual([{ table: 'shoppingListItems', recordId: editedB.itemId }]);
    expect((await repo.listItemsByListId(list1.listId)).map((i) => i.itemId)).toEqual([
      itemA.itemId,
      itemB.itemId,
      itemC.itemId,
      itemD.itemId,
    ]);
  });

  it('enforces the maximum of 6 active shopping lists atomically across sequential, concurrent, delete/recreate, and restoration paths (SL-D9)', async () => {
    const repo = createShoppingListsRepository(db, notifier);

    // Create 5 lists first
    const created = [];
    for (let i = 1; i <= 5; i += 1) {
      created.push(
        await repo.createList({ name: `List ${i}` }, { now: `2026-12-19T09:0${i}:00.000Z` }),
      );
    }

    // Attempt 3 concurrent creates simultaneously — exactly 1 must succeed and 2 must fail
    const concurrentResults = await Promise.allSettled([
      repo.createList({ name: 'Concurrent 6A' }, { now: '2026-12-19T09:10:00.000Z' }),
      repo.createList({ name: 'Concurrent 6B' }, { now: '2026-12-19T09:10:01.000Z' }),
      repo.createList({ name: 'Concurrent 6C' }, { now: '2026-12-19T09:10:02.000Z' }),
    ]);

    const fulfilled = concurrentResults.filter((r) => r.status === 'fulfilled');
    const rejected = concurrentResults.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    for (const rej of rejected) {
      expect(rej.reason).toBeInstanceOf(ConstraintViolationError);
    }
    expect(await repo.listActiveLists()).toHaveLength(MAX_ACTIVE_SHOPPING_LISTS);

    // Deleting a list frees a slot immediately (deleted lists do not count)
    const targetToDelete = created[0]!;
    await repo.addItem(targetToDelete.listId, { name: 'Milk', quantity: '1 L' });
    const latestTarget = (await repo.getListById(targetToDelete.listId))!;
    const delRes = await repo.softDeleteList(latestTarget.listId, latestTarget.revision, {
      now: '2026-12-19T09:15:00.000Z',
    });
    expect(delRes.dependentDeletedRecordIds).toHaveLength(1);
    expect(await repo.listActiveLists()).toHaveLength(5);

    // Creating a replacement list fills the 6th slot
    const replacement = await repo.createList(
      { name: 'Replacement 6' },
      { now: '2026-12-19T09:16:00.000Z' },
    );
    expect(await repo.listActiveLists()).toHaveLength(6);

    // Restoring the deleted list while at 6/6 must be blocked cleanly without losing the deleted entry
    const blockedRestore = await restoreRecentlyDeletedRecord(db, delRes.deletedRecordId, {
      now: '2026-12-19T09:17:00.000Z',
      notifier,
    });
    expect(blockedRestore.restored).toEqual([]);
    expect(blockedRestore.skippedDependents).toHaveLength(1);
    expect(blockedRestore.skippedDependents[0]?.reason).toMatch(
      /Maximum of 6 active shopping lists/i,
    );
    expect(await db.recentlyDeleted.get(delRes.deletedRecordId)).toBeDefined();

    // Deleting the replacement list frees a slot, allowing the original list + its item to restore atomically
    await repo.softDeleteList(replacement.listId, replacement.revision, {
      now: '2026-12-19T09:18:00.000Z',
    });
    const allowedRestore = await restoreRecentlyDeletedRecord(db, delRes.deletedRecordId, {
      now: '2026-12-19T09:19:00.000Z',
      notifier,
    });
    expect(allowedRestore.restored).toHaveLength(2);
    expect(allowedRestore.skippedDependents).toEqual([]);
    expect(await repo.listActiveLists()).toHaveLength(6);
    expect((await repo.listItemsByListId(targetToDelete.listId)).map((i) => i.name)).toEqual([
      'Milk',
    ]);
  });

  it('supports 30-day expiry purge, Reset All Data, and valid BroadcastChannel change events (SL-D3)', async () => {
    const events: DatabaseChangeEvent[] = [];
    const unsub = notifier.subscribeLocal((ev) => events.push(ev));

    const repo = createShoppingListsRepository(db, notifier);
    const list = await repo.createList(
      { name: 'Expiring List' },
      { now: '2026-12-01T00:00:00.000Z' },
    );
    await repo.addItem(list.listId, { name: 'Salt' }, { now: '2026-12-01T00:01:00.000Z' });

    expect(events.length).toBeGreaterThanOrEqual(2);
    for (const ev of events) {
      expect(isDatabaseChangeEvent(ev)).toBe(true);
    }

    const latest = (await repo.getListById(list.listId))!;
    await repo.softDeleteList(latest.listId, latest.revision, {
      now: '2026-12-01T00:02:00.000Z',
    });

    // Purge after 30 days permanently removes both list and cascaded item
    const purge = await purgeExpiredRecentlyDeleted(db, {
      now: '2027-01-15T00:00:00.000Z',
      notifier,
    });
    expect(purge.purgedDeletedRecordIds).toHaveLength(2);
    expect(await db.shoppingLists.count()).toBe(0);
    expect(await db.shoppingListItems.count()).toBe(0);

    // Reset All Personal Data clears shoppingLists & shoppingListItems completely
    const fresh = await repo.createList({ name: 'Before Reset' });
    await repo.addItem(fresh.listId, { name: 'Sugar' });
    await resetAllPersonalData(db, { notifier });
    expect(await db.shoppingLists.count()).toBe(0);
    expect(await db.shoppingListItems.count()).toBe(0);

    unsub();
  });
});
