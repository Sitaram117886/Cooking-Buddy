// @vitest-environment node
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDatabase,
  SCHEMA_V1_STORES,
  SCHEMA_V2_STORES,
  SCHEMA_V3_STORES,
  type CookingBuddyDatabase,
} from './db';
import { DATABASE_METADATA_KEYS, initializeDatabase, requestPersistentStorage } from './migrations';
import {
  DATABASE_SCHEMA_VERSION,
  NOTIFICATION_SETTINGS_SINGLETON_ID,
  PREFERENCES_SINGLETON_ID,
} from './types';

describe('CookingBuddyDatabase schema, initialization, and reopening', () => {
  const openDbs: CookingBuddyDatabase[] = [];

  function makeTestDb(suffix: string): CookingBuddyDatabase {
    const instance = createDatabase(`CookingBuddyTest_${suffix}_${Date.now()}_${Math.random()}`);
    openDbs.push(instance);
    return instance;
  }

  afterEach(async () => {
    while (openDbs.length > 0) {
      const db = openDbs.pop()!;
      db.close();
      await db.delete();
    }
  });

  it('creates all 19 required tables with exact Blueprint §12 + D01 + D15 + SL-D1 + My Recipes indexes', async () => {
    const db = makeTestDb('schema');
    await initializeDatabase(db, { initialBrowserNotificationPermission: 'default' });

    const tableNames = db.tables.map((t) => t.name).sort();
    expect(tableNames).toHaveLength(19);
    expect(tableNames).toEqual(Object.keys(SCHEMA_V3_STORES).sort());

    expect(db.personalRecipes.schema.primKey.name).toBe('recipeId');
    expect(db.personalRecipes.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining(['name', 'deletedAt', 'updatedAt']),
    );

    expect(db.shoppingLists.schema.primKey.name).toBe('listId');
    expect(db.shoppingLists.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining(['name', 'deletedAt', 'updatedAt']),
    );

    expect(db.shoppingListItems.schema.primKey.name).toBe('itemId');
    expect(db.shoppingListItems.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining(['listId', '[listId+position]', 'deletedAt']),
    );

    expect(db.favourites.schema.primKey.name).toBe('recipeId');
    expect(db.favourites.schema.indexes.map((i) => i.name)).toEqual(['deletedAt']);

    expect(db.collectionRecipes.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining(['[collectionId+recipeId]', 'collectionId', 'recipeId', 'deletedAt']),
    );

    expect(db.cookingSessions.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining(['recipeId', 'status', 'lastUpdatedAt', 'deletedAt']),
    );

    expect(db.mealPlanEntries.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining([
        '[day+mealSlot]',
        'recipeId',
        'customMealId',
        'position',
        'deletedAt',
      ]),
    );

    expect(db.recentlyDeleted.schema.indexes.map((i) => i.name)).toEqual(
      expect.arrayContaining([
        'originalRecordId',
        'expiresAt',
        'originalTable',
        'groupId',
        'parentDeletedRecordId',
      ]),
    );
  });

  it('initializes singletons and databaseMetadata idempotently and preserves data across reopen', async () => {
    const dbName = `CookingBuddyReopen_${Date.now()}_${Math.random()}`;
    const first = createDatabase(dbName);
    openDbs.push(first);

    const init1 = await initializeDatabase(first, {
      now: '2026-12-11T10:00:00.000Z',
      initialBrowserNotificationPermission: 'default',
    });
    expect(init1).toEqual({
      schemaVersion: DATABASE_SCHEMA_VERSION,
      createdPreferences: true,
      createdNotificationSettings: true,
      initializedMetadata: true,
    });

    // Verify S9-D1 initial defaultServings === 1 on fresh initialization
    const initialPrefs = await first.preferences.get('global_preferences');
    expect(initialPrefs?.defaultServings).toBe(1);
    expect(initialPrefs?.spiceLevel).toBe('medium');
    expect(initialPrefs?.measurementSystem).toBe('metric');

    // Verify D10 defaults and separate browser notification permission metadata
    const notif = await first.notificationSettings.get(NOTIFICATION_SETTINGS_SINGLETON_ID);
    expect(notif).toMatchObject({
      settingsId: NOTIFICATION_SETTINGS_SINGLETON_ID,
      timerSoundEnabled: true,
      visualAlertsEnabled: true,
      selectedSound: 'classic_bell',
      volume: 80,
      repeatUntilAcknowledged: true,
      snoozeDurationSeconds: 60,
      revision: 1,
    });
    expect('mealReminder' in (notif as unknown as Record<string, unknown>)).toBe(false);

    const permMeta = await first.databaseMetadata.get(
      DATABASE_METADATA_KEYS.browserNotificationPermission,
    );
    expect(permMeta?.value).toBe('default');

    // Modify preferences, close, and reopen the same database
    await first.preferences.update(PREFERENCES_SINGLETON_ID, {
      defaultServings: 4,
      revision: 2,
    });
    first.close();

    const reopened = createDatabase(dbName);
    openDbs.push(reopened);
    const init2 = await initializeDatabase(reopened, {
      now: '2026-12-11T11:00:00.000Z',
      initialBrowserNotificationPermission: 'denied',
    });
    expect(init2).toEqual({
      schemaVersion: DATABASE_SCHEMA_VERSION,
      createdPreferences: false,
      createdNotificationSettings: false,
      initializedMetadata: false,
    });

    const prefsAfterReopen = await reopened.preferences.get(PREFERENCES_SINGLETON_ID);
    expect(prefsAfterReopen?.defaultServings).toBe(4);
    expect(prefsAfterReopen?.revision).toBe(2);

    const permAfterReopen = await reopened.databaseMetadata.get(
      DATABASE_METADATA_KEYS.browserNotificationPermission,
    );
    expect(permAfterReopen?.value).toBe('default');
  });

  it('migrates an existing Dexie v1 database cleanly to v3 without losing any legacy records', async () => {
    const dbName = `CookingBuddyV1ToV3_${Date.now()}_${Math.random()}`;
    const legacyV1 = new Dexie(dbName);
    legacyV1.version(1).stores({ ...SCHEMA_V1_STORES });
    await legacyV1.open();

    const now = '2026-12-10T09:00:00.000Z';
    await legacyV1.table('favourites').add({
      recipeId: 'cb-in-00001',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      revision: 1,
    });
    await legacyV1.table('collections').add({
      collectionId: 'col_legacy_1',
      name: 'Legacy Favorites',
      description: 'Created on v1',
      coverType: 'auto',
      customCover: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      revision: 1,
    });
    await legacyV1.table('databaseMetadata').put({
      key: DATABASE_METADATA_KEYS.schemaVersion,
      value: 1,
      updatedAt: now,
    });
    legacyV1.close();

    const upgraded = createDatabase(dbName);
    openDbs.push(upgraded);
    const init = await initializeDatabase(upgraded, {
      now: '2026-12-19T12:00:00.000Z',
      initialBrowserNotificationPermission: 'default',
    });

    expect(init.schemaVersion).toBe(3);
    expect((await upgraded.favourites.get('cb-in-00001'))?.recipeId).toBe('cb-in-00001');
    expect((await upgraded.collections.get('col_legacy_1'))?.name).toBe('Legacy Favorites');
    expect((await upgraded.databaseMetadata.get(DATABASE_METADATA_KEYS.schemaVersion))?.value).toBe(
      3,
    );

    // New v2 and v3 stores are immediately usable
    await upgraded.shoppingLists.add({
      listId: 'slist_migrated_1',
      name: 'Weekend Market',
      description: null,
      createdAt: '2026-12-19T12:00:00.000Z',
      updatedAt: '2026-12-19T12:00:00.000Z',
      deletedAt: null,
      revision: 1,
    });
    expect((await upgraded.shoppingLists.get('slist_migrated_1'))?.name).toBe('Weekend Market');

    await upgraded.personalRecipes.add({
      recipeId: 'myrec_migrated_1',
      name: 'Family Rasam',
      previousName: null,
      description: null,
      prepTimeMins: 10,
      cookTimeMins: 20,
      servings: 4,
      ingredients: [
        { ingredientRowId: 'mring_1', position: 0, name: 'Tomato', quantity: '2 medium' },
      ],
      steps: [{ stepId: 'mrstp_1', order: 1, text: 'Simmer well.' }],
      createdAt: '2026-12-19T12:00:00.000Z',
      updatedAt: '2026-12-19T12:00:00.000Z',
      deletedAt: null,
      revision: 1,
    });
    expect((await upgraded.personalRecipes.get('myrec_migrated_1'))?.name).toBe('Family Rasam');
  });

  it('migrates an existing Dexie v2 database cleanly to v3 preserving shopping lists and adding personalRecipes', async () => {
    const dbName = `CookingBuddyV2ToV3_${Date.now()}_${Math.random()}`;
    const legacyV2 = new Dexie(dbName);
    legacyV2.version(1).stores({ ...SCHEMA_V1_STORES });
    legacyV2.version(2).stores({ ...SCHEMA_V2_STORES });
    await legacyV2.open();

    const now = '2026-12-18T10:00:00.000Z';
    await legacyV2.table('shoppingLists').add({
      listId: 'slist_v2_1',
      name: 'V2 Grocery Run',
      description: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      revision: 1,
    });
    await legacyV2.table('databaseMetadata').put({
      key: DATABASE_METADATA_KEYS.schemaVersion,
      value: 2,
      updatedAt: now,
    });
    legacyV2.close();

    const upgraded = createDatabase(dbName);
    openDbs.push(upgraded);
    const init = await initializeDatabase(upgraded, {
      now: '2026-12-19T15:00:00.000Z',
      initialBrowserNotificationPermission: 'default',
    });

    expect(init.schemaVersion).toBe(3);
    expect((await upgraded.shoppingLists.get('slist_v2_1'))?.name).toBe('V2 Grocery Run');
    expect(await upgraded.personalRecipes.count()).toBe(0);
    expect((await upgraded.databaseMetadata.get(DATABASE_METADATA_KEYS.schemaVersion))?.value).toBe(
      3,
    );
  });

  it('handles requestPersistentStorage granted, denied, and unsupported paths safely', async () => {
    const originalNavigator = globalThis.navigator;
    try {
      Object.defineProperty(globalThis, 'navigator', {
        value: {},
        configurable: true,
        writable: true,
      });
      expect(await requestPersistentStorage()).toBe('unsupported');

      Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persist: vi.fn().mockResolvedValue(true) } },
        configurable: true,
        writable: true,
      });
      expect(await requestPersistentStorage()).toBe('granted');

      Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persist: vi.fn().mockResolvedValue(false) } },
        configurable: true,
        writable: true,
      });
      expect(await requestPersistentStorage()).toBe('denied');

      Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persist: vi.fn().mockRejectedValue(new Error('blocked')) } },
        configurable: true,
        writable: true,
      });
      expect(await requestPersistentStorage()).toBe('denied');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        value: originalNavigator,
        configurable: true,
        writable: true,
      });
    }
  });
});
