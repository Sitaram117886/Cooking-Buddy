import { Container, Surface } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface SkeletonProps {
  variant?: 'text' | 'rect' | 'circle';
  className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<SkeletonProps['variant']>, string> = {
  text: 'h-4 w-full rounded-[var(--radius-sm)]',
  rect: 'h-24 w-full rounded-[var(--radius-md)]',
  circle: 'h-10 w-10 rounded-[var(--radius-pill)]',
};

export function Skeleton({ variant = 'text', className }: SkeletonProps) {
  return (
    <div aria-hidden="true" className={cn('cb-skeleton', VARIANT_CLASSES[variant], className)} />
  );
}

export interface RecipeCardSkeletonProps {
  variant?: 'standard' | 'compact';
  className?: string;
}

export function RecipeCardSkeleton({ variant = 'standard', className }: RecipeCardSkeletonProps) {
  if (variant === 'compact') {
    return (
      <Surface
        variant="card"
        padding="sm"
        radius="lg"
        aria-hidden="true"
        className={cn('flex items-center gap-3.5', className)}
      >
        <Skeleton variant="rect" className="aspect-square h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      </Surface>
    );
  }

  return (
    <Surface
      variant="card"
      padding="none"
      radius="lg"
      aria-hidden="true"
      className={cn('overflow-hidden', className)}
    >
      <div className="p-3 pb-0">
        <Skeleton variant="rect" className="aspect-[4/3] h-auto w-full" />
      </div>
      <div className="space-y-3 p-4">
        <div className="flex gap-2">
          <Skeleton className="h-5 w-16 rounded-[var(--radius-pill)]" />
          <Skeleton className="h-5 w-14 rounded-[var(--radius-pill)]" />
        </div>
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </Surface>
  );
}

export interface PageSkeletonProps {
  label?: string;
  cardCount?: number;
  className?: string;
}

export function PageSkeleton({
  label = 'Loading page content',
  cardCount = 3,
  className,
}: PageSkeletonProps) {
  return (
    <Container
      role="status"
      aria-busy="true"
      aria-label={label}
      className={cn('space-y-6 py-8', className)}
    >
      <span className="sr-only">{label}</span>
      <div className="space-y-2.5">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cardCount }, (_, index) => (
          <RecipeCardSkeleton key={index} />
        ))}
      </div>
    </Container>
  );
}
