import { Heart } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface FavouriteButtonProps {
  recipeName: string;
  isFavourite: boolean;
  isPending?: boolean;
  onToggle: () => void;
  className?: string;
}

/**
 * Accessible 44x44px Favourite toggle for RecipeCard's action slot (Blueprint §5.2, S4-D6).
 */
export function FavouriteButton({
  recipeName,
  isFavourite,
  isPending = false,
  onToggle,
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
        'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border shadow-[var(--shadow-subtle)] transition-colors duration-[var(--motion-fast)] disabled:cursor-not-allowed disabled:opacity-60',
        isFavourite
          ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)]'
          : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]/95 text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-accent-primary)]',
        className,
      )}
    >
      <Heart className={cn('h-5 w-5', isFavourite && 'fill-current')} aria-hidden="true" />
    </button>
  );
}
