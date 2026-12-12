import { useEffect, useRef, useState } from 'react';
import { Container } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface RecipeSectionNavItem {
  readonly id: 'overview' | 'ingredients' | 'allergy-information' | 'instructions';
  readonly label: string;
}

/** Exact Blueprint §5.4 / S6-D1 section order. */
const RECIPE_DETAIL_SECTIONS: readonly RecipeSectionNavItem[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'ingredients', label: 'Ingredients' },
  { id: 'allergy-information', label: 'Allergy Information' },
  { id: 'instructions', label: 'Instructions' },
] as const;

export interface StickySectionNavProps {
  onOffsetChange?: (totalOffsetPx: number) => void;
}

/**
 * Sticky 4-section navigation bar calibrated beneath the global sticky `<header>` (S6-D1).
 * - Measures global `<header>` dynamically via ResizeObserver to handle wrapped tablet headers (640–1023px).
 * - Horizontally scrollable on narrow viewports with >=44px touch targets.
 * - Highlights active section via IntersectionObserver and respects `prefers-reduced-motion`.
 */
export function StickySectionNav({ onOffsetChange }: StickySectionNavProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const manualJumpLockedRef = useRef(false);
  const manualJumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [headerHeight, setHeaderHeight] = useState(64);
  const [activeId, setActiveId] = useState<RecipeSectionNavItem['id']>('overview');

  useEffect(() => {
    return () => {
      if (manualJumpTimerRef.current !== null) {
        clearTimeout(manualJumpTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const headerEl = document.querySelector('header');
    const navEl = navRef.current;

    const measure = () => {
      const nextHeader = headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 64;
      const resolvedHeader = nextHeader > 0 ? nextHeader : 64;
      const nextNav = navEl ? Math.ceil(navEl.getBoundingClientRect().height) : 52;
      const resolvedNav = nextNav > 0 ? nextNav : 52;
      setHeaderHeight(resolvedHeader);
      onOffsetChange?.(resolvedHeader + resolvedNav + 16);
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    if (headerEl) observer.observe(headerEl);
    if (navEl) observer.observe(navEl);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [onOffsetChange]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const elements = RECIPE_DETAIL_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (elements.length === 0) {
      return;
    }

    const visibleRatios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRatios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let bestId: RecipeSectionNavItem['id'] | null = null;
        let bestRatio = 0;
        for (const section of RECIPE_DETAIL_SECTIONS) {
          const ratio = visibleRatios.get(section.id) ?? 0;
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = section.id;
          }
        }
        if (bestId && !manualJumpLockedRef.current) {
          setActiveId(bestId);
        }
      },
      {
        rootMargin: `-${headerHeight + 60}px 0px -55% 0px`,
        threshold: [0, 0.15, 0.4, 0.75],
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [headerHeight]);

  const handleJump = (sectionId: RecipeSectionNavItem['id']) => {
    manualJumpLockedRef.current = true;
    if (manualJumpTimerRef.current !== null) {
      clearTimeout(manualJumpTimerRef.current);
    }
    manualJumpTimerRef.current = setTimeout(() => {
      manualJumpLockedRef.current = false;
    }, 700);
    setActiveId(sectionId);
    const target = document.getElementById(sectionId);
    if (!target || typeof target.scrollIntoView !== 'function') {
      return;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return (
    <nav
      ref={navRef}
      aria-label="Recipe sections"
      style={{ top: `${headerHeight}px` }}
      className="sticky z-20 border-b border-[var(--color-border-subtle)] bg-[var(--color-canvas)]/95 backdrop-blur-sm"
    >
      <Container>
        <ul className="-mx-2 flex items-center gap-1 overflow-x-auto px-2 py-1.5 sm:gap-2">
          {RECIPE_DETAIL_SECTIONS.map((section) => {
            const isActive = activeId === section.id;
            return (
              <li key={section.id} className="shrink-0">
                <a
                  href={`#${section.id}`}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    handleJump(section.id);
                  }}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-[var(--radius-pill)] px-3.5 py-2 text-sm font-medium whitespace-nowrap no-underline transition-colors duration-[var(--motion-fast)]',
                    isActive
                      ? 'bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] shadow-[var(--shadow-subtle)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
                  )}
                >
                  {section.label}
                </a>
              </li>
            );
          })}
        </ul>
      </Container>
    </nav>
  );
}
