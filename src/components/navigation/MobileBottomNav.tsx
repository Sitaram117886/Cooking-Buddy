import { NavLink } from 'react-router';
import { PRIMARY_NAV_DESTINATIONS, ROUTES } from '@/constants/routes';
import { cn } from '@/utils/cn';
import { PRIMARY_NAV_META } from './navMeta';

export interface MobileBottomNavProps {
  className?: string;
}

/**
 * Fixed mobile bottom navigation (<640px) with >=44px touch targets and safe-area padding.
 * Displays exactly the five locked primary destinations (Blueprint §3, §4.1).
 */
export function MobileBottomNav({ className }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        'cb-safe-bottom fixed inset-x-0 bottom-0 z-[var(--z-nav)] border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]/95 shadow-[var(--shadow-elevated)] backdrop-blur-sm sm:hidden',
        className,
      )}
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 px-1 py-1.5">
        {PRIMARY_NAV_DESTINATIONS.map((destination) => {
          const { icon: Icon, mobileLabel } = PRIMARY_NAV_META[destination.id];
          return (
            <li key={destination.id} className="flex">
              <NavLink
                to={destination.path}
                end={destination.path === ROUTES.EXPLORE}
                aria-label={destination.label}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-[var(--radius-sm)] px-1 py-1 text-[11px] leading-tight font-medium transition-colors duration-[var(--motion-fast)]',
                    isActive
                      ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{mobileLabel}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
