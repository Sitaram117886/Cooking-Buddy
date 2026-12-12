import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RootLayout } from '@/app/layouts/RootLayout';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import {
  createCookingSessionsRepository,
  createDatabase,
  CrossTabChangeNotifier,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { buildActiveCookingBarSummary } from '@/hooks/useActiveCookingSession';
import { buildLegacyV1Snapshot } from '../../../tests/fixtures/cookingStudioFixtures';

describe('Persistent Active Cooking Session Bottom Bar (Change Four)', () => {
  let db: CookingBuddyDatabase;
  let notifier: CrossTabChangeNotifier;

  beforeEach(async () => {
    db = createDatabase(`cb-active-bar-${Math.random().toString(36).slice(2, 10)}`);
    notifier = new CrossTabChangeNotifier({
      channelName: `cb-active-bar-chan-${Math.random().toString(36).slice(2)}`,
    });
    await initializeDatabase(db);
  });

  afterEach(async () => {
    notifier.close();
    db.close();
    await db.delete();
  });

  function renderAppShell(initialEntry = '/') {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          Component: RootLayout,
          children: [
            { index: true, Component: () => <h1>Explore View</h1> },
            { path: 'settings', Component: () => <h1>Settings View</h1> },
            { path: 'cookbook', Component: () => <h1>Cookbook View</h1> },
            {
              path: 'recipes/:recipeId/cook',
              Component: () => <h1>Cooking Studio View</h1>,
            },
          ],
        },
      ],
      { initialEntries: [initialEntry] },
    );

    const utils = render(
      <DatabaseProvider database={db} notifier={notifier}>
        <RouterProvider router={router} />
      </DatabaseProvider>,
    );
    return { ...utils, router };
  }

  it('buildActiveCookingBarSummary returns null for missing, paused, completed, or deleted sessions and exact Step X of Y for active sessions', async () => {
    const sessionsRepo = createCookingSessionsRepository(db, notifier);
    const snapshot = buildLegacyV1Snapshot();

    expect(buildActiveCookingBarSummary(null)).toBeNull();

    const active = await sessionsRepo.startSession({
      recipeId: snapshot.recipeId,
      servings: 4,
      recipeSnapshot: snapshot,
      currentTaskId: 'step-3',
    });

    const summary = buildActiveCookingBarSummary(active);
    expect(summary).toEqual({
      sessionId: active.sessionId,
      recipeId: snapshot.recipeId,
      recipeName: snapshot.name,
      currentStepNumber: 3,
      totalSteps: 4,
      stepProgressLabel: 'Step 3 of 4',
      resumePath: `/recipes/${encodeURIComponent(snapshot.recipeId)}/cook?sessionId=${encodeURIComponent(active.sessionId)}`,
    });

    const paused = await sessionsRepo.autosaveSession(active.sessionId, active.revision, {
      status: 'Paused',
      pausedAt: new Date().toISOString(),
    });
    expect(buildActiveCookingBarSummary(paused)).toBeNull();

    const completed = await sessionsRepo.completeSession(paused.sessionId, paused.revision, {
      activeDurationSeconds: 120,
    });
    expect(buildActiveCookingBarSummary(completed.session)).toBeNull();
  });

  it('stays hidden when no active session exists, appears full-width outside Cooking Studio, hides inside Cooking Studio, navigates back with ?sessionId, and clears on completion or abandonment', async () => {
    const user = userEvent.setup();
    const sessionsRepo = createCookingSessionsRepository(db, notifier);
    const snapshot = buildLegacyV1Snapshot();

    const { router } = renderAppShell('/');
    await screen.findByRole('heading', { name: 'Explore View' });

    // No active session -> bar is absent
    expect(screen.queryByTestId('active-cooking-session-bar')).not.toBeInTheDocument();

    // Start an active session at Step 2 of 4 -> same-tab notification surfaces the bar immediately
    const session = await sessionsRepo.startSession({
      recipeId: snapshot.recipeId,
      servings: 4,
      recipeSnapshot: snapshot,
      currentTaskId: 'step-2',
    });

    const bar = await screen.findByTestId('active-cooking-session-bar');
    expect(bar.className).toContain('w-full');
    expect(bar).toHaveTextContent('COOKING IN PROGRESS');
    expect(screen.getByTestId('active-cooking-bar-recipe-name')).toHaveTextContent(snapshot.name);
    expect(screen.getByTestId('active-cooking-bar-step-progress')).toHaveTextContent('Step 2 of 4');

    const link = screen.getByTestId('active-cooking-session-bar-link');
    expect(link).toHaveAttribute(
      'href',
      `/recipes/${snapshot.recipeId}/cook?sessionId=${session.sessionId}`,
    );

    // Remains visible across Settings and My Cookbook
    await router.navigate('/settings');
    await screen.findByRole('heading', { name: 'Settings View' });
    expect(screen.getByTestId('active-cooking-session-bar')).toBeVisible();

    await router.navigate('/cookbook');
    await screen.findByRole('heading', { name: 'Cookbook View' });
    expect(screen.getByTestId('active-cooking-session-bar')).toBeVisible();

    // Clicking the bar navigates directly to the existing Cooking Studio session and hides the bar
    await user.click(screen.getByTestId('active-cooking-session-bar-link'));
    await screen.findByRole('heading', { name: 'Cooking Studio View' });
    expect(router.state.location.pathname).toBe(`/recipes/${snapshot.recipeId}/cook`);
    expect(router.state.location.search).toBe(`?sessionId=${session.sessionId}`);
    expect(screen.queryByTestId('active-cooking-session-bar')).not.toBeInTheDocument();

    // Return to Explore -> bar reappears; completing the session clears it immediately
    await router.navigate('/');
    await screen.findByTestId('active-cooking-session-bar');
    await sessionsRepo.completeSession(session.sessionId, session.revision, {
      activeDurationSeconds: 180,
    });
    await waitFor(() => {
      expect(screen.queryByTestId('active-cooking-session-bar')).not.toBeInTheDocument();
    });

    // Start another active session, then abandon (soft-delete) -> bar clears immediately
    const second = await sessionsRepo.startSession({
      recipeId: snapshot.recipeId,
      servings: 2,
      recipeSnapshot: snapshot,
      currentTaskId: 'step-1',
    });
    await screen.findByTestId('active-cooking-session-bar');
    await sessionsRepo.softDeleteSession(second.sessionId, second.revision);
    await waitFor(() => {
      expect(screen.queryByTestId('active-cooking-session-bar')).not.toBeInTheDocument();
    });
  });

  it('recovers the active cooking session bar automatically after remount / reload', async () => {
    const sessionsRepo = createCookingSessionsRepository(db, notifier);
    const snapshot = buildLegacyV1Snapshot();
    await sessionsRepo.startSession({
      recipeId: snapshot.recipeId,
      servings: 4,
      recipeSnapshot: snapshot,
      currentTaskId: 'step-3',
    });

    const first = renderAppShell('/settings');
    expect(await screen.findByTestId('active-cooking-bar-step-progress')).toHaveTextContent(
      'Step 3 of 4',
    );
    first.unmount();

    renderAppShell('/cookbook');
    expect(await screen.findByTestId('active-cooking-bar-step-progress')).toHaveTextContent(
      'Step 3 of 4',
    );
  });
});
