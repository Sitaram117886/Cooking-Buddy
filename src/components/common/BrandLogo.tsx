import { APP_NAME } from '@/constants/app';
import { cn } from '@/utils/cn';

export type BrandLogoVariant = 'nav' | 'hero';

export interface BrandLogoProps {
  readonly variant: BrandLogoVariant;
  /**
   * When true, marks the image decorative (`alt=""`, `aria-hidden="true"`) so a surrounding
   * heading can expose a single clean screen-reader label without duplicate announcements.
   */
  readonly decorative?: boolean;
  readonly className?: string;
}

const LOGO_ASSETS: Record<
  BrandLogoVariant,
  {
    readonly src: string;
    readonly width: number;
    readonly height: number;
    readonly sizeClasses: string;
    readonly testId: string;
  }
> = {
  nav: {
    src: '/assets/branding/cooking-buddy-logo-nav.webp',
    width: 202,
    height: 160,
    sizeClasses: 'h-11 w-auto sm:h-[52px]',
    testId: 'brand-logo-nav',
  },
  hero: {
    src: '/assets/branding/cooking-buddy-logo-hero.webp',
    width: 774,
    height: 612,
    sizeClasses: 'h-[124px] w-auto lg:h-[156px]',
    testId: 'brand-logo-hero',
  },
};

/**
 * Official V1.0 Cooking Buddy brand logo (complete chef mascot + handwritten wordmark).
 * Renders the approved local transparent WebP asset with preserved original aspect ratio.
 */
export function BrandLogo({ variant, decorative = false, className }: BrandLogoProps) {
  const asset = LOGO_ASSETS[variant];

  return (
    <img
      src={asset.src}
      alt={decorative ? '' : APP_NAME}
      aria-hidden={decorative ? true : undefined}
      width={asset.width}
      height={asset.height}
      loading="eager"
      decoding="async"
      draggable={false}
      data-brand-logo={variant}
      data-testid={asset.testId}
      className={cn('shrink-0 object-contain select-none', asset.sizeClasses, className)}
    />
  );
}
