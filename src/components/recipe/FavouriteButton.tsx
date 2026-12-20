import { Heart } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface FavouriteButtonProps {
  recipeName: string;
  isFavourite: boolean;
  isPending?: boolean;
  onToggle: () => void;
  compactOnMobile?: boolean;
  className?: string;
}

/**
 * Accessible Favourite toggle for RecipeCard's action slot (Blueprint §5.2, S4-D6).
 * Uses 44x44px touch target by default, with a compact 32x32px mobile option for 2-column
 * compact search/discovery cards (UX-D6) while preserving full 44x44px size on sm+.
 */
export function FavouriteButton({
  recipeName,
  isFavourite,
  isPending = false,
  onToggle,
  compactOnMobile = false,
  className,
}: FavouriteButtonProps) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      disabled={isPending}
      aria-pressed={isFavourite}
      aria-label={
        isFavourite ? `Remove ${recipeName} from favourites` : `Save ${recipeName} to favourites`
      }
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border shadow-[var(--shadow-subtle)] transition-colors duration-[var(--motion-fast)] disabled:cursor-not-allowed disabled:opacity-60',
        compactOnMobile ? 'h-8 w-8 sm:min-h-11 sm:min-w-11' : 'min-h-11 min-w-11',
        isFavourite
          ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)]'
          : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]/95 text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-accent-primary)]',
        className,
      )}
    >
      <Heart
        className={cn(
          compactOnMobile ? 'h-4 w-4 sm:h-5 sm:w-5' : 'h-5 w-5',
          isFavourite && 'fill-current',
        )}
        aria-hidden="true"
      />
    </button>
  );
}
