import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import allergensData from '../../../recipe-data/allergens/allergens.json';
import dictionaryData from '../../../recipe-data/ingredients/dictionary.json';
import normalizationData from '../../../recipe-data/ingredients/normalization_mappings.json';
import manifestData from '../../../recipe-data/manifest.json';
import coursesData from '../../../recipe-data/metadata/courses.json';
import cuisinesData from '../../../recipe-data/metadata/cuisines.json';
import searchIndexData from '../../../recipe-data/search-index.json';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import {
  createDatabase,
  createFavouritesRepository,
  createMetadataRepository,
  createSettingsRepository,
  CrossTabChangeNotifier,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { exportPersonalDataBackup } from '@/services/backup';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { AboutAppPage } from './AboutAppPage';
import { AllergiesSettingsPage } from './AllergiesSettingsPage';
import { CookingPreferencesPage } from './CookingPreferencesPage';
import { DataManagementPage } from './DataManagementPage';
import { NotificationsSettingsPage } from './NotificationsSettingsPage';
import { SettingsPage } from './SettingsPage';

function mockRealCatalogueFetch() {
  const map: Record<string, unknown> = {
    '/recipe-data/manifest.json': manifestData,
    '/recipe-data/search-index.json': searchIndexData,
    '/recipe-data/ingredients/dictionary.json': dictionaryData,
    '/recipe-data/ingredients/normalization_mappings.json': normalizationData,
    '/recipe-data/metadata/cuisines.json': cuisinesData,
    '/recipe-data/metadata/courses.json': coursesData,
    '/recipe-data/allergens/allergens.json': allergensData,
  };
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    return {
      ok: url in map,
      status: url in map ? 200 : 404,
      json: async () => map[url],
    } as Response;
  });
}

describe('Settings Hub & Subpages (Stage 9 Units 3 & 4)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    db = createDatabase(`cb-settings-ui-${Math.random().toString(36).slice(2, 10)}`);
    notifier = new CrossTabChangeNotifier({
      channelName: `cb-settings-chan-${Math.random().toString(36).slice(2)}`,
    });
    await initializeDatabase(db);
    mockRealCatalogueFetch();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    resetCatalogueLoaderCache();
    notifier.close();
    db.close();
    await db.delete();
  });

  function renderWithProviders(ui: React.ReactElement) {
    return render(
      <MemoryRouter>
        <DatabaseProvider database={db} notifier={notifier}>
          {ui}
        </DatabaseProvider>
      </MemoryRouter>,
    );
  }

  it('SettingsPage renders 5 full-width single-row horizontal cards in exact S9-UI-3 order', () => {
    renderWithProviders(<SettingsPage />);

    const list = screen.getByTestId('settings-hub-list');
    // Single-column stack across all viewports (no multi-column grid classes)
    expect(list.className).toContain('flex-col');
    expect(list.className).not.toMatch(/grid-cols-[234]/);

    const cards = within(list).getAllByRole('link');
    expect(cards).toHaveLength(5);

    expect(cards[0]).toHaveAttribute('href', '/settings/preferences');
    expect(cards[0]).toHaveTextContent('Cooking Preferences');
    expect(cards[1]).toHaveAttribute('href', '/settings/allergies');
    expect(cards[1]).toHaveTextContent('Allergies & Ingredients to Avoid');
    expect(cards[2]).toHaveAttribute('href', '/settings/notifications');
    expect(cards[2]).toHaveTextContent('Notifications & Timers');
    expect(cards[3]).toHaveAttribute('href', '/settings/data');
    expect(cards[3]).toHaveTextContent('Data Management & Backup');
    expect(cards[4]).toHaveAttribute('href', '/settings/about');
    expect(cards[4]).toHaveTextContent('About Cooking Buddy');
  });

  it('CookingPreferencesPage enforces S9-D1 default=1, S9-D2 no Veg/Non-Veg toggle, and S9-D5 cuisine selection', async () => {
    const user = userEvent.setup();
    const settingsRepo = createSettingsRepository(db, notifier);
    renderWithProviders(<CookingPreferencesPage />);

    // Default servings starts at 1 (S9-D1)
    expect(await screen.findByTestId('default-servings-value')).toHaveTextContent('1 serving');

    // No Veg / Non-Veg toggle exists (S9-D2 / D07)
    expect(screen.queryByText(/Veg \/ Non-Veg/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /vegetarian/i })).not.toBeInTheDocument();

    // Update default servings via +1 button -> persists to IndexedDB
    await user.click(screen.getByRole('button', { name: /Increase default servings/i }));
    await waitFor(async () => {
      const saved = await settingsRepo.getPreferences();
      expect(saved.defaultServings).toBe(2);
    });

    // Switch measurement system to Imperial
    await user.click(screen.getByRole('radio', { name: /Imperial/i }));
    await waitFor(async () => {
      const saved = await settingsRepo.getPreferences();
      expect(saved.measurementSystem).toBe('imperial');
    });

    // Select a top-level preferred cuisine group (Indian) + expand regional cuisines (S9-D5)
    await user.click(screen.getByRole('button', { name: 'Indian' }));
    await waitFor(async () => {
      const saved = await settingsRepo.getPreferences();
      expect(saved.preferredCuisines).toContain('Indian');
    });

    await user.click(screen.getByRole('button', { name: /Browse \d+ Regional Cuisines/i }));
    const regionalSearch = screen.getByPlaceholderText(/Filter regional cuisines/i);
    await user.type(regionalSearch, 'Chettinad');
    await user.click(await screen.findByRole('button', { name: 'Chettinad' }));
    await waitFor(async () => {
      const saved = await settingsRepo.getPreferences();
      expect(saved.preferredCuisines).toContain('Chettinad');
    });
  });

  it('AllergiesSettingsPage keeps medical allergies strictly separate from personal disliked ingredients (D02)', async () => {
    const user = userEvent.setup();
    const settingsRepo = createSettingsRepository(db, notifier);
    renderWithProviders(<AllergiesSettingsPage />);

    // Wait for reference allergens & safety notice (including V1.0 coconut note)
    expect(await screen.findByText(/Important allergy safety notice/i)).toBeInTheDocument();
    expect(screen.getByText(/Coconut note \(V1\.0\)/i)).toBeInTheDocument();
    expect(await screen.findByText('Milk & Dairy')).toBeInTheDocument();

    const allergenList = screen.getByRole('list', { name: 'Reference allergens' });
    expect(within(allergenList).getAllByRole('checkbox')).toHaveLength(
      allergensData.allergens.length,
    );

    // Select Milk & Dairy allergy
    const dairyCheckbox = within(allergenList).getByRole('checkbox', { name: /Milk & Dairy/i });
    await user.click(dairyCheckbox);
    await waitFor(() => expect(dairyCheckbox).toBeChecked());

    // Add a manual disliked ingredient (strictly separate from allergyPreferences)
    const dislikeInput = screen.getByPlaceholderText(/Search ingredient dictionary/i);
    await user.type(dislikeInput, 'Bitter Gourd');
    await user.click(
      screen.getByRole('button', { name: /Add .Bitter Gourd. as personal dislike/i }),
    );

    await waitFor(async () => {
      const prefs = await settingsRepo.getPreferences();
      expect(prefs.dislikedIngredients.map((d) => d.displayName)).toContain('Bitter Gourd');
    });

    // Verify DB separation: allergies table has Dairy only, preferences has Bitter Gourd
    const storedAllergies = await settingsRepo.listActiveAllergies();
    expect(storedAllergies).toHaveLength(1);
    expect(storedAllergies[0]!.allergenId).toBe('alg-dairy');
  });

  it('NotificationsSettingsPage manages timer settings only and never requests browser permission on load', async () => {
    const requestPermissionSpy = vi.fn().mockResolvedValue('granted');
    const originalNotification = globalThis.Notification;
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      writable: true,
      value: {
        permission: 'default',
        requestPermission: requestPermissionSpy,
      },
    });

    try {
      const user = userEvent.setup();
      renderWithProviders(<NotificationsSettingsPage />);

      await screen.findByText('Timer Alert Behaviour');

      // Zero meal reminder controls
      expect(screen.queryByText(/Meal reminder/i)).not.toBeInTheDocument();
      // Permission NOT requested on load
      expect(requestPermissionSpy).not.toHaveBeenCalled();

      // Update snooze duration -> persisted
      await user.click(screen.getByRole('radio', { name: '5 mins' }));
      await waitFor(async () => {
        const stored = await db.notificationSettings.get('global_notification_settings');
        expect(stored?.snoozeDurationSeconds).toBe(300);
      });

      // Permission requested ONLY on explicit button click
      await user.click(screen.getByRole('button', { name: /Allow Browser Timer Notifications/i }));
      expect(requestPermissionSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(globalThis, 'Notification', {
        configurable: true,
        writable: true,
        value: originalNotification,
      });
    }
  });

  it('DataManagementPage handles backup export, malformed import rejection, recently deleted restore, and Reset All Data', async () => {
    const user = userEvent.setup();
    const createObjectUrlSpy = vi.fn(() => 'blob:mock-backup');
    const revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });

    const favRepo = createFavouritesRepository(db, notifier);
    const settingsRepo = createSettingsRepository(db, notifier);
    const metaRepo = createMetadataRepository(db, notifier);

    // Seed a favourite, change defaultServings to 5, and create a soft-deleted favourite
    await favRepo.addFavourite('cb-in-00001');
    const fav2 = await favRepo.addFavourite('cb-in-00002');
    await favRepo.removeFavourite('cb-in-00002', fav2.revision);
    const prefs = await settingsRepo.getPreferences();
    await settingsRepo.updatePreferences(prefs.revision, { defaultServings: 5 });

    // Prepare a valid backup snapshot BEFORE rendering
    const backupSnapshot = await exportPersonalDataBackup(db);
    const validBackupJson = backupSnapshot.jsonText;

    renderWithProviders(<DataManagementPage />);

    await screen.findByText('JSON Backup & Restore');
    expect(screen.getByText(/not encrypted by default/i)).toBeInTheDocument();
    expect(screen.getByText(/excluded from JSON backups/i)).toBeInTheDocument();

    // 1. Export JSON Backup records metadata
    await user.click(screen.getByRole('button', { name: /Export JSON Backup/i }));
    await waitFor(async () => {
      const history = await metaRepo.listBackupMetadata();
      expect(history.length).toBeGreaterThanOrEqual(1);
    });

    // 2. Reject malformed JSON file without modifying live DB
    const fileInput = screen.getByLabelText('Import JSON backup file') as HTMLInputElement;
    const badFile = new File(['{ broken json'], 'bad-backup.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Invalid JSON syntax/i);
    expect((await favRepo.listActive()).map((f) => f.recipeId)).toContain('cb-in-00001');

    // 3. Recently Deleted shows the soft-deleted favourite and restores it
    expect(screen.getByText(/Recently Deleted \(1\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(async () => {
      expect((await favRepo.listActive()).map((f) => f.recipeId)).toContain('cb-in-00002');
    });

    // 4. Two-step Reset All Data wipes personal records and resets defaultServings back to 1
    await user.click(screen.getByRole('button', { name: 'Reset All Personal Data' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /Continue to Final Confirmation/i }),
    );
    await user.click(within(dialog).getByRole('button', { name: /Yes, Reset All Personal Data/i }));

    await waitFor(async () => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await favRepo.listActive()).toHaveLength(0);
      const resetPrefs = await settingsRepo.getPreferences();
      expect(resetPrefs.defaultServings).toBe(1);
    });

    // 5. Import valid backup JSON in Replace mode restores cb-in-00001
    const goodFile = new File([validBackupJson], 'backup.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    const importDialog = await screen.findByRole('dialog', { name: 'Preview Backup Restore' });
    await user.click(within(importDialog).getByRole('radio', { name: /Replace/i }));
    await user.click(within(importDialog).getByRole('button', { name: /Replace Existing Data/i }));

    await waitFor(async () => {
      expect((await favRepo.listActive()).map((f) => f.recipeId)).toContain('cb-in-00001');
    });
  });

  it('AboutAppPage displays accurate app/catalogue metadata, CC0 1.0 attribution, and Privacy Policy', async () => {
    renderWithProviders(<AboutAppPage />);

    expect(await screen.findByText('1.0.0')).toBeInTheDocument();
    expect(screen.getByText(manifestData.catalogueVersion)).toBeInTheDocument();
    expect(screen.getByText('2,594 recipes')).toBeInTheDocument();
    expect(screen.getByText(/CC0 1\.0 Universal/i)).toBeInTheDocument();
    expect(screen.getByTestId('privacy-policy-section')).toHaveTextContent(
      /Zero External Transmission/i,
    );
  });

  it('all five Settings subsections use full-width content containers aligned to the shared Settings Container (no max-w-3xl cap)', async () => {
    const pages = [
      {
        name: 'CookingPreferencesPage',
        element: <CookingPreferencesPage />,
        waitText: 'Default Servings',
      },
      {
        name: 'AllergiesSettingsPage',
        element: <AllergiesSettingsPage />,
        waitText: /Important allergy safety notice/i,
      },
      {
        name: 'NotificationsSettingsPage',
        element: <NotificationsSettingsPage />,
        waitText: 'Timer Alert Behaviour',
      },
      {
        name: 'DataManagementPage',
        element: <DataManagementPage />,
        waitText: 'JSON Backup & Restore',
      },
      { name: 'AboutAppPage', element: <AboutAppPage />, waitText: '1.0.0' },
    ] as const;

    for (const pageDef of pages) {
      const { unmount } = renderWithProviders(pageDef.element);
      await screen.findByText(pageDef.waitText);

      const content = screen.getByTestId('settings-subpage-content');
      expect(content.className).toContain('w-full');
      expect(content.className).not.toMatch(/max-w-/);
      unmount();
    }
  });

  it('NotificationsSettingsPage handles blocked permission recovery, live focus sync, request failure retry, and Web Audio capability states cleanly', async () => {
    const user = userEvent.setup();
    const originalNotification = globalThis.Notification;
    const originalAudioContext = (globalThis as unknown as { AudioContext?: unknown }).AudioContext;
    const originalWebkitAudio = (globalThis as unknown as { webkitAudioContext?: unknown })
      .webkitAudioContext;

    const mockNotification = {
      permission: 'denied' as 'default' | 'granted' | 'denied',
      requestPermission: vi.fn().mockRejectedValue(new Error('Browser error')),
    };

    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      writable: true,
      value: mockNotification,
    });
    // Simulate Web Audio suspended/autoplay restriction
    class SuspendedAudioContext {
      state = 'suspended';
      resume = vi.fn().mockRejectedValue(new Error('Autoplay policy'));
      close = vi.fn().mockResolvedValue(undefined);
    }
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: SuspendedAudioContext,
    });

    try {
      const { unmount } = renderWithProviders(<NotificationsSettingsPage />);
      await screen.findByText('Browser Notification Permission');

      // 1. Denied state displays recovery steps + Re-check Permission button
      const deniedNotice = screen.getByTestId('notification-permission-denied-notice');
      expect(deniedNotice).toHaveTextContent(/Notifications are blocked in your browser/i);
      expect(deniedNotice).toHaveTextContent(/Browser Permission/i);

      // 2. Web Audio suspended preview displays Browser Capability notice (NOT permission denial) with retry
      await user.click(screen.getByRole('button', { name: /Preview Sound/i }));
      const audioNotice = await screen.findByTestId('web-audio-suspended-notice');
      expect(audioNotice).toHaveTextContent(/Browser Capability/i);
      expect(audioNotice).toHaveTextContent(
        /not.*blocked permission|rather than a blocked permission/i,
      );
      expect(
        within(audioNotice).getByRole('button', { name: /Try Preview Again/i }),
      ).toBeInTheDocument();

      // 3. Changing browser permission externally and refocusing updates status live to Allowed
      mockNotification.permission = 'granted';
      window.dispatchEvent(new Event('focus'));
      await waitFor(() => {
        expect(screen.getByTestId('notification-permission-granted-notice')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('notification-permission-denied-notice')).not.toBeInTheDocument();
      unmount();

      // 4. Unsupported Notification & Web Audio -> clear notices with zero bogus recovery buttons
      Object.defineProperty(globalThis, 'Notification', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      Object.defineProperty(globalThis, 'AudioContext', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      Object.defineProperty(globalThis, 'webkitAudioContext', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      const { unmount: unmountUnsupported } = renderWithProviders(<NotificationsSettingsPage />);
      await screen.findByTestId('notification-permission-unsupported-notice');
      expect(screen.getByTestId('web-audio-unsupported-notice')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Re-check Permission/i }),
      ).not.toBeInTheDocument();
      unmountUnsupported();

      // 5. Request failure -> distinct danger alert + Try Again button
      mockNotification.permission = 'default';
      Object.defineProperty(globalThis, 'Notification', {
        configurable: true,
        writable: true,
        value: mockNotification,
      });
      renderWithProviders(<NotificationsSettingsPage />);
      await user.click(
        await screen.findByRole('button', { name: /Allow Browser Timer Notifications/i }),
      );
      const failedNotice = await screen.findByTestId('notification-permission-failed-notice');
      expect(within(failedNotice).getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
    } finally {
      Object.defineProperty(globalThis, 'Notification', {
        configurable: true,
        writable: true,
        value: originalNotification,
      });
      Object.defineProperty(globalThis, 'AudioContext', {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      });
      Object.defineProperty(globalThis, 'webkitAudioContext', {
        configurable: true,
        writable: true,
        value: originalWebkitAudio,
      });
    }
  });

  it('DataManagementPage handles persistent storage declined, live recheck, unsupported, failure, and backup export failure recovery', async () => {
    const user = userEvent.setup();
    const originalStorage = navigator.storage;
    const originalCreateObjectUrl = URL.createObjectURL;

    let persistedState = false;
    const persistMock = vi.fn(async () => persistedState);
    const persistedMock = vi.fn(async () => persistedState);

    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persisted: persistedMock,
        persist: persistMock,
      },
    });

    try {
      const { unmount } = renderWithProviders(<DataManagementPage />);
      await screen.findByText('Local Storage Persistence');

      // 1. Declined by browser policy -> shows policy guidance + Retry Request & Check Status Again
      await user.click(screen.getByRole('button', { name: /Request Persistent Storage/i }));
      const declinedNotice = await screen.findByTestId('persistent-storage-declined-notice');
      expect(declinedNotice).toHaveTextContent(/Browser Storage Policy/i);
      expect(
        within(declinedNotice).getByRole('button', { name: /Retry Request/i }),
      ).toBeInTheDocument();
      expect(
        within(declinedNotice).getByRole('button', { name: /Check Status Again/i }),
      ).toBeInTheDocument();

      // 2. Live status update when browser grants persistence on focus return
      persistedState = true;
      window.dispatchEvent(new Event('focus'));
      await waitFor(() => {
        expect(screen.getByTestId('persistent-storage-granted-notice')).toBeInTheDocument();
      });

      // 3. Backup export capability failure surfaces inline recovery notice with Retry Export
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      await user.click(screen.getByRole('button', { name: /Export JSON Backup/i }));
      const exportErrorNotice = await screen.findByTestId('backup-export-error-notice');
      expect(exportErrorNotice).toHaveTextContent(/Browser Capability/i);
      expect(
        within(exportErrorNotice).getByRole('button', { name: /Retry Export/i }),
      ).toBeInTheDocument();
      unmount();

      // 4. Unsupported persistent storage shows calm Browser Capability notice without retry buttons
      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: undefined,
      });
      renderWithProviders(<DataManagementPage />);
      await screen.findByTestId('persistent-storage-unsupported-notice');
      expect(screen.queryByRole('button', { name: /Retry Request/i })).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: originalStorage,
      });
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: originalCreateObjectUrl,
      });
    }
  });
});
