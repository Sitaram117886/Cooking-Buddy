import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { RoutePlaceholder } from '@/components/common';
import { ROUTES } from '@/constants/routes';

interface SettingsSubpageStubProps {
  title: string;
  description: string;
}

function SettingsSubpageStub({ title, description }: SettingsSubpageStubProps) {
  return (
    <RoutePlaceholder title={title} description={description} stageLabel="Scheduled for Stage 9">
      <div className="pt-2">
        <Link
          to={ROUTES.SETTINGS}
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Settings</span>
        </Link>
      </div>
    </RoutePlaceholder>
  );
}

export function CookingPreferencesPage() {
  return (
    <SettingsSubpageStub
      title="Cooking Preferences"
      description="Preferred cuisines, spice level storage, default servings, measurement system, difficulty, and cooking time preferences."
    />
  );
}

export function AllergiesSettingsPage() {
  return (
    <SettingsSubpageStub
      title="Allergies & Ingredients to Avoid"
      description="Local-only allergy profile kept strictly separate from personal disliked ingredients."
    />
  );
}

export function NotificationsSettingsPage() {
  return (
    <SettingsSubpageStub
      title="Notifications & Timers"
      description="Cooking Studio timer sound, visual alerts, Classic Bell default, volume, repeat until acknowledged, and one-minute snooze."
    />
  );
}

export function DataManagementPage() {
  return (
    <SettingsSubpageStub
      title="Data Management & Backup"
      description="Manual JSON backup/restore with staging verification, 30-day Recently Deleted recovery, and double-confirmed reset."
    />
  );
}

export function AboutAppPage() {
  return (
    <SettingsSubpageStub
      title="About App"
      description="Cooking Buddy V1.0 information and local-first Privacy Policy."
    />
  );
}
