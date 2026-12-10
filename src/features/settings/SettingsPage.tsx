import { Link } from 'react-router';
import { RoutePlaceholder } from '@/components/common';
import { ROUTES } from '@/constants/routes';

const SETTINGS_LINKS = [
  { label: 'Cooking Preferences', path: ROUTES.SETTINGS_PREFERENCES },
  { label: 'Allergies & Ingredients to Avoid', path: ROUTES.SETTINGS_ALLERGIES },
  { label: 'Notifications & Timers', path: ROUTES.SETTINGS_NOTIFICATIONS },
  { label: 'Data Management & Backup', path: ROUTES.SETTINGS_DATA },
  { label: 'About App', path: ROUTES.SETTINGS_ABOUT },
] as const;

export function SettingsPage() {
  return (
    <RoutePlaceholder
      title="Settings"
      description="Local-only preferences, allergy controls, timer alert settings, JSON backup/restore, Recently Deleted recovery, and Privacy Policy will be implemented in Stage 9."
      stageLabel="Scheduled for Stage 9"
    >
      <ul className="grid gap-2 pt-2 sm:grid-cols-2">
        {SETTINGS_LINKS.map((item) => (
          <li key={item.path}>
            <Link
              to={item.path}
              className="flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </RoutePlaceholder>
  );
}

export default SettingsPage;
