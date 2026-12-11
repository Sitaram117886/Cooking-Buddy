import { NavLink } from 'react-router';
import { User } from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/utils/cn';

export interface ProfileSettingsButtonProps {
  className?: string;
}

/**
 * Top-right Profile icon opening Settings (Blueprint §3).
 * Meets 44x44px touch target requirement across mobile and desktop viewports.
 */
export function ProfileSettingsButton({ className }: ProfileSettingsButtonProps) {
  return (
    <NavLink
      to={ROUTES.SETTINGS}
      aria-label="Profile and Settings"
      title="Settings"
      className={({ isActive }) =>
        cn(
          'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)]',
          isActive
            ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
            : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
          className,
        )
      }
    >
      <User className="h-5 w-5" aria-hidden="true" />
    </NavLink>
  );
}
