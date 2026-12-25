import { useEffect, useRef, useState } from 'react';
import { resolveIllustrationByAssetId, resolveRecipeIllustration } from '@/services/illustrations';
import { cn } from '@/utils/cn';
import {
  RecipePlaceholderImage,
  type RecipePlaceholderImageProps,
  type RecipePlaceholderKey,
} from './RecipePlaceholderImage';

export type IllustrationDisclosureMode = 'none' | 'badge' | 'caption';

export const AI_ILLUSTRATION_DISCLOSURE_LABEL = 'AI-generated illustration';

export const RECIPE_DETAILS_AI_DISCLOSURE_PREFIX = 'About this image:';
export const RECIPE_DETAILS_AI_DISCLOSURE_BODY =
  'This image is an AI-generated illustration created to visually represent the recipe. The actual dish you prepare may look different in appearance, presentation, or ingredients.';

export const MISSING_ILLUSTRATION_MESSAGE =
  'Illustration coming soon. The recipe instructions are ready for you!';

export interface RecipeIllustrationProps {
  readonly recipeId?: string | null;
  readonly assetId?: string | null;
  readonly placeholderKey?: RecipePlaceholderKey | string;
  readonly aspectRatio?: NonNullable<RecipePlaceholderImageProps['aspectRatio']>;
  readonly label?: string;
  readonly sizes?: string;
  readonly priority?: boolean;
  /**
   * Optional AI-generated illustration disclosure shown strictly when a real recipe
   * illustration asset is active (never rendered for generic placeholder fallbacks).
   * - `badge`: short "AI-generated illustration" pill (standard recipe cards & Featured Collections).
   * - `caption`: expanded "About this image: ..." note rendered beneath Recipe Details hero once loaded.
   */
  readonly disclosure?: IllustrationDisclosureMode;
  readonly disclosureClassName?: string;
  /**
   * When true, shows a subtle "Illustration coming soon..." note ONLY when the recipe genuinely
   * has no illustration asset available (never while loading or after an image load error).
   */
  readonly showMissingIllustrationMessage?: boolean;
  readonly className?: string;
}

const ASPECT_CLASSES: Record<NonNullable<RecipeIllustrationProps['aspectRatio']>, string> = {
  '4/3': 'aspect-[4/3]',
  square: 'aspect-square',
  '16/9': 'aspect-video',
};

const DEFAULT_SIZES: Record<NonNullable<RecipeIllustrationProps['aspectRatio']>, string> = {
  '4/3': '(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 360px',
  square: '112px',
  '16/9': '(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 360px',
};

/**
 * Central local-first recipe illustration renderer:
 * `recipeId (or assetId) -> standalone illustration mapping -> local responsive WebP asset`
 * with seamless automatic fallback to `RecipePlaceholderImage` when an asset is pending,
 * unmapped, or fails to decode.
 */
export function RecipeIllustration({
  recipeId,
  assetId,
  placeholderKey = 'placeholder-indian',
  aspectRatio = '4/3',
  label,
  sizes,
  priority = false,
  disclosure = 'none',
  disclosureClassName,
  showMissingIllustrationMessage = false,
  className,
}: RecipeIllustrationProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const resolved = recipeId
    ? resolveRecipeIllustration(recipeId)
    : assetId
      ? resolveIllustrationByAssetId(assetId)
      : null;

  const primarySrc = resolved
    ? aspectRatio === 'square'
      ? resolved.src384
      : resolved.src768
    : null;

  const hasAvailableAsset = Boolean(resolved && resolved.available && primarySrc);
  const hasLoadFailed = Boolean(primarySrc && failedSrc === primarySrc);
  const isImageLoaded = Boolean(primarySrc && loadedSrc === primarySrc);

  // Detect already-cached images on mount without triggering synchronous setState in effect
  useEffect(() => {
    const node = imgRef.current;
    if (!hasAvailableAsset || !primarySrc || !node || !node.complete || node.naturalWidth <= 0) {
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoadedSrc(primarySrc);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasAvailableAsset, primarySrc]);

  // State 1: Genuinely no illustration asset available for this recipe
  if (!hasAvailableAsset || !resolved || !primarySrc) {
    const placeholder = (
      <RecipePlaceholderImage
        placeholderKey={placeholderKey}
        aspectRatio={aspectRatio}
        label={label}
        className={className}
      />
    );

    if (showMissingIllustrationMessage) {
      return (
        <figure className="m-0">
          {placeholder}
          <figcaption
            data-testid="missing-illustration-message"
            className="mt-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)]/85 px-3 py-2 text-center text-xs leading-relaxed text-[var(--color-text-secondary)]"
          >
            {MISSING_ILLUSTRATION_MESSAGE}
          </figcaption>
        </figure>
      );
    }

    return placeholder;
  }

  // State 4: Existing illustration failed to load -> retain plain fallback without coming-soon or AI label
  if (hasLoadFailed) {
    return (
      <RecipePlaceholderImage
        placeholderKey={placeholderKey}
        aspectRatio={aspectRatio}
        label={label}
        className={className}
      />
    );
  }

  const imageFrame = (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)]',
        ASPECT_CLASSES[aspectRatio],
        className,
      )}
    >
      <img
        ref={imgRef}
        src={primarySrc}
        srcSet={resolved.srcSet}
        sizes={sizes ?? DEFAULT_SIZES[aspectRatio]}
        width={aspectRatio === 'square' ? 384 : resolved.width}
        height={aspectRatio === 'square' ? 288 : resolved.height}
        alt={label ?? ''}
        aria-hidden={label ? undefined : true}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : undefined}
        data-illustration-asset={resolved.assetId}
        onLoad={() => setLoadedSrc(primarySrc)}
        onError={() => setFailedSrc(primarySrc)}
        className="h-full w-full object-cover object-center"
      />
      {disclosure === 'badge' && (
        <span
          data-testid="ai-illustration-disclosure"
          data-disclosure-mode="badge"
          className={cn(
            'pointer-events-none absolute right-2 bottom-2 z-[1] inline-flex items-center rounded-[var(--radius-pill)] border border-[rgba(255,250,242,0.45)] bg-[rgba(45,30,23,0.68)] px-2 py-0.5 text-[10px] leading-tight font-medium tracking-[0.01em] text-[#FFFBF4] shadow-[0_1px_3px_rgba(24,15,10,0.28)] backdrop-blur-[3px]',
            disclosureClassName,
          )}
        >
          {AI_ILLUSTRATION_DISCLOSURE_LABEL}
        </span>
      )}
    </div>
  );

  // State 2 (loading) & State 3 (loaded) for Recipe Details expanded caption disclosure
  if (disclosure === 'caption') {
    return (
      <figure className="m-0">
        {imageFrame}
        {isImageLoaded && (
          <figcaption
            data-testid="ai-illustration-disclosure"
            data-disclosure-mode="caption"
            className={cn(
              'mt-2 text-left text-xs leading-relaxed text-[var(--color-text-muted)]',
              disclosureClassName,
            )}
          >
            <strong className="font-semibold text-[var(--color-text-secondary)]">
              {RECIPE_DETAILS_AI_DISCLOSURE_PREFIX}
            </strong>{' '}
            {RECIPE_DETAILS_AI_DISCLOSURE_BODY}
          </figcaption>
        )}
      </figure>
    );
  }

  return imageFrame;
}
