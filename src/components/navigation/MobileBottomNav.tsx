import { NavLink } from 'react-router';
import { PRIMARY_NAV_DESTINATIONS, ROUTES } from '@/constants/routes';
import { cn } from '@/utils/cn';
import { PRIMARY_NAV_META } from './navMeta';

export interface MobileBottomNavProps {
  className?: string;
}

/**
 * Floating rounded glass-pill mobile bottom navigation (<640px) with >=44px touch targets
 * and safe-area clearance (Blueprint §3, §4.1; UX-D8 Option B).
 * Displays the five locked primary destinations: inactive items show icons only, while the
 * active item smoothly expands to reveal its label alongside the icon.
 */
export function MobileBottomNav({ className }: MobileBottomNavProps) {
  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-nav)] px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] sm:hidden',
        className,
      )}
    >
      <nav
        aria-label="Mobile navigation"
        className="cb-glass-nav pointer-events-auto mx-auto max-w-md rounded-[var(--radius-pill)] border px-1.5 py-1.5"
      >
        <ul className="flex items-center justify-between gap-0.5">
          {PRIMARY_NAV_DESTINATIONS.map((destination) => {
            const { icon: Icon, mobileLabel } = PRIMARY_NAV_META[destination.id];
            return (
              <li key={destination.id} className="flex shrink-0">
                <NavLink
                  to={destination.path}
                  end={destination.path === ROUTES.EXPLORE}
                  aria-label={destination.label}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-pill)] no-underline transition-[padding,background-color,color,box-shadow] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] motion-reduce:transition-none',
                      isActive
                        ? 'gap-1.5 bg-[var(--color-accent-primary-soft)] px-2.5 text-[var(--color-accent-primary-hover)] shadow-[var(--shadow-subtle)] ring-1 ring-[var(--color-accent-primary)]/20 min-[360px]:px-3.5'
                        : 'px-0 text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)]/70 hover:text-[var(--color-text-primary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'overflow-hidden text-xs font-semibold whitespace-nowrap transition-[max-width,opacity] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] motion-reduce:transition-none',
                          isActive ? 'max-w-[5.5rem] opacity-100' : 'max-w-0 opacity-0',
                        )}
                      >
                        {mobileLabel}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
