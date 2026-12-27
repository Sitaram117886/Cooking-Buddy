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

    // UX-D1: No duplicate tagline in sticky top header
    const header = screen.getByRole('banner');
    expect(header).not.toHaveTextContent('A Buddy to Help. A Chef to Discover.');
    expect(header).not.toHaveTextContent('Your friendly companion in the kitchen.');

    // Official V1.0 brand logo in header link and decorative hero heading
    const navLogo = screen.getByTestId('brand-logo-nav');
    expect(navLogo).toHaveAttribute('src', '/assets/branding/cooking-buddy-logo-nav.webp');
    expect(navLogo).toHaveAttribute('alt', 'Cooking Buddy');
    expect(navLogo.closest('a')).toHaveAttribute('href', '/');

    const heroLogo = screen.getByTestId('brand-logo-hero');
    expect(heroLogo).toHaveAttribute('src', '/assets/branding/cooking-buddy-logo-hero.webp');
    expect(heroLogo).toHaveAttribute('alt', '');
    expect(heroLogo).toHaveAttribute('aria-hidden', 'true');
    expect(heroLogo).toHaveClass('hidden', 'sm:block');

    // UX-D8: Floating glass-pill mobile nav uses cb-glass-nav
    expect(mobileNav).toHaveClass('cb-glass-nav');

    // Mobile Cooking Studio Home button must NOT appear outside Cooking Studio
    expect(screen.queryByTestId('cooking-studio-mobile-home-button')).not.toBeInTheDocument();
  });

  it('renders mobile Home button beside Profile in Cooking Studio header without restoring mobile bottom nav', async () => {
    renderShellAt('/recipes/cb-in-00001/cook');

    const homeBtn = await screen.findByTestId('cooking-studio-mobile-home-button');
    expect(homeBtn).toHaveAttribute('href', '/');
    expect(homeBtn).toHaveAttribute('aria-label', 'Home');
    expect(screen.getByRole('link', { name: 'Profile and Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument();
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
