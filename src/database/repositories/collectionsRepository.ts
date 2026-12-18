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
  collectionRecipeRecordSchema,
  collectionRecordSchema,
  nonEmptyIdSchema,
  validateOrThrow,
} from '../schemas';
import type {
  CollectionCoverType,
  CollectionRecipeRecord,
  CollectionRecord,
  IsoTimestamp,
} from '../types';

export interface CreateCollectionInput {
  name: string;
  description?: string | null;
  coverType?: CollectionCoverType;
  customCover?: Blob | null;
}

export interface UpdateCollectionInput {
  name?: string;
  description?: string | null;
  coverType?: CollectionCoverType;
  customCover?: Blob | null;
}

async function materializeBlobForIndexedDb(blob: Blob | null | undefined): Promise<Blob | null> {
  if (!blob) {
    return null;
  }
  if (
    typeof File !== 'undefined' &&
    blob instanceof File &&
    typeof blob.arrayBuffer === 'function'
  ) {
    const buffer = await blob.arrayBuffer();
    return new Blob([buffer], { type: blob.type });
  }
  return blob;
}

export function createCollectionsRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    async listActive(): Promise<CollectionRecord[]> {
      try {
        const all = await database.collections.toArray();
        return all
          .filter((c) => c.deletedAt === null)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getById(collectionId: string): Promise<CollectionRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, collectionId, 'collections.collectionId');
      try {
        const row = await database.collections.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async createCollection(
      input: CreateCollectionInput,
      options?: { now?: IsoTimestamp },
    ): Promise<CollectionRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const safeCustomCover = await materializeBlobForIndexedDb(input.customCover);
      const record = validateOrThrow(
        collectionRecordSchema,
        {
          collectionId: generateRecordId('col'),
          name: input.name,
          description: input.description ?? null,
          coverType: input.coverType ?? 'auto',
          customCover: safeCustomCover,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'collections.create',
      );

      try {
        await database.collections.add(record);
        notifier.notify({
          table: 'collections',
          recordId: record.collectionId,
          operation: 'create',
          revision: record.revision,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updateCollection(
      collectionId: string,
      expectedRevision: number,
      input: UpdateCollectionInput,
      options?: { now?: IsoTimestamp },
    ): Promise<CollectionRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, collectionId, 'collections.collectionId');
      const now = options?.now ?? nowIsoTimestamp();
      const materializedCover =
        input.customCover !== undefined
          ? await materializeBlobForIndexedDb(input.customCover)
          : undefined;

      try {
        const updated = await database.transaction('rw', database.collections, async () => {
          const existing = await database.collections.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('collections', validId);
          }
          assertExpectedRevision('collections', validId, expectedRevision, existing.revision);

          const nextCoverType = input.coverType ?? existing.coverType;
          const nextCustomCover =
            materializedCover !== undefined
              ? materializedCover
              : nextCoverType === 'auto'
                ? null
                : existing.customCover;

          const candidate = validateOrThrow(
            collectionRecordSchema,
            {
              ...existing,
              name: input.name !== undefined ? input.name : existing.name,
              description:
                input.description !== undefined ? input.description : existing.description,
              coverType: nextCoverType,
              customCover: nextCustomCover,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'collections.update',
          );
          await database.collections.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'collections',
          recordId: updated.collectionId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listRecipesInCollection(collectionId: string): Promise<CollectionRecipeRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, collectionId, 'collections.collectionId');
      try {
        const rows = await database.collectionRecipes
          .where('collectionId')
          .equals(validId)
          .toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Lists all active collection-recipe memberships deterministically (avoids N+1 reads on My Cookbook). */
    async listAllActiveMemberships(): Promise<CollectionRecipeRecord[]> {
      try {
        const rows = await database.collectionRecipes.toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Lists active collection memberships for a recipe using the existing `recipeId` index. */
    async listMembershipsByRecipeId(recipeId: string): Promise<CollectionRecipeRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'collectionRecipes.recipeId');
      try {
        const rows = await database.collectionRecipes.where('recipeId').equals(validId).toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Adds a recipe to an active collection; enforces active parent collection
     * and one active (collectionId, recipeId) pair atomically (Blueprint §12.1).
     */
    async addRecipeToCollection(
      collectionId: string,
      recipeId: string,
      options?: { now?: IsoTimestamp },
    ): Promise<CollectionRecipeRecord> {
      const validCollectionId = validateOrThrow(
        nonEmptyIdSchema,
        collectionId,
        'collectionRecipes.collectionId',
      );
      const validRecipeId = validateOrThrow(
        nonEmptyIdSchema,
        recipeId,
        'collectionRecipes.recipeId',
      );
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const created = await database.transaction(
          'rw',
          database.collections,
          database.collectionRecipes,
          async () => {
            const parent = await database.collections.get(validCollectionId);
            if (!parent || parent.deletedAt !== null) {
              throw new ConstraintViolationError(
                'collectionRecipes',
                'active_parent_collection',
                `Cannot add recipe to inactive or missing collection: ${validCollectionId}`,
              );
            }

            const existingPairs = await database.collectionRecipes
              .where('[collectionId+recipeId]')
              .equals([validCollectionId, validRecipeId])
              .toArray();

            if (existingPairs.some((pair) => pair.deletedAt === null)) {
              throw new ConstraintViolationError(
                'collectionRecipes',
                'unique_active_collection_recipe',
                `Recipe ${validRecipeId} is already in collection ${validCollectionId}.`,
              );
            }

            const record = validateOrThrow(
              collectionRecipeRecordSchema,
              {
                id: generateRecordId('colrec'),
                collectionId: validCollectionId,
                recipeId: validRecipeId,
                addedAt: now,
                deletedAt: null,
                revision: 1,
              },
              'collectionRecipes.create',
            );
            await database.collectionRecipes.add(record);
            return record;
          },
        );

        notifier.notify({
          table: 'collectionRecipes',
          recordId: created.id,
          operation: 'create',
          revision: created.revision,
        });
        return created;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Removes a recipe from a collection by soft-deleting only the relationship (§13.2). */
    async removeRecipeFromCollection(
      collectionRecipeId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: CollectionRecipeRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, collectionRecipeId, 'collectionRecipes.id');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.collectionRecipes,
          database.recentlyDeleted,
          async () => {
            const existing = await database.collectionRecipes.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('collectionRecipes', validId);
            }
            assertExpectedRevision(
              'collectionRecipes',
              validId,
              expectedRevision,
              existing.revision,
            );

            const updated = validateOrThrow(
              collectionRecipeRecordSchema,
              {
                ...existing,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'collectionRecipes.softDelete',
            );
            await database.collectionRecipes.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'collectionRecipes',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'collectionRecipes',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        return result;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically soft-deletes a collection and all its active collectionRecipes
     * linked by shared groupId and parentDeletedRecordId (Blueprint §13.1–§13.2, D15).
     */
    async softDeleteCollection(
      collectionId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{
      deletedRecordId: string;
      dependentDeletedRecordIds: string[];
      record: CollectionRecord;
    }> {
      const validId = validateOrThrow(nonEmptyIdSchema, collectionId, 'collections.collectionId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.collections,
          database.collectionRecipes,
          database.recentlyDeleted,
          async () => {
            const existing = await database.collections.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('collections', validId);
            }
            assertExpectedRevision('collections', validId, expectedRevision, existing.revision);

            const updatedCollection = validateOrThrow(
              collectionRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'collections.softDelete',
            );
            await database.collections.put(updatedCollection);

            const groupId = generateRecordId('grp');
            const parentDeleted = buildRecentlyDeletedRecord({
              groupId,
              parentDeletedRecordId: null,
              originalTable: 'collections',
              originalRecordId: validId,
              recordSnapshot: {
                ...existing,
                customCover: null,
                hasCustomCoverBlob: existing.customCover !== null,
              },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(parentDeleted);

            const memberships = await database.collectionRecipes
              .where('collectionId')
              .equals(validId)
              .toArray();
            const dependentDeletedRecordIds: string[] = [];
            const affectedMemberships: Array<{ id: string; revision: number }> = [];

            for (const membership of memberships) {
              if (membership.deletedAt !== null) {
                continue;
              }
              const updatedMembership = validateOrThrow(
                collectionRecipeRecordSchema,
                {
                  ...membership,
                  deletedAt: now,
                  revision: nextRevision(membership.revision),
                },
                'collectionRecipes.cascadeSoftDelete',
              );
              await database.collectionRecipes.put(updatedMembership);

              const depDeleted = buildRecentlyDeletedRecord({
                groupId,
                parentDeletedRecordId: parentDeleted.deletedRecordId,
                originalTable: 'collectionRecipes',
                originalRecordId: membership.id,
                recordSnapshot: { ...membership },
                deletedAt: now,
              });
              await database.recentlyDeleted.add(depDeleted);
              dependentDeletedRecordIds.push(depDeleted.deletedRecordId);
              affectedMemberships.push({ id: membership.id, revision: updatedMembership.revision });
            }

            return {
              deletedRecordId: parentDeleted.deletedRecordId,
              dependentDeletedRecordIds,
              record: updatedCollection,
              affectedMemberships,
            };
          },
        );

        notifier.notify({
          table: 'collections',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        for (const membership of result.affectedMemberships) {
          notifier.notify({
            table: 'collectionRecipes',
            recordId: membership.id,
            operation: 'soft_delete',
            revision: membership.revision,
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
  };
}

export const collectionsRepository = createCollectionsRepository();
