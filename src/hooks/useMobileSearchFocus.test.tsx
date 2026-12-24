import { useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileSearchFocus } from './useMobileSearchFocus';

function mockMatchMedia(mobileMatches: boolean, reducedMotion = false) {
  const listeners = new Set<() => void>();
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const matches = query.includes('prefers-reduced-motion')
      ? reducedMotion
      : query.includes('max-width: 639px')
        ? mobileMatches
        : false;
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: (_event: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') listeners.add(listener as () => void);
      },
      removeEventListener: (_event: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') listeners.delete(listener as () => void);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
  });
}

function PageSearchHarness() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState('');
  const focus = useMobileSearchFocus({
    containerRef,
    isSuggestionsOpen: value.length > 0,
  });

  return (
    <div>
      <header data-testid="sticky-header">Cooking Buddy</header>
      <div ref={containerRef} data-testid="search-wrapper">
        <input
          type="search"
          aria-label="Test search"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={focus.handleFocus}
          onBlur={focus.handleBlur}
        />
        <output data-testid="max-height">{focus.suggestionMaxHeight ?? 'none'}</output>
      </div>
    </div>
  );
}

function OverlaySearchHarness() {
  const containerRef = useRef<HTMLDivElement>(null);
  const focus = useMobileSearchFocus({
    containerRef,
    isSuggestionsOpen: true,
  });

  return (
    <div role="dialog" aria-modal="true" aria-label="Test overlay">
      <div data-overlay-scroll-body="true" data-testid="overlay-body">
        <div ref={containerRef} data-testid="overlay-search-wrapper">
          <input
            type="search"
            aria-label="Overlay search"
            onFocus={focus.handleFocus}
            onBlur={focus.handleBlur}
          />
          <output data-testid="overlay-max-height">{focus.suggestionMaxHeight ?? 'none'}</output>
        </div>
      </div>
    </div>
  );
}

describe('useMobileSearchFocus & useVisualViewport (Unit 3 Requirement D)', () => {
  const originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const originalRaf = window.requestAnimationFrame;
  const originalCancelRaf = window.cancelAnimationFrame;

  beforeEach(() => {
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      cb(performance.now());
      return 1;
    };
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCancelRaf;
    if (originalVisualViewport) {
      Object.defineProperty(window, 'visualViewport', originalVisualViewport);
    } else {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('remains completely inactive on desktop (>=640px): zero scroll calls and undefined suggestionMaxHeight', () => {
    mockMatchMedia(false);
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    render(<PageSearchHarness />);
    const input = screen.getByRole('searchbox', { name: 'Test search' });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'paneer' } });

    expect(scrollSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('max-height')).toHaveTextContent('none');
  });

  it('positions page search below sticky header once on mobile focus, adapts maxHeight via visualViewport, and never jumps during typing', () => {
    mockMatchMedia(true, false);
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    const vvListeners: Record<string, Array<() => void>> = { resize: [], scroll: [] };
    const mockVv = {
      height: 844,
      width: 390,
      offsetTop: 0,
      addEventListener: (event: string, fn: () => void) => {
        vvListeners[event]?.push(fn);
      },
      removeEventListener: (event: string, fn: () => void) => {
        const list = vvListeners[event];
        if (list) {
          const idx = list.indexOf(fn);
          if (idx >= 0) list.splice(idx, 1);
        }
      },
    };
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: mockVv,
    });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });

    render(<PageSearchHarness />);
    const header = screen.getByTestId('sticky-header');
    const wrapper = screen.getByTestId('search-wrapper');
    const input = screen.getByRole('searchbox', { name: 'Test search' });

    vi.spyOn(header, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 64,
      height: 64,
      left: 0,
      right: 390,
      width: 390,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue({
      top: 320,
      bottom: 368,
      height: 48,
      left: 16,
      right: 374,
      width: 358,
      x: 16,
      y: 320,
      toJSON: () => ({}),
    });

    fireEvent.focus(input);

    // Positioned once to place wrapper 12px below 64px sticky header (delta = 320 - 76 = 244)
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenCalledWith({ top: 244, behavior: 'smooth' });

    // Typing multiple characters does NOT trigger additional page scroll calls
    fireEvent.change(input, { target: { value: 'p' } });
    fireEvent.change(input, { target: { value: 'pa' } });
    fireEvent.change(input, { target: { value: 'pan' } });
    fireEvent.change(input, { target: { value: 'paneer' } });
    expect(scrollSpy).toHaveBeenCalledTimes(1);

    // Simulate mobile keyboard opening: visualViewport shrinks to 420px & wrapper sits near top (top: 76, bottom: 124)
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue({
      top: 76,
      bottom: 124,
      height: 48,
      left: 16,
      right: 374,
      width: 358,
      x: 16,
      y: 76,
      toJSON: () => ({}),
    });
    act(() => {
      mockVv.height = 420;
      for (const fn of vvListeners.resize ?? []) fn();
    });

    // Available space = 420 - 124 - 16 = 280px
    expect(screen.getByTestId('max-height')).toHaveTextContent('280');

    // Blur clears dynamic maxHeight without triggering any scroll jump
    fireEvent.blur(input);
    expect(screen.getByTestId('max-height')).toHaveTextContent('none');
    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });

  it('scrolls enclosing overlay scroll container rather than window inside dialogs/sheets', () => {
    mockMatchMedia(true, true);
    const windowScrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    render(<OverlaySearchHarness />);
    const body = screen.getByTestId('overlay-body');
    const wrapper = screen.getByTestId('overlay-search-wrapper');
    const input = screen.getByRole('searchbox', { name: 'Overlay search' });

    const bodyScrollSpy = vi.fn();
    body.scrollTo = bodyScrollSpy;
    Object.defineProperty(body, 'scrollTop', { configurable: true, value: 40, writable: true });

    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 600,
      height: 500,
      left: 0,
      right: 390,
      width: 390,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue({
      top: 340,
      bottom: 384,
      height: 44,
      left: 16,
      right: 374,
      width: 358,
      x: 16,
      y: 340,
      toJSON: () => ({}),
    });

    fireEvent.focus(input);

    // Reduced motion enabled -> instant 'auto' scroll inside overlay body; zero window scroll
    expect(windowScrollSpy).not.toHaveBeenCalled();
    expect(bodyScrollSpy).toHaveBeenCalledTimes(1);
    expect(bodyScrollSpy).toHaveBeenCalledWith({ top: 268, behavior: 'auto' });
  });

  it('falls back gracefully when window.visualViewport is unavailable', () => {
    mockMatchMedia(true, false);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    render(<PageSearchHarness />);
    const wrapper = screen.getByTestId('search-wrapper');
    const input = screen.getByRole('searchbox', { name: 'Test search' });

    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue({
      top: 76,
      bottom: 124,
      height: 48,
      left: 16,
      right: 374,
      width: 358,
      x: 16,
      y: 76,
      toJSON: () => ({}),
    });

    fireEvent.focus(input);

    // Fallback caps suggestion height to 45% of innerHeight (360px) so suggestions stay reachable
    expect(screen.getByTestId('max-height')).toHaveTextContent('360');
  });
});
