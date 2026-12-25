import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_ILLUSTRATION_DISCLOSURE_LABEL,
  MISSING_ILLUSTRATION_MESSAGE,
  RECIPE_DETAILS_AI_DISCLOSURE_BODY,
  RECIPE_DETAILS_AI_DISCLOSURE_PREFIX,
  RecipeIllustration,
} from '@/components/recipe/RecipeIllustration';
import { CookingBuddyDatabase, resetAllPersonalData } from '@/database';
import {
  WELCOME_INFO_SEEN_KEY,
  clearWelcomeInfoSeen,
  hasSeenWelcomeInfo,
  markWelcomeInfoSeen,
} from '@/utils/welcomeStorage';
import {
  HomepageInfoExperience,
  PARCHMENT_ROLLUP_DURATION_MS,
  PARCHMENT_UNROLL_DURATION_MS,
} from './index';

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('HomepageInfoExperience, welcomeStorage, Reset All Data, and AI Illustration Disclosure', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    document.body.style.overflow = '';
    mockReducedMotion(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.body.style.overflow = '';
  });

  it('persists, reads, clears, and handles restricted localStorage safely in welcomeStorage', () => {
    expect(hasSeenWelcomeInfo()).toBe(false);
    markWelcomeInfoSeen();
    expect(window.localStorage.getItem(WELCOME_INFO_SEEN_KEY)).toBe('1');
    expect(hasSeenWelcomeInfo()).toBe(true);
    clearWelcomeInfoSeen();
    expect(hasSeenWelcomeInfo()).toBe(false);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(hasSeenWelcomeInfo()).toBe(false);
    expect(() => markWelcomeInfoSeen()).not.toThrow();
    expect(() => clearWelcomeInfoSeen()).not.toThrow();
  });

  it('waits until OpeningExperience completes, auto-opens on first visit with Page 1 Guide then Page 2 About, and suppresses repeat auto-open', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const { rerender, unmount } = render(
      <HomepageInfoExperience openingCompleted={false} hasActiveCookingBar={false} />,
    );

    // Neither button nor modal renders while OpeningExperience is active
    expect(screen.queryByTestId('homepage-info-trigger')).not.toBeInTheDocument();
    expect(screen.queryByTestId('homepage-info-dialog')).not.toBeInTheDocument();

    // Opening finishes -> first-visit welcome opens automatically on Page 1 (Guide)
    rerender(<HomepageInfoExperience openingCompleted={true} hasActiveCookingBar={false} />);
    expect(hasSeenWelcomeInfo()).toBe(true);
    expect(screen.getByTestId('homepage-info-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('homepage-info-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'preparing',
    );
    expect(screen.getByTestId('parchment-page-1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quick Kitchen Guide' })).toBeInTheDocument();

    // Flush double rAF to begin unrolling -> complete unroll
    act(() => {
      const firstCb = rafCallbacks.shift();
      firstCb?.(16);
      const secondCb = rafCallbacks.shift();
      secondCb?.(32);
    });
    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'opening',
    );
    act(() => {
      vi.advanceTimersByTime(PARCHMENT_UNROLL_DURATION_MS);
    });
    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'open',
    );
    expect(document.body.style.overflow).toBe('hidden');

    // Navigate to Page 2 (About Cooking Buddy)
    fireEvent.click(screen.getByTestId('parchment-next-button'));
    expect(screen.getByTestId('parchment-page-2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'About Cooking Buddy' })).toBeInTheDocument();
    expect(screen.getByTestId('parchment-brand-logo')).toBeInTheDocument();
    expect(screen.getByText('A Buddy to Help. A Chef to Discover.')).toBeInTheDocument();
    expect(screen.getByText(/AI-generated illustrations/i)).toBeInTheDocument();

    // Dismiss via Start Cooking -> reverse roll-up -> unmounts and restores body scroll
    fireEvent.click(screen.getByTestId('parchment-start-cooking-button'));
    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'closing',
    );
    act(() => {
      vi.advanceTimersByTime(PARCHMENT_ROLLUP_DURATION_MS);
    });
    expect(screen.queryByTestId('homepage-info-dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    unmount();

    // Subsequent visit does NOT automatically reopen, while bottom-right ⓘ opens on click
    render(<HomepageInfoExperience openingCompleted={true} hasActiveCookingBar={true} />);
    expect(screen.queryByTestId('homepage-info-dialog')).not.toBeInTheDocument();
    const trigger = screen.getByTestId('homepage-info-trigger');
    expect(trigger).toHaveAttribute('data-active-bar-clearance', 'true');

    fireEvent.click(trigger);
    expect(screen.getByTestId('homepage-info-dialog')).toBeInTheDocument();
  });

  it('auto-opens immediately without rolling animation under prefers-reduced-motion: reduce and closes cleanly', () => {
    mockReducedMotion(true);
    render(<HomepageInfoExperience openingCompleted={true} hasActiveCookingBar={false} />);

    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'open',
    );
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('homepage-info-dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('handles rapid mid-unroll dismissal safely without stranding body scroll lock', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      return window.setTimeout(() => cb(16), 16);
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => clearTimeout(id));

    render(<HomepageInfoExperience openingCompleted={true} hasActiveCookingBar={false} />);
    // Advance into 'opening' mid-unroll
    act(() => {
      vi.advanceTimersByTime(64);
    });
    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'opening',
    );

    // Rapid backdrop click while still unrolling
    fireEvent.click(screen.getByTestId('homepage-info-scrim'));
    expect(screen.getByTestId('homepage-info-backdrop')).toHaveAttribute(
      'data-motion-state',
      'closing',
    );

    act(() => {
      vi.advanceTimersByTime(PARCHMENT_ROLLUP_DURATION_MS);
    });
    expect(screen.queryByTestId('homepage-info-dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('clears cb_welcome_info_seen_v1 when Reset All Data runs', async () => {
    vi.useRealTimers();
    markWelcomeInfoSeen();
    expect(hasSeenWelcomeInfo()).toBe(true);

    const db = new CookingBuddyDatabase(`cooking_buddy_welcome_reset_${Date.now()}`);
    try {
      await db.open();
      await resetAllPersonalData(db);
      expect(hasSeenWelcomeInfo()).toBe(false);
    } finally {
      await db.delete();
    }
  });

  it('renders AI-generated illustration disclosure strictly when a real illustration asset is loaded and never on placeholders or broken images', () => {
    // 1. Available asset with badge disclosure
    const { rerender } = render(
      <RecipeIllustration assetId="food-001" disclosure="badge" aspectRatio="4/3" />,
    );
    const badge = screen.getByTestId('ai-illustration-disclosure');
    expect(badge).toHaveTextContent(AI_ILLUSTRATION_DISCLOSURE_LABEL);
    expect(badge).toHaveAttribute('data-disclosure-mode', 'badge');

    // 2. Image load failure falls back to placeholder and hides disclosure
    const img = screen.getByRole('presentation', { hidden: true });
    fireEvent.error(img);
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();

    // 3. Available asset with caption disclosure (waits for image load before showing expanded note)
    rerender(
      <RecipeIllustration
        assetId="food-002"
        label="Paneer Curry illustration"
        disclosure="caption"
        showMissingIllustrationMessage
        aspectRatio="4/3"
      />,
    );
    expect(screen.queryByTestId('missing-illustration-message')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();
    fireEvent.load(screen.getByRole('img', { name: 'Paneer Curry illustration' }));
    const caption = screen.getByTestId('ai-illustration-disclosure');
    expect(caption).toHaveTextContent(
      `${RECIPE_DETAILS_AI_DISCLOSURE_PREFIX} ${RECIPE_DETAILS_AI_DISCLOSURE_BODY}`,
    );
    expect(caption).toHaveAttribute('data-disclosure-mode', 'caption');

    // 4. Default disclosure='none' omits label
    rerender(<RecipeIllustration assetId="food-002" aspectRatio="square" />);
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();

    // 5. Pending/unavailable asset omits AI label, and shows coming-soon note only when opted in
    rerender(
      <RecipeIllustration
        assetId="food-099"
        disclosure="caption"
        showMissingIllustrationMessage
        aspectRatio="4/3"
      />,
    );
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();
    expect(screen.getByTestId('missing-illustration-message')).toHaveTextContent(
      MISSING_ILLUSTRATION_MESSAGE,
    );
  });
});
