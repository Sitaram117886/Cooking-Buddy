import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  as?: 'div' | 'section' | 'main';
}

// Blueprint §4.1: 1280px max-width; margins 16px (mobile), 24px (tablet), 32px (laptop+)
export function Container({ as = 'div', className, ...rest }: ContainerProps) {
  const Component = as;
  return (
    <Component
      className={cn(
        'mx-auto w-full max-w-[var(--content-max-width)] px-4 sm:px-6 lg:px-8',
        className,
      )}
      {...rest}
    />
  );
}
