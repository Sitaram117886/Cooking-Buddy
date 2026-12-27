import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import { AppToaster } from '@/components/common';
import {
  CrossTabChangeNotifier,
  createDatabase,
  createFavouritesRepository,
  type BroadcastChannelLike,
  type CookingBuddyDatabase,
} from '@/database';
import { dismissAllToasts } from '@/utils/toast';
import { useFavourites } from './useFavourites';

function createInMemoryBus() {
  const peers = new Set<(event: MessageEvent<unknown>) => void>();
  return {
    factory: (): BroadcastChannelLike => {
      const listeners = new Set<(event: MessageEvent<unknown>) => void>();
      return {
        postMessage(message: unknown) {
          const evt = { data: message } as MessageEvent<unknown>;
          for (const listener of peers) {
            if (!listeners.has(listener)) {
              listener(evt);
            }
          }
        },
        addEventListener(_type, listener) {
          listeners.add(listener);
          peers.add(listener);
        },
        removeEventListener(_type, listener) {
          listeners.delete(listener);
          peers.delete(listener);
        },
        close() {
          for (const listener of listeners) {
            peers.delete(listener);
          }
          listeners.clear();
        },
      };
    },
  };
}

function FavouriteHarness({ recipeId }: { recipeId: string }) {
  const { isReady, isFavourite, toggleFavourite } = useFavourites();
  const saved = isFavourite(recipeId);
  return (
    <div>
      <span data-testid="ready">{isReady ? 'yes' : 'no'}</span>
      <span data-testid="status">{saved ? 'saved' : 'unsaved'}</span>
      <button type="button" onClick={() => void toggleFavourite(recipeId, 'Masala Karela')}>
        Toggle favourite
      </button>
    </div>
  );
}

describe('DatabaseProvider & useFavourites (IndexedDB persistence, Undo, same-tab & cross-tab sync)', () => {
  const databases: CookingBuddyDatabase[] = [];

  afterEach(async () => {
    dismissAllToasts();
    for (const d of databases.splice(0)) {
      d.close();
      await d.delete();
    }
  });

  it('persists favourites in IndexedDB, synchronizes sibling components, and restores on Undo toast', async () => {
    const user = userEvent.setup();
    const bus = createInMemoryBus();
    const testDb = createDatabase(`cb-fav-test-${Date.now()}-${Math.random()}`);
    databases.push(testDb);
    const notifier = new CrossTabChangeNotifier({ tabId: 'tab-1', channelFactory: bus.factory });

    render(
      <DatabaseProvider database={testDb} notifier={notifier}>
        <FavouriteHarness recipeId="cb-in-00001" />
        <AppToaster />
      </DatabaseProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('ready')).toHaveTextContent('yes');
    });
    expect(screen.getByTestId('status')).toHaveTextContent('unsaved');

    // Save favourite
    await user.click(screen.getByRole('button', { name: 'Toggle favourite' }));
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('saved');
    });

    // Remove favourite -> Undo toast appears -> clicking Undo restores it
    await user.click(screen.getByRole('button', { name: 'Toggle favourite' }));
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unsaved');
    });

    const undoButton = await screen.findByRole('button', { name: 'Undo' });
    await user.click(undoButton);

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('saved');
    });

    notifier.close();
  });

  it('refreshes favourite state when another tab mutates IndexedDB via BroadcastChannel', async () => {
    const bus = createInMemoryBus();
    const testDb = createDatabase(`cb-xtab-test-${Date.now()}-${Math.random()}`);
    databases.push(testDb);
    const tab1Notifier = new CrossTabChangeNotifier({
      tabId: 'tab-1',
      channelFactory: bus.factory,
    });
    const tab2Notifier = new CrossTabChangeNotifier({
      tabId: 'tab-2',
      channelFactory: bus.factory,
    });
    const tab2Repo = createFavouritesRepository(testDb, tab2Notifier);

    render(
      <DatabaseProvider database={testDb} notifier={tab1Notifier}>
        <FavouriteHarness recipeId="cb-in-00002" />
      </DatabaseProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('ready')).toHaveTextContent('yes');
    });
    expect(screen.getByTestId('status')).toHaveTextContent('unsaved');

    // Tab 2 adds favourite and broadcasts change event
    await tab2Repo.addFavourite('cb-in-00002');

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('saved');
    });

    tab1Notifier.close();
    tab2Notifier.close();
  });

  it('handles stale Undo click gracefully as a benign no-op when recipe was already manually re-favourited', async () => {
    const user = userEvent.setup();
    const bus = createInMemoryBus();
    const testDb = createDatabase(`cb-fav-stale-${Date.now()}-${Math.random()}`);
    databases.push(testDb);
    const notifier = new CrossTabChangeNotifier({ tabId: 'tab-1', channelFactory: bus.factory });

    render(
      <DatabaseProvider database={testDb} notifier={notifier}>
        <FavouriteHarness recipeId="cb-in-00003" />
        <AppToaster />
      </DatabaseProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('ready')).toHaveTextContent('yes');
    });

    // Save -> Remove (shows Undo toast) -> Manually re-save (removes recentlyDeleted) -> Click old Undo
    await user.click(screen.getByRole('button', { name: 'Toggle favourite' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('saved'));

    await user.click(screen.getByRole('button', { name: 'Toggle favourite' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unsaved'));
    const undoButton = await screen.findByRole('button', { name: 'Undo' });

    await user.click(screen.getByRole('button', { name: 'Toggle favourite' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('saved'));

    await user.click(undoButton);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('saved'));
    expect(screen.queryByText(/Could not restore favourite/i)).not.toBeInTheDocument();

    notifier.close();
  });
});
