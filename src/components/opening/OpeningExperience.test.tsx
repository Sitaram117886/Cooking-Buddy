import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OPENING_BYPASS_SESSION_KEY,
  OPENING_REEL_DISHES,
  OPENING_TOTAL_DURATION_MS,
  OpeningExperience,
  hasHandledOpeningInDocument,
  resetOpeningDocumentStateForTest,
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

function setDocumentLifecycleState(opts: {
  visibilityState?: DocumentVisibilityState;
  prerendering?: boolean;
}) {
  if (opts.visibilityState !== undefined) {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: opts.visibilityState,
    });
  }
  Object.defineProperty(document, 'prerendering', {
    configurable: true,
    value: opts.prerendering ?? false,
  });
}

function renderOpening(initialEntry = '/', onComplete?: () => void) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <OpeningExperience onComplete={onComplete} />
    </MemoryRouter>,
  );
}

describe('OpeningExperience (6-second activation-gated branded opening)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    resetOpeningDocumentStateForTest();
    mockReducedMotion(false);
    setDocumentLifecycleState({ visibilityState: 'visible', prerendering: false });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    resetOpeningDocumentStateForTest();
    setDocumentLifecycleState({ visibilityState: 'visible', prerendering: false });
  });

  it('plays the complete 6-second sequence on visible entry to / with exact 11 dishes, mascot, full logo, and clean unmount', () => {
    renderOpening('/');

    const overlay = screen.getByTestId('opening-experience');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveAttribute('data-opening-active', 'true');
    expect(overlay).toHaveAttribute('data-opening-phase', 'reel');
    expect(overlay).toHaveAttribute('data-interactive', 'true');
    expect(hasHandledOpeningInDocument()).toBe(true);
    // Normal playback must NOT write the test-bypass session key so genuine page refreshes replay
    expect(window.sessionStorage.getItem(OPENING_BYPASS_SESSION_KEY)).toBeNull();

    // Curated 11 dishes and exact 5-dish resting arrangement
    expect(overlay.querySelectorAll('[data-opening-dish]')).toHaveLength(11);
    expect(OPENING_REEL_DISHES).toHaveLength(11);
    expect(overlay.querySelector('[data-opening-slot="far-left"]')).toHaveAttribute(
      'data-opening-dish',
      'food-043',
    );
    expect(overlay.querySelector('[data-opening-slot="near-left"]')).toHaveAttribute(
      'data-opening-dish',
      'food-002',
    );
    expect(overlay.querySelector('[data-opening-slot="center"]')).toHaveAttribute(
      'data-opening-dish',
      'food-034',
    );
    expect(overlay.querySelector('[data-opening-slot="near-right"]')).toHaveAttribute(
      'data-opening-dish',
      'food-039',
    );
    expect(overlay.querySelector('[data-opening-slot="far-right"]')).toHaveAttribute(
      'data-opening-dish',
      'food-004',
    );

    expect(screen.getByTestId('opening-mascot')).toHaveAttribute(
      'src',
      '/assets/branding/cooking-buddy-mascot-opening.webp',
    );
    expect(screen.getByTestId('opening-logo')).toHaveAttribute(
      'src',
      '/assets/branding/cooking-buddy-logo-hero.webp',
    );

    // Phase progression: 1.8s mascot -> 3.1s logo -> 4.5s reveal -> 5.45s non-interactive -> 6.0s unmount
    act(() => {
      vi.advanceTimersByTime(1800);
    });
    expect(overlay).toHaveAttribute('data-opening-phase', 'mascot');

    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(overlay).toHaveAttribute('data-opening-phase', 'logo');

    act(() => {
      vi.advanceTimersByTime(1400);
    });
    expect(overlay).toHaveAttribute('data-opening-phase', 'reveal');

    act(() => {
      vi.advanceTimersByTime(950);
    });
    expect(overlay).toHaveAttribute('data-interactive', 'false');
    expect(screen.queryByTestId('opening-skip-button')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(550);
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
  });

  it('does NOT start animations, consume timers, or mark handled while document.prerendering is true, and starts full 6s timeline upon prerenderingchange', () => {
    setDocumentLifecycleState({ visibilityState: 'hidden', prerendering: true });
    renderOpening('/');

    const overlay = screen.getByTestId('opening-experience');
    expect(overlay).toHaveAttribute('data-opening-active', 'false');
    expect(overlay).toHaveAttribute('data-opening-phase', 'pending');
    expect(overlay).not.toHaveClass('cb-opening-overlay--running');
    expect(screen.queryByTestId('opening-culinary-reel')).not.toBeInTheDocument();
    expect(hasHandledOpeningInDocument()).toBe(false);

    // Even if the browser prerenders in background for 10 seconds, nothing is consumed
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('opening-experience')).toHaveAttribute(
      'data-opening-active',
      'false',
    );
    expect(hasHandledOpeningInDocument()).toBe(false);

    // User presses Enter -> prerendered document activates and becomes visible
    setDocumentLifecycleState({ visibilityState: 'visible', prerendering: false });
    act(() => {
      document.dispatchEvent(new Event('prerenderingchange'));
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(overlay).toHaveAttribute('data-opening-active', 'true');
    expect(overlay).toHaveAttribute('data-opening-phase', 'reel');
    expect(overlay).toHaveClass('cb-opening-overlay--running');
    expect(screen.getByTestId('opening-culinary-reel')).toBeInTheDocument();
    expect(hasHandledOpeningInDocument()).toBe(true);

    // Full 6 seconds play from activation moment
    act(() => {
      vi.advanceTimersByTime(1800);
    });
    expect(overlay).toHaveAttribute('data-opening-phase', 'mascot');

    act(() => {
      vi.advanceTimersByTime(OPENING_TOTAL_DURATION_MS - 1800);
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
  });

  it('holds cleanly in pending state for a hidden background tab and starts full 6s timeline when tab becomes visible', () => {
    setDocumentLifecycleState({ visibilityState: 'hidden', prerendering: false });
    renderOpening('/');

    const overlay = screen.getByTestId('opening-experience');
    expect(overlay).toHaveAttribute('data-opening-active', 'false');
    expect(overlay).toHaveAttribute('data-opening-phase', 'pending');
    expect(hasHandledOpeningInDocument()).toBe(false);

    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(overlay).toHaveAttribute('data-opening-phase', 'pending');

    // Switch to tab
    setDocumentLifecycleState({ visibilityState: 'visible', prerendering: false });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(overlay).toHaveAttribute('data-opening-active', 'true');
    expect(overlay).toHaveAttribute('data-opening-phase', 'reel');

    act(() => {
      vi.advanceTimersByTime(OPENING_TOTAL_DURATION_MS);
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
  });

  it('does not replay within the same document, but replays after document state resets (genuine refresh)', () => {
    const first = renderOpening('/');
    expect(screen.getByTestId('opening-experience')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(OPENING_TOTAL_DURATION_MS);
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
    first.unmount();

    // Same document re-mount (internal SPA nav): does NOT replay
    const second = renderOpening('/');
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
    second.unmount();

    // Genuine document reload resets module memory: DOES replay
    resetOpeningDocumentStateForTest();
    renderOpening('/');
    expect(screen.getByTestId('opening-experience')).toBeInTheDocument();
  });

  it('skips on deep-linked routes and does not replay on subsequent internal navigation to /', () => {
    const deep = renderOpening('/recipes/cb-in-00001/cook');
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
    expect(hasHandledOpeningInDocument()).toBe(true);
    deep.unmount();

    renderOpening('/');
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
  });

  it('skips completely when prefers-reduced-motion is enabled', () => {
    mockReducedMotion(true);
    renderOpening('/');
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
    expect(hasHandledOpeningInDocument()).toBe(true);
  });

  it('dismisses smoothly on Skip button click and Escape key press', () => {
    const first = renderOpening('/');
    fireEvent.click(screen.getByTestId('opening-skip-button'));
    expect(screen.getByTestId('opening-experience')).toHaveAttribute(
      'data-opening-phase',
      'dismissing',
    );
    expect(screen.getByTestId('opening-experience')).toHaveAttribute('data-interactive', 'false');
    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
    first.unmount();

    resetOpeningDocumentStateForTest();
    renderOpening('/');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('opening-experience')).toHaveAttribute(
      'data-opening-phase',
      'dismissing',
    );
    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
  });

  it('unmounts cleanly upon tab restoration when wall-clock 6s deadline has elapsed, and does not restart on focus', () => {
    const baseNow = 1_700_000_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseNow);
    renderOpening('/');
    expect(screen.getByTestId('opening-experience')).toHaveAttribute('data-opening-active', 'true');

    nowSpy.mockReturnValue(baseNow + 7200);
    setDocumentLifecycleState({ visibilityState: 'visible', prerendering: false });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();

    // Subsequent focus / visibility events never restart the finished animation
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(screen.queryByTestId('opening-experience')).not.toBeInTheDocument();
  });

  it('handles restricted sessionStorage and broken assets gracefully without throwing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    renderOpening('/');
    const firstDishImg = screen
      .getByTestId('opening-culinary-reel')
      .querySelector('[data-opening-dish="food-001"] img');
    expect(firstDishImg).not.toBeNull();
    fireEvent.error(firstDishImg!);
    expect(
      screen
        .getByTestId('opening-culinary-reel')
        .querySelector('[data-opening-fallback="food-001"]'),
    ).toBeInTheDocument();

    fireEvent.error(screen.getByTestId('opening-mascot'));
    expect(screen.queryByTestId('opening-mascot')).not.toBeInTheDocument();

    fireEvent.error(screen.getByTestId('opening-logo'));
    expect(screen.queryByTestId('opening-logo')).not.toBeInTheDocument();
  });

  it('invokes onComplete strictly once across natural completion, Skip, Escape, reduced-motion, and deep-link paths', () => {
    // 1. Natural 6-second completion
    const onNatural = vi.fn();
    const first = renderOpening('/', onNatural);
    expect(onNatural).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(OPENING_TOTAL_DURATION_MS);
    });
    expect(onNatural).toHaveBeenCalledTimes(1);
    first.unmount();

    // 2. Skip button dismissal
    resetOpeningDocumentStateForTest();
    const onSkip = vi.fn();
    const second = renderOpening('/', onSkip);
    fireEvent.click(screen.getByTestId('opening-skip-button'));
    expect(onSkip).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(onSkip).toHaveBeenCalledTimes(1);
    second.unmount();

    // 3. Escape key dismissal
    resetOpeningDocumentStateForTest();
    const onEscape = vi.fn();
    const third = renderOpening('/', onEscape);
    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(onEscape).toHaveBeenCalledTimes(1);
    third.unmount();

    // 4. Reduced-motion immediate bypass
    resetOpeningDocumentStateForTest();
    mockReducedMotion(true);
    const onReduced = vi.fn();
    const fourth = renderOpening('/', onReduced);
    expect(onReduced).toHaveBeenCalledTimes(1);
    fourth.unmount();

    // 5. Deep-link immediate bypass
    resetOpeningDocumentStateForTest();
    mockReducedMotion(false);
    const onDeep = vi.fn();
    renderOpening('/recipes/cb-in-00001', onDeep);
    expect(onDeep).toHaveBeenCalledTimes(1);
  });
});
