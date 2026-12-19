import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { ConstraintViolationError, normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import {
  nonEmptyIdSchema,
  shoppingListItemRecordSchema,
  shoppingListRecordSchema,
  validateOrThrow,
} from '../schemas';
import {
  MAX_ACTIVE_SHOPPING_LISTS,
  type IsoTimestamp,
  type ShoppingListItemRecord,
  type ShoppingListRecord,
} from '../types';

export interface CreateShoppingListInput {
  name: string;
  description?: string | null;
}

export interface UpdateShoppingListInput {
  name?: string;
  description?: string | null;
}

export interface CreateShoppingListItemInput {
  name: string;
  quantity?: string | null;
}

export interface UpdateShoppingListItemInput {
  name?: string;
  quantity?: string | null;
  isPurchased?: boolean;
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sortShoppingListsDesc(a: ShoppingListRecord, b: ShoppingListRecord): number {
  return (
    b.updatedAt.localeCompare(a.updatedAt) ||
    b.createdAt.localeCompare(a.createdAt) ||
    a.listId.localeCompare(b.listId)
  );
}

function sortShoppingListItemsAsc(a: ShoppingListItemRecord, b: ShoppingListItemRecord): number {
  return (
    a.position - b.position ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.itemId.localeCompare(b.itemId)
  );
}

export function createShoppingListsRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Lists all active shopping lists sorted by `updatedAt` descending (SL-D6). */
    async listActiveLists(): Promise<ShoppingListRecord[]> {
      try {
        const all = await database.shoppingLists.toArray();
        return all.filter((list) => list.deletedAt === null).sort(sortShoppingListsDesc);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Lists all active items across all lists in a single read (avoids N+1 overview reads). */
    async listAllActiveItems(): Promise<ShoppingListItemRecord[]> {
      try {
        const all = await database.shoppingListItems.toArray();
        return all.filter((item) => item.deletedAt === null).sort(sortShoppingListItemsAsc);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getListById(listId: string): Promise<ShoppingListRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, listId, 'shoppingLists.listId');
      try {
        const row = await database.shoppingLists.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Lists active items for one list in strict original `position` order (SL-D6). */
    async listItemsByListId(listId: string): Promise<ShoppingListItemRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, listId, 'shoppingLists.listId');
      try {
        const rows = await database.shoppingListItems.where('listId').equals(validId).toArray();
        return rows.filter((item) => item.deletedAt === null).sort(sortShoppingListItemsAsc);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Creates a new shopping list inside a read-write transaction, enforcing the
     * maximum 6 active shopping lists invariant atomically (SL-D7, SL-D9).
     */
    async createList(
      input: CreateShoppingListInput,
      options?: { now?: IsoTimestamp },
    ): Promise<ShoppingListRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const record = validateOrThrow(
        shoppingListRecordSchema,
        {
          listId: generateRecordId('slist'),
          name: input.name,
          description: normalizeOptionalString(input.description),
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'shoppingLists.create',
      );

      try {
        await database.transaction('rw', database.shoppingLists, async () => {
          const allLists = await database.shoppingLists.toArray();
          const activeCount = allLists.filter((list) => list.deletedAt === null).length;
          if (activeCount >= MAX_ACTIVE_SHOPPING_LISTS) {
            throw new ConstraintViolationError(
              'shoppingLists',
              'max_active_lists',
              `You can have up to ${MAX_ACTIVE_SHOPPING_LISTS} active shopping lists. Delete an existing list before creating a new one.`,
            );
          }
          await database.shoppingLists.add(record);
        });

        notifier.notify({
          table: 'shoppingLists',
          recordId: record.listId,
          operation: 'create',
          revision: record.revision,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Renames and/or updates the optional description of an active shopping list (SL-D5). */
    async updateList(
      listId: string,
      expectedRevision: number,
      input: UpdateShoppingListInput,
      options?: { now?: IsoTimestamp },
    ): Promise<ShoppingListRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, listId, 'shoppingLists.listId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.shoppingLists, async () => {
          const existing = await database.shoppingLists.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('shoppingLists', validId);
          }
          assertExpectedRevision('shoppingLists', validId, expectedRevision, existing.revision);

          const candidate = validateOrThrow(
            shoppingListRecordSchema,
            {
              ...existing,
              name: input.name !== undefined ? input.name : existing.name,
              description:
                input.description !== undefined
                  ? normalizeOptionalString(input.description)
                  : existing.description,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'shoppingLists.update',
          );
          await database.shoppingLists.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'shoppingLists',
          recordId: updated.listId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically soft-deletes a shopping list and all its active items with shared
     * `groupId` and `parentDeletedRecordId` for 30-day Recently Deleted recovery (SL-D1, SL-D3).
     */
    async softDeleteList(
      listId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{
      deletedRecordId: string;
      dependentDeletedRecordIds: string[];
      record: ShoppingListRecord;
    }> {
      const validId = validateOrThrow(nonEmptyIdSchema, listId, 'shoppingLists.listId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.shoppingLists,
          database.shoppingListItems,
          database.recentlyDeleted,
          async () => {
            const existing = await database.shoppingLists.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingLists', validId);
            }
            assertExpectedRevision('shoppingLists', validId, expectedRevision, existing.revision);

            const updatedList = validateOrThrow(
              shoppingListRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'shoppingLists.softDelete',
            );
            await database.shoppingLists.put(updatedList);

            const groupId = generateRecordId('grp');
            const parentDeleted = buildRecentlyDeletedRecord({
              groupId,
              parentDeletedRecordId: null,
              originalTable: 'shoppingLists',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(parentDeleted);

            const items = await database.shoppingListItems
              .where('listId')
              .equals(validId)
              .toArray();
            const dependentDeletedRecordIds: string[] = [];
            const affectedItems: Array<{ itemId: string; revision: number }> = [];

            for (const item of items) {
              if (item.deletedAt !== null) {
                continue;
              }
              const updatedItem = validateOrThrow(
                shoppingListItemRecordSchema,
                {
                  ...item,
                  updatedAt: now,
                  deletedAt: now,
                  revision: nextRevision(item.revision),
                },
                'shoppingListItems.cascadeSoftDelete',
              );
              await database.shoppingListItems.put(updatedItem);

              const depDeleted = buildRecentlyDeletedRecord({
                groupId,
                parentDeletedRecordId: parentDeleted.deletedRecordId,
                originalTable: 'shoppingListItems',
                originalRecordId: item.itemId,
                recordSnapshot: { ...item },
                deletedAt: now,
              });
              await database.recentlyDeleted.add(depDeleted);
              dependentDeletedRecordIds.push(depDeleted.deletedRecordId);
              affectedItems.push({ itemId: item.itemId, revision: updatedItem.revision });
            }

            return {
              deletedRecordId: parentDeleted.deletedRecordId,
              dependentDeletedRecordIds,
              record: updatedList,
              affectedItems,
            };
          },
        );

        notifier.notify({
          table: 'shoppingLists',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        for (const item of result.affectedItems) {
          notifier.notify({
            table: 'shoppingListItems',
            recordId: item.itemId,
            operation: 'soft_delete',
            revision: item.revision,
          });
        }

        return {
          deletedRecordId: result.deletedRecordId,
          dependentDeletedRecordIds: result.dependentDeletedRecordIds,
          record: result.record,
        };
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Adds an item to an active shopping list, assigns monotonic `position`, and updates
     * the parent list's `updatedAt` timestamp atomically (SL-D4, SL-D6, SL-D7).
     */
    async addItem(
      listId: string,
      input: CreateShoppingListItemInput,
      options?: { now?: IsoTimestamp },
    ): Promise<ShoppingListItemRecord> {
      const validListId = validateOrThrow(nonEmptyIdSchema, listId, 'shoppingLists.listId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.shoppingLists,
          database.shoppingListItems,
          async () => {
            const parentList = await database.shoppingLists.get(validListId);
            if (!parentList || parentList.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingLists', validListId);
            }

            const existingItems = await database.shoppingListItems
              .where('listId')
              .equals(validListId)
              .toArray();
            const nextPosition =
              existingItems.length === 0
                ? 0
                : Math.max(...existingItems.map((row) => row.position)) + 1;

            const itemRecord = validateOrThrow(
              shoppingListItemRecordSchema,
              {
                itemId: generateRecordId('sitem'),
                listId: validListId,
                name: input.name,
                quantity: normalizeOptionalString(input.quantity),
                isPurchased: false,
                position: nextPosition,
                createdAt: now,
                updatedAt: now,
                deletedAt: null,
                revision: 1,
              },
              'shoppingListItems.create',
            );

            const updatedParent = validateOrThrow(
              shoppingListRecordSchema,
              {
                ...parentList,
                updatedAt: now,
                revision: nextRevision(parentList.revision),
              },
              'shoppingLists.touchOnAddItem',
            );

            await database.shoppingListItems.add(itemRecord);
            await database.shoppingLists.put(updatedParent);

            return { itemRecord, parentRevision: updatedParent.revision };
          },
        );

        notifier.notify({
          table: 'shoppingListItems',
          recordId: result.itemRecord.itemId,
          operation: 'create',
          revision: result.itemRecord.revision,
        });
        notifier.notify({
          table: 'shoppingLists',
          recordId: validListId,
          operation: 'update',
          revision: result.parentRevision,
        });
        return result.itemRecord;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Edits an active shopping list item's name, quantity, and/or purchased status while
     * strictly preserving `position` and updating the parent list's `updatedAt` (SL-D4, SL-D6).
     */
    async updateItem(
      itemId: string,
      expectedRevision: number,
      input: UpdateShoppingListItemInput,
      options?: { now?: IsoTimestamp },
    ): Promise<ShoppingListItemRecord> {
      const validItemId = validateOrThrow(nonEmptyIdSchema, itemId, 'shoppingListItems.itemId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.shoppingLists,
          database.shoppingListItems,
          async () => {
            const existing = await database.shoppingListItems.get(validItemId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingListItems', validItemId);
            }
            assertExpectedRevision(
              'shoppingListItems',
              validItemId,
              expectedRevision,
              existing.revision,
            );

            const parentList = await database.shoppingLists.get(existing.listId);
            if (!parentList || parentList.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingLists', existing.listId);
            }

            const updatedItem = validateOrThrow(
              shoppingListItemRecordSchema,
              {
                ...existing,
                name: input.name !== undefined ? input.name : existing.name,
                quantity:
                  input.quantity !== undefined
                    ? normalizeOptionalString(input.quantity)
                    : existing.quantity,
                isPurchased:
                  input.isPurchased !== undefined ? input.isPurchased : existing.isPurchased,
                updatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'shoppingListItems.update',
            );

            const updatedParent = validateOrThrow(
              shoppingListRecordSchema,
              {
                ...parentList,
                updatedAt: now,
                revision: nextRevision(parentList.revision),
              },
              'shoppingLists.touchOnUpdateItem',
            );

            await database.shoppingListItems.put(updatedItem);
            await database.shoppingLists.put(updatedParent);

            return {
              updatedItem,
              parentListId: parentList.listId,
              parentRevision: updatedParent.revision,
            };
          },
        );

        notifier.notify({
          table: 'shoppingListItems',
          recordId: result.updatedItem.itemId,
          operation: 'update',
          revision: result.updatedItem.revision,
        });
        notifier.notify({
          table: 'shoppingLists',
          recordId: result.parentListId,
          operation: 'update',
          revision: result.parentRevision,
        });
        return result.updatedItem;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Toggles `isPurchased` in place without changing `position`, updating parent `updatedAt` (SL-D6). */
    async toggleItemPurchased(
      itemId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<ShoppingListItemRecord> {
      const validItemId = validateOrThrow(nonEmptyIdSchema, itemId, 'shoppingListItems.itemId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.shoppingLists,
          database.shoppingListItems,
          async () => {
            const existing = await database.shoppingListItems.get(validItemId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingListItems', validItemId);
            }
            assertExpectedRevision(
              'shoppingListItems',
              validItemId,
              expectedRevision,
              existing.revision,
            );

            const parentList = await database.shoppingLists.get(existing.listId);
            if (!parentList || parentList.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingLists', existing.listId);
            }

            const updatedItem = validateOrThrow(
              shoppingListItemRecordSchema,
              {
                ...existing,
                isPurchased: !existing.isPurchased,
                updatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'shoppingListItems.togglePurchased',
            );

            const updatedParent = validateOrThrow(
              shoppingListRecordSchema,
              {
                ...parentList,
                updatedAt: now,
                revision: nextRevision(parentList.revision),
              },
              'shoppingLists.touchOnToggleItem',
            );

            await database.shoppingListItems.put(updatedItem);
            await database.shoppingLists.put(updatedParent);

            return {
              updatedItem,
              parentListId: parentList.listId,
              parentRevision: updatedParent.revision,
            };
          },
        );

        notifier.notify({
          table: 'shoppingListItems',
          recordId: result.updatedItem.itemId,
          operation: 'update',
          revision: result.updatedItem.revision,
        });
        notifier.notify({
          table: 'shoppingLists',
          recordId: result.parentListId,
          operation: 'update',
          revision: result.parentRevision,
        });
        return result.updatedItem;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Soft-deletes an individual item into 30-day Recently Deleted and updates the
     * parent list's `updatedAt` atomically (SL-D2, SL-D6).
     */
    async softDeleteItem(
      itemId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: ShoppingListItemRecord }> {
      const validItemId = validateOrThrow(nonEmptyIdSchema, itemId, 'shoppingListItems.itemId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.shoppingLists,
          database.shoppingListItems,
          database.recentlyDeleted,
          async () => {
            const existing = await database.shoppingListItems.get(validItemId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('shoppingListItems', validItemId);
            }
            assertExpectedRevision(
              'shoppingListItems',
              validItemId,
              expectedRevision,
              existing.revision,
            );

            const updatedItem = validateOrThrow(
              shoppingListItemRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'shoppingListItems.softDelete',
            );
            await database.shoppingListItems.put(updatedItem);

            const deleted = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'shoppingListItems',
              originalRecordId: validItemId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deleted);

            let parentRevision: number | null = null;
            const parentList = await database.shoppingLists.get(existing.listId);
            if (parentList && parentList.deletedAt === null) {
              const updatedParent = validateOrThrow(
                shoppingListRecordSchema,
                {
                  ...parentList,
                  updatedAt: now,
                  revision: nextRevision(parentList.revision),
                },
                'shoppingLists.touchOnDeleteItem',
              );
              await database.shoppingLists.put(updatedParent);
              parentRevision = updatedParent.revision;
            }

            return {
              deletedRecordId: deleted.deletedRecordId,
              record: updatedItem,
              parentListId: existing.listId,
              parentRevision,
            };
          },
        );

        notifier.notify({
          table: 'shoppingListItems',
          recordId: validItemId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        if (result.parentRevision !== null) {
          notifier.notify({
            table: 'shoppingLists',
            recordId: result.parentListId,
            operation: 'update',
            revision: result.parentRevision,
          });
        }

        return {
          deletedRecordId: result.deletedRecordId,
          record: result.record,
        };
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },
  };
}

export const shoppingListsRepository = createShoppingListsRepository();
