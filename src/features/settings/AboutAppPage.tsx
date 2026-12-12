import { BookOpen, Database, Lock, ShieldCheck } from 'lucide-react';
import { Badge, Surface } from '@/components/ui';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from '@/constants/app';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { SettingsSubpageLayout } from './components/SettingsSubpageLayout';

/**
 * About Cooking Buddy & Privacy Policy subpage (`/settings/about`) (Blueprint §3, §6.1, §14.1):
 * - Accurate version & curated catalogue metadata (no fabricated version strings).
 * - Kaggle Indian Food Dataset & CC0 1.0 Public Domain attribution.
 * - Full accessible local-first Privacy Policy.
 */
export function AboutAppPage() {
  useDocumentTitle('About Cooking Buddy — Settings');
  const catalogue = useCatalogue();

  const catalogueVersion = catalogue.bundle?.manifest.catalogueVersion ?? '1.0.0';
  const recipeCount = catalogue.bundle?.manifest.counts.selectedCatalogueTotal ?? 2594;

  return (
    <SettingsSubpageLayout title={`About ${APP_NAME}`} description={APP_TAGLINE}>
      {/* 1. Application & Catalogue Metadata */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[var(--color-accent-primary)]" aria-hidden="true" />
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Application Overview
            </h2>
          </div>
          <Badge tone="terracotta">V1.0 · Build {APP_VERSION}</Badge>
        </div>

        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {APP_NAME} is a local-first, deterministic Indian-first cooking companion designed for
          clear recipe discovery, ingredient-based matching, practical scaling, personal cookbook
          organization, and weekly meal planning — with zero mandatory accounts, zero cloud
          tracking, and zero runtime AI.
        </p>

        <dl className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--color-text-muted)]">App Version</dt>
            <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">{APP_VERSION}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--color-text-muted)]">
              Catalogue Version
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
              {catalogueVersion}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--color-text-muted)]">Curated Recipes</dt>
            <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
              {recipeCount.toLocaleString()} recipes
            </dd>
          </div>
        </dl>
      </Surface>

      {/* 2. Dataset Provenance & CC0 1.0 Attribution */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-[var(--color-accent-primary)]" aria-hidden="true" />
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Recipe Dataset Attribution
          </h2>
        </div>

        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
          The curated {APP_NAME} V1.0 recipe catalogue ({recipeCount.toLocaleString()}{' '}
          quality-qualified recipes) is derived from the <strong>Kaggle Indian Food Dataset</strong>{' '}
          (<code>IndianFoodDatasetCSV.csv</code>), dedicated under the{' '}
          <strong>CC0 1.0 Universal (Public Domain)</strong> licence. Original source recipe fields
          are preserved verbatim in an immutable provenance layer alongside normalized Cooking Buddy
          ingredient and cuisine metadata.
        </p>
      </Surface>

      {/* 3. Local-First Privacy Policy (Blueprint §14.1) */}
      <Surface
        variant="elevated"
        padding="md"
        radius="lg"
        className="space-y-4"
        data-testid="privacy-policy-section"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--color-accent-primary)]" aria-hidden="true" />
          <h2
            id="privacy-policy"
            className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]"
          >
            Privacy Policy
          </h2>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          <p>
            <strong>1. Local-Only Storage:</strong> All personal data you create in {APP_NAME} —
            including favourites, collections, custom cover images, personal notes, private ratings,
            meal plans, custom meals, cooking preferences, allergy preferences, disliked
            ingredients, cooking history, and timer settings — is stored exclusively in your
            browser&apos;s local IndexedDB storage on this device.
          </p>
          <p>
            <strong>2. Zero External Transmission &amp; Zero Tracking:</strong> {APP_NAME} V1.0 has
            no user accounts, no backend database, no cloud synchronization, no analytics, no
            behavioural tracking, no ad trackers, and no third-party data profiling. Your sensitive
            allergy information never leaves your device.
          </p>
          <p>
            <strong>3. Device Permissions:</strong> {APP_NAME} V1.0 never requests camera,
            microphone, or location access. Optional browser notification permission is requested
            only if you explicitly click to enable Cooking Studio timer notifications in Settings.
          </p>
          <p className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3 text-xs">
            <Lock
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <span>
              <strong>Unencrypted Local Storage &amp; Backups:</strong> Local browser IndexedDB
              storage and exported manual JSON backup files are not encrypted by default and are not
              protected from other people who have access to the same device or browser profile.
              Store exported backup files securely and use <em>Data Management &amp; Backup</em> to
              export or erase your local data at any time.
            </span>
          </p>
        </div>
      </Surface>
    </SettingsSubpageLayout>
  );
}
