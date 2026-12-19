import { useState } from 'react';
import { resolveIllustrationByAssetId, resolveRecipeIllustration } from '@/services/illustrations';
import { cn } from '@/utils/cn';
import {
  RecipePlaceholderImage,
  type RecipePlaceholderImageProps,
  type RecipePlaceholderKey,
} from './RecipePlaceholderImage';

export interface RecipeIllustrationProps {
  readonly recipeId?: string | null;
  readonly assetId?: string | null;
  readonly placeholderKey?: RecipePlaceholderKey | string;
  readonly aspectRatio?: NonNullable<RecipePlaceholderImageProps['aspectRatio']>;
  readonly label?: string;
  readonly sizes?: string;
  readonly priority?: boolean;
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
  className,
}: RecipeIllustrationProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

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

  if (!resolved || !resolved.available || !primarySrc || failedSrc === primarySrc) {
    return (
      <RecipePlaceholderImage
        placeholderKey={placeholderKey}
        aspectRatio={aspectRatio}
        label={label}
        className={className}
      />
    );
  }

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)]',
        ASPECT_CLASSES[aspectRatio],
        className,
      )}
    >
      <img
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
        onError={() => setFailedSrc(primarySrc)}
        className="h-full w-full object-cover object-center"
      />
    </div>
  );
}
