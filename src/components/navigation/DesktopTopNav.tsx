import { NavLink } from 'react-router';
import { PRIMARY_NAV_DESTINATIONS, ROUTES } from '@/constants/routes';
import { cn } from '@/utils/cn';
import { PRIMARY_NAV_META } from './navMeta';

export interface DesktopTopNavProps {
  className?: string;
}

/**
 * Horizontal top navigation for tablet, laptop, and desktop viewports (>=640px).
 * Displays exactly the five locked primary destinations (Blueprint §3).
 */
export function DesktopTopNav({ className }: DesktopTopNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className={cn(
        'hidden flex-wrap items-center justify-between gap-1 sm:flex lg:justify-start lg:gap-1.5',
        className,
      )}
    >
      {PRIMARY_NAV_DESTINATIONS.map((destination) => {
        const Icon = PRIMARY_NAV_META[destination.id].icon;
        return (
          <NavLink
            key={destination.id}
            to={destination.path}
            end={destination.path === ROUTES.EXPLORE}
            className="group inline-flex min-h-11 items-center rounded-[var(--radius-pill)] no-underline focus-visible:outline-none"
          >
            {({ isActive }) => (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] px-2.5 py-1.5 text-xs leading-5 font-medium whitespace-nowrap transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)] group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[var(--color-focus-ring)] md:px-3 md:py-2 md:text-sm lg:px-3.5',
                  isActive
                    ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)] shadow-[0_1px_2px_rgba(45,30,23,0.06)] ring-1 ring-[var(--color-accent-primary)]/20 ring-inset'
                    : 'text-[var(--color-text-secondary)] group-hover:bg-[var(--cb-beige-200)] group-hover:text-[var(--color-text-primary)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{destination.label}</span>
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}
