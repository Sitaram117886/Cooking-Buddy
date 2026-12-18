export const APP_NAME = 'Cooking Buddy' as const;
export const APP_TAGLINE = 'Your friendly companion in the kitchen.' as const;
/** Mirrors `version` in package.json (no fabricated release string). */
export const APP_VERSION = '1.0.0' as const;

export const VIEWPORT_BREAKPOINTS = {
  mobileMax: 639,
  tabletMin: 640,
  laptopMin: 1024,
  desktopMin: 1440,
  contentMaxWidth: 1280,
} as const;
