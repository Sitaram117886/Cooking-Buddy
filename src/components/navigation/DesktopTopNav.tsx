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
        'hidden flex-wrap items-center justify-between gap-1 sm:flex lg:flex-nowrap lg:justify-start lg:gap-1.5',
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
            className={({ isActive }) =>
              cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-pill)] px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)] md:px-3 md:text-sm lg:px-3.5',
                isActive
                  ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)] shadow-[var(--shadow-subtle)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{destination.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
