import { act, render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { appRoutes } from '@/app/router/router';
import { OfflineBanner } from '@/components/common';

function renderShellAt(initialEntry: string) {
  const memoryRouter = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
  });
  return render(<RouterProvider router={memoryRouter} />);
}

describe('Responsive shell navigation and offline status', () => {
  const originalOnLineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

  afterEach(() => {
    if (originalOnLineDescriptor) {
      Object.defineProperty(Navigator.prototype, 'onLine', originalOnLineDescriptor);
    }
  });

  it('renders exactly five primary destinations in both desktop and mobile navs with no Home tab', async () => {
    renderShellAt('/');
    await screen.findByRole('heading', { name: 'Cooking Buddy' });

    const desktopNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' });

    const desktopLinks = desktopNav.querySelectorAll('a');
    const mobileLinks = mobileNav.querySelectorAll('a');
    expect(desktopLinks).toHaveLength(5);
    expect(mobileLinks).toHaveLength(5);

    expect(screen.queryByRole('link', { name: /^Home$/i })).not.toBeInTheDocument();

    // Active route semantics
    const activeDesktopExplore = desktopNav.querySelector('a[aria-current="page"]');
    const activeMobileExplore = mobileNav.querySelector('a[aria-current="page"]');
    expect(activeDesktopExplore).toHaveTextContent('Explore');
    expect(activeMobileExplore).toHaveAttribute('aria-label', 'Explore');

    // Profile button opens Settings
    const profileLink = screen.getByRole('link', { name: 'Profile and Settings' });
    expect(profileLink).toHaveAttribute('href', '/settings');
  });

  it('marks Profile and Settings active when on Settings routes', async () => {
    renderShellAt('/settings');
    await screen.findByRole('heading', { name: 'Settings' });

    expect(screen.getByRole('link', { name: 'Profile and Settings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('toggles OfflineBanner reactively on browser offline and online events', () => {
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => true,
    });

    render(<OfflineBanner />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => false,
    });
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByRole('status')).toHaveTextContent(/You're offline/i);

    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => true,
    });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
