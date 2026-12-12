import { Bell, ChevronRight, Database, Info, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common';
import { Container, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const SETTINGS_HUB_CARDS = [
  {
    id: 'preferences',
    title: 'Cooking Preferences',
    description:
      'Preferred cuisines, spice level, default meal-planner servings, measurement units, difficulty, and cooking time.',
    path: ROUTES.SETTINGS_PREFERENCES,
    icon: SlidersHorizontal,
  },
  {
    id: 'allergies',
    title: 'Allergies & Ingredients to Avoid',
    description:
      'Manage local-only medical allergy warnings separately from personal disliked ingredients.',
    path: ROUTES.SETTINGS_ALLERGIES,
    icon: ShieldAlert,
  },
  {
    id: 'notifications',
    title: 'Notifications & Timers',
    description:
      'Configure Cooking Studio timer alert sounds, volume, snooze duration, visual alerts, and browser notification permission.',
    path: ROUTES.SETTINGS_NOTIFICATIONS,
    icon: Bell,
  },
  {
    id: 'data',
    title: 'Data Management & Backup',
    description:
      'Export and restore JSON backups safely, recover items from Recently Deleted, check storage persistence, or reset data.',
    path: ROUTES.SETTINGS_DATA,
    icon: Database,
  },
  {
    id: 'about',
    title: 'About Cooking Buddy',
    description:
      'Version details, curated recipe catalogue provenance (CC0 1.0), local-first overview, and Privacy Policy.',
    path: ROUTES.SETTINGS_ABOUT,
    icon: Info,
  },
] as const;

/**
 * Settings Hub (`/settings`) (Blueprint §3; S9-UI-3):
 * - Strictly full-width horizontal single-row cards across desktop, tablet, and mobile (no multi-column grid).
 * - Each card: icon left, title + concise description middle, navigation arrow right.
 */
export function SettingsPage() {
  useDocumentTitle('Settings');

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Personalize"
        title="Settings"
        description="All preferences, allergy details, timer settings, and backups stay private and local on this device."
      />

      <Container className="pt-6 sm:pt-8">
        <nav aria-label="Settings categories">
          <ul className="flex flex-col gap-3" data-testid="settings-hub-list">
            {SETTINGS_HUB_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <li key={card.id} className="w-full">
                  <Link
                    to={card.path}
                    className="group block w-full rounded-[var(--radius-lg)] no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                  >
                    <Surface
                      variant="card"
                      padding="md"
                      radius="lg"
                      className="flex min-h-20 w-full items-center gap-4 transition-[transform,box-shadow,border-color] duration-[var(--motion-fast)] group-hover:-translate-y-0.5 group-hover:border-[var(--color-border-strong)] group-hover:shadow-[var(--shadow-elevated)] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
                    >
                      <span
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--cb-cream-100)] text-[var(--color-accent-primary)] ring-1 ring-[var(--color-border-subtle)]"
                        aria-hidden="true"
                      >
                        <Icon className="h-5 w-5" />
                      </span>

                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block font-[family-name:var(--font-heading)] text-base font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-primary)] sm:text-lg">
                          {card.title}
                        </span>
                        <span className="block text-sm leading-snug text-[var(--color-text-secondary)]">
                          {card.description}
                        </span>
                      </span>

                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-[var(--color-text-muted)] transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5 group-hover:text-[var(--color-accent-primary)] motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </Surface>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </Container>
    </div>
  );
}

export default SettingsPage;
