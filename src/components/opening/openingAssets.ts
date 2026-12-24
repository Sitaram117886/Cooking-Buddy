export type ReelLandingSlot =
  'scroll' | 'far-left' | 'near-left' | 'center' | 'near-right' | 'far-right';

export interface OpeningReelDish {
  readonly assetId: string;
  readonly name: string;
  readonly src384: string;
  readonly src768: string;
  readonly landingSlot: ReelLandingSlot;
}

function getBase(): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return base.endsWith('/') ? base : `${base}/`;
}

function makeDish(
  assetId: string,
  name: string,
  landingSlot: ReelLandingSlot = 'scroll',
): OpeningReelDish {
  const base = getBase();
  return {
    assetId,
    name,
    src384: `${base}assets/illustrations/384/${assetId}.webp`,
    src768: `${base}assets/illustrations/768/${assetId}.webp`,
    landingSlot,
  };
}

/**
 * Approved curated 11-dish sequence for Phase 1 (0–1s Culinary Jackpot Reel).
 * Indices 6..10 form the exact five-dish resting arrangement centered on Saffron Biryani.
 */
export const OPENING_REEL_DISHES: readonly OpeningReelDish[] = [
  makeDish('food-001', 'Yellow Tadka Dal'),
  makeDish('food-008', 'Palak Paneer'),
  makeDish('food-045', 'Khaman Dhokla'),
  makeDish('food-026', 'Indian Chicken Curry'),
  makeDish('food-038', 'Stir-Fried Rice'),
  makeDish('food-047', 'Kanda Poha'),
  makeDish('food-043', 'Steamed Idli', 'far-left'),
  makeDish('food-002', 'Paneer Gravy', 'near-left'),
  makeDish('food-034', 'Layered Saffron Biryani', 'center'),
  makeDish('food-039', 'Crispy Golden Dosa', 'near-right'),
  makeDish('food-004', 'Dal Makhani', 'far-right'),
] as const;

export const OPENING_MASCOT_ASSET = {
  src: `${getBase()}assets/branding/cooking-buddy-mascot-opening.webp`,
  width: 553,
  height: 560,
} as const;

export const OPENING_LOGO_ASSET = {
  src: `${getBase()}assets/branding/cooking-buddy-logo-hero.webp`,
  width: 774,
  height: 612,
} as const;

function decodeImage(src: string): Promise<void> {
  if (typeof Image === 'undefined') {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => resolve())
          .catch(() => resolve());
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

/**
 * Best-effort non-blocking asset preloader with a hard timeout cap so slow networks
 * or missing assets never freeze the opening animation or homepage.
 */
export function preloadOpeningAssets(isWideViewport: boolean, timeoutMs = 260): Promise<void> {
  const urls = [
    OPENING_MASCOT_ASSET.src,
    OPENING_LOGO_ASSET.src,
    ...OPENING_REEL_DISHES.map((dish) =>
      isWideViewport && dish.landingSlot === 'center' ? dish.src768 : dish.src384,
    ),
  ];

  const allDecoded = Promise.allSettled(urls.map(decodeImage)).then(() => undefined);
  const timer = new Promise<void>((resolve) => {
    setTimeout(resolve, timeoutMs);
  });

  return Promise.race([allDecoded, timer]);
}
