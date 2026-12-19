import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { appRoutes } from '@/app/router/router';

function renderAt(initialEntry: string) {
  const memoryRouter = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
  });

  return render(<RouterProvider router={memoryRouter} />);
}

describe('Application routing', () => {
  it('lands directly on Explore at root without an onboarding screen', async () => {
    renderAt('/');

    expect(await screen.findByRole('heading', { name: 'Cooking Buddy' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
  });

  it('renders the independent Shopping List overview and detail not-found route', async () => {
    renderAt('/shopping-list');

    expect(await screen.findByRole('heading', { name: 'Shopping List' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Create List/i }).length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('renders Shopping List not-found state for unknown list IDs with a back link', async () => {
    renderAt('/shopping-list/slist_missing_id');

    expect(
      await screen.findByRole('heading', { name: 'Shopping list not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Shopping Lists/i })).toHaveAttribute(
      'href',
      '/shopping-list',
    );
  });

  it('renders Settings subpages with a back link to Settings', async () => {
    renderAt('/settings/preferences');

    expect(await screen.findByRole('heading', { name: 'Cooking Preferences' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Settings/i })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('renders the Not Found page for unknown routes', async () => {
    renderAt('/does-not-exist');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
