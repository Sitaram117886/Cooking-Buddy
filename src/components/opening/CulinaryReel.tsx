import { useState } from 'react';
import { OPENING_REEL_DISHES, type ReelLandingSlot } from './openingAssets';
import { cn } from '@/utils/cn';

const SLOT_VISUAL_CLASSES: Record<ReelLandingSlot, string> = {
  scroll: 'scale-[0.82] opacity-65 z-0',
  'far-left': 'scale-[0.72] opacity-[0.40] z-[1]',
  'near-left': 'scale-[0.88] opacity-[0.72] z-[5]',
  center:
    'scale-[1.20] opacity-100 z-20 ring-2 ring-[var(--color-accent-primary)]/25 shadow-[var(--shadow-elevated)]',
  'near-right': 'scale-[0.88] opacity-[0.72] z-[5]',
  'far-right': 'scale-[0.72] opacity-[0.40] z-[1]',
};

/**
 * Phase 1 (0–1s): Continuous horizontal 11-dish culinary jackpot reel.
 * Decelerates smoothly onto the exact five-dish final arrangement centered on
 * Layered Saffron Biryani (`food-034`), with progressive size and opacity falloff.
 */
export function CulinaryReel() {
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());

  const handleImageError = (assetId: string) => {
    setFailedIds((prev) => {
      if (prev.has(assetId)) return prev;
      const next = new Set(prev);
      next.add(assetId);
      return next;
    });
  };

  return (
    <div
      aria-hidden="true"
      data-testid="opening-culinary-reel"
      className="cb-opening-reel-stage pointer-events-none relative mx-auto flex w-full items-center overflow-hidden py-8 sm:py-12"
    >
      <div className="cb-opening-reel-track relative left-1/2 flex items-center">
        {OPENING_REEL_DISHES.map((dish) => {
          const isFailed = failedIds.has(dish.assetId);
          const isCenter = dish.landingSlot === 'center';

          return (
            <div
              key={dish.assetId}
              data-opening-dish={dish.assetId}
              data-opening-slot={dish.landingSlot}
              className={cn(
                'cb-opening-reel-card shrink-0 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-1 shadow-[var(--shadow-subtle)] sm:rounded-[var(--radius-xl)] sm:p-1.5',
                SLOT_VISUAL_CLASSES[dish.landingSlot],
              )}
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-[calc(var(--radius-lg)-3px)] bg-[var(--cb-beige-100)] sm:rounded-[calc(var(--radius-xl)-5px)]">
                {isFailed ? (
                  <div
                    data-opening-fallback={dish.assetId}
                    className="h-full w-full bg-[image:var(--bg-card-gradient)]"
                  />
                ) : (
                  <img
                    src={dish.src384}
                    srcSet={isCenter ? `${dish.src384} 384w, ${dish.src768} 768w` : undefined}
                    sizes={isCenter ? '(min-width: 640px) 260px, 120px' : undefined}
                    alt=""
                    width={384}
                    height={288}
                    loading="eager"
                    decoding="async"
                    draggable={false}
                    onError={() => handleImageError(dish.assetId)}
                    className="h-full w-full object-cover select-none"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
