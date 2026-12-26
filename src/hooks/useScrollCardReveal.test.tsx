import { StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollCardReveal } from './useScrollCardReveal';

type ObserverCallback = IntersectionObserverCallback;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: ObserverCallback;
  observed = new Set<Element>();

  constructor(cb: ObserverCallback) {
    this.callback = cb;
    MockIntersectionObserver.instances.push(this);
  }

  observe(el: Element) {
    this.observed.add(el);
  }

  unobserve(el: Element) {
    this.observed.delete(el);
  }

  disconnect() {
    this.observed.clear();
  }

  trigger(entries: Array<Partial<IntersectionObserverEntry> & { target: Element }>) {
    const normalized = entries.map(
      (entry) =>
        ({
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 0, bottom: 100, left: 0, right: 100, width: 100, height: 100 },
          rootBounds: { top: 0, bottom: 800, left: 0, right: 1280, width: 1280, height: 800 },
          ...entry,
        }) as IntersectionObserverEntry,
    );
    this.callback(normalized, this as unknown as IntersectionObserver);
  }
}

function CardGridHarness({
  ids,
  scopeKey = 'default',
  ready = true,
}: {
  ids: string[];
  scopeKey?: string;
  ready?: boolean;
}) {
  const { registerCard } = useScrollCardReveal({ scopeKey, ready });
  return (
    <div>
      {ids.map((id) => (
        <div key={id} data-testid={`card-${id}`} ref={registerCard} className="cb-scroll-card">
          {id}
        </div>
      ))}
    </div>
  );
}

describe('useScrollCardReveal', () => {
  const originalIO = globalThis.IntersectionObserver;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    MockIntersectionObserver.instances = [];
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }));
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('keeps initial in-view cards immediately visible, staggers scrolling down left-to-right, and reverses on scroll up', () => {
    render(<CardGridHarness ids={['1', '2', '3', '4', '5', '6']} />);
    const io = MockIntersectionObserver.instances[0]!;
    const cards = ['1', '2', '3', '4', '5', '6'].map((id) => screen.getByTestId(`card-${id}`));

    // Initial pass: Row 1 (cards 1-3) is already in view; Row 2 (cards 4-6) is below viewport
    act(() => {
      io.trigger([
        {
          target: cards[0]!,
          isIntersecting: true,
          intersectionRatio: 1,
          boundingClientRect: { top: 100, bottom: 300, left: 0 } as DOMRectReadOnly,
        },
        {
          target: cards[1]!,
          isIntersecting: true,
          intersectionRatio: 1,
          boundingClientRect: { top: 100, bottom: 300, left: 320 } as DOMRectReadOnly,
        },
        {
          target: cards[2]!,
          isIntersecting: true,
          intersectionRatio: 1,
          boundingClientRect: { top: 100, bottom: 300, left: 640 } as DOMRectReadOnly,
        },
        {
          target: cards[3]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 920, bottom: 1120, left: 640 } as DOMRectReadOnly,
        },
        {
          target: cards[4]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 920, bottom: 1120, left: 0 } as DOMRectReadOnly,
        },
        {
          target: cards[5]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 920, bottom: 1120, left: 320 } as DOMRectReadOnly,
        },
      ]);
    });

    // Row 1 starts immediately visible with 0ms delay (no replay)
    expect(cards[0]!.dataset.reveal).toBe('visible');
    expect(cards[0]!.dataset.revealInstant).toBe('true');
    expect(cards[3]!.dataset.reveal).toBe('hidden-below');

    // Scroll down: Row 2 enters out of DOM order visually -> must stagger by visual `left` (0 -> 320 -> 640)
    act(() => {
      io.trigger([
        {
          target: cards[3]!,
          isIntersecting: true,
          intersectionRatio: 0.4,
          boundingClientRect: { top: 620, bottom: 820, left: 640 } as DOMRectReadOnly,
        },
        {
          target: cards[4]!,
          isIntersecting: true,
          intersectionRatio: 0.4,
          boundingClientRect: { top: 620, bottom: 820, left: 0 } as DOMRectReadOnly,
        },
        {
          target: cards[5]!,
          isIntersecting: true,
          intersectionRatio: 0.4,
          boundingClientRect: { top: 620, bottom: 820, left: 320 } as DOMRectReadOnly,
        },
      ]);
    });

    expect(cards[4]!.dataset.reveal).toBe('visible');
    expect(cards[4]!.style.getPropertyValue('--cb-reveal-delay')).toBe('0ms');
    expect(cards[5]!.style.getPropertyValue('--cb-reveal-delay')).toBe('55ms');
    expect(cards[3]!.style.getPropertyValue('--cb-reveal-delay')).toBe('110ms');

    // Scroll slightly while cards[4] stays intersecting -> must NOT replay or change delay
    act(() => {
      io.trigger([
        {
          target: cards[5]!,
          isIntersecting: true,
          intersectionRatio: 0.8,
          boundingClientRect: { top: 500, bottom: 700, left: 320 } as DOMRectReadOnly,
        },
      ]);
    });
    expect(cards[5]!.dataset.reveal).toBe('visible');
    expect(cards[5]!.style.getPropertyValue('--cb-reveal-delay')).toBe('55ms');

    // Scroll up: Row 2 exits below viewport -> reverses to hidden-below with right-to-left stagger
    act(() => {
      io.trigger([
        {
          target: cards[4]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 860, bottom: 1060, left: 0 } as DOMRectReadOnly,
        },
        {
          target: cards[5]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 860, bottom: 1060, left: 320 } as DOMRectReadOnly,
        },
        {
          target: cards[3]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: 860, bottom: 1060, left: 640 } as DOMRectReadOnly,
        },
      ]);
    });

    expect(cards[3]!.dataset.reveal).toBe('hidden-below');
    expect(cards[3]!.style.getPropertyValue('--cb-reveal-delay')).toBe('0ms');
    expect(cards[5]!.style.getPropertyValue('--cb-reveal-delay')).toBe('45ms');
    expect(cards[4]!.style.getPropertyValue('--cb-reveal-delay')).toBe('90ms');

    // Row 1 exits above then re-enters from above when scrolling up -> downward glide with reversed stagger
    act(() => {
      io.trigger([
        {
          target: cards[0]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: -220, bottom: -20, left: 0 } as DOMRectReadOnly,
        },
        {
          target: cards[1]!,
          isIntersecting: false,
          intersectionRatio: 0,
          boundingClientRect: { top: -220, bottom: -20, left: 320 } as DOMRectReadOnly,
        },
      ]);
    });
    expect(cards[0]!.dataset.reveal).toBe('hidden-above');
    expect(cards[1]!.dataset.reveal).toBe('hidden-above');

    act(() => {
      io.trigger([
        {
          target: cards[0]!,
          isIntersecting: true,
          intersectionRatio: 0.4,
          boundingClientRect: { top: 20, bottom: 220, left: 0 } as DOMRectReadOnly,
        },
        {
          target: cards[1]!,
          isIntersecting: true,
          intersectionRatio: 0.4,
          boundingClientRect: { top: 20, bottom: 220, left: 320 } as DOMRectReadOnly,
        },
      ]);
    });
    expect(cards[1]!.dataset.reveal).toBe('visible');
    expect(cards[1]!.style.getPropertyValue('--cb-reveal-delay')).toBe('0ms');
    expect(cards[0]!.style.getPropertyValue('--cb-reveal-delay')).toBe('45ms');
  });

  it('re-observes and reveals newly appended pagination chunks and filter changes cleanly under React StrictMode', () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(
        <StrictMode>
          <CardGridHarness ids={['1', '2', '3']} scopeKey="scope-a" />
        </StrictMode>,
      );

      // StrictMode creates and cleans up one observer, then keeps the second live observer
      const activeIo =
        MockIntersectionObserver.instances[MockIntersectionObserver.instances.length - 1]!;
      expect(activeIo.observed.size).toBe(3);

      // Prime observer via rAF
      act(() => {
        vi.runAllTimers();
      });

      // Append chunk 2 inside the SAME scope -> StrictMode double-invokes ref callbacks & cleanup!
      rerender(
        <StrictMode>
          <CardGridHarness ids={['1', '2', '3', '4', '5', '6']} scopeKey="scope-a" />
        </StrictMode>,
      );

      const card4 = screen.getByTestId('card-4');
      const card5 = screen.getByTestId('card-5');
      const card6 = screen.getByTestId('card-6');

      // Every chunk 2 card MUST still be actively observed after StrictMode ref cleanup+remount
      expect(activeIo.observed.has(card4)).toBe(true);
      expect(activeIo.observed.has(card5)).toBe(true);
      expect(activeIo.observed.has(card6)).toBe(true);

      // IntersectionObserver delivers chunk 2 entering the viewport -> must transition to visible
      act(() => {
        activeIo.trigger([
          {
            target: card4,
            isIntersecting: true,
            intersectionRatio: 0.5,
            boundingClientRect: { top: 600, bottom: 800, left: 0 } as DOMRectReadOnly,
          },
          {
            target: card5,
            isIntersecting: true,
            intersectionRatio: 0.5,
            boundingClientRect: { top: 600, bottom: 800, left: 320 } as DOMRectReadOnly,
          },
          {
            target: card6,
            isIntersecting: true,
            intersectionRatio: 0.5,
            boundingClientRect: { top: 600, bottom: 800, left: 640 } as DOMRectReadOnly,
          },
        ]);
        vi.runAllTimers();
      });

      expect(card4.dataset.reveal).toBe('visible');
      expect(card5.dataset.reveal).toBe('visible');
      expect(card6.dataset.reveal).toBe('visible');

      // Switch filter (`scopeKey` changes) with overlapping/reused card IDs -> must reset visible
      rerender(
        <StrictMode>
          <CardGridHarness ids={['1', '4', '7']} scopeKey="scope-b" />
        </StrictMode>,
      );

      const nextIo =
        MockIntersectionObserver.instances[MockIntersectionObserver.instances.length - 1]!;
      expect(nextIo.observed.size).toBe(3);
      expect(screen.getByTestId('card-1').dataset.reveal).toBe('visible');
      expect(screen.getByTestId('card-4').dataset.reveal).toBe('visible');
      expect(screen.getByTestId('card-7').dataset.reveal).toBe('visible');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps all cards immediately visible without hiding when prefers-reduced-motion is active', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }));

    render(<CardGridHarness ids={['1', '2']} />);
    expect(MockIntersectionObserver.instances).toHaveLength(0);
    expect(screen.getByTestId('card-1').dataset.reveal).toBe('visible');
    expect(screen.getByTestId('card-2').dataset.reveal).toBe('visible');
  });
});
