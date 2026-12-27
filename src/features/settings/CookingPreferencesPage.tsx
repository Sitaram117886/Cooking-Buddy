import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { ErrorState, PageSkeleton } from '@/components/common';
import { Badge, Button, SearchInput, Surface } from '@/components/ui';
import type {
  CookingTimePreference,
  DifficultyPreference,
  MeasurementSystem,
  SpiceLevel,
} from '@/database';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import { ORDERED_CUISINE_GROUPS } from '@/services/search';
import { SettingsSubpageLayout } from './components/SettingsSubpageLayout';
import { useSettingsData } from './hooks/useSettingsData';

const SPICE_OPTIONS: readonly { readonly value: SpiceLevel; readonly label: string }[] = [
  { value: 'mild', label: 'Mild' },
  { value: 'medium', label: 'Medium' },
  { value: 'spicy', label: 'Spicy' },
  { value: 'extra_spicy', label: 'Extra Spicy' },
];

const MEASUREMENT_OPTIONS: readonly {
  readonly value: MeasurementSystem;
  readonly label: string;
  readonly hint: string;
}[] = [
  { value: 'metric', label: 'Metric', hint: 'grams, ml, litres (default)' },
  { value: 'imperial', label: 'Imperial', hint: 'oz, lb, fl oz, cups' },
  {
    value: 'indian',
    label: 'Indian',
    hint: 'katori / Indian cup & spoon conventions where reliable',
  },
];

const DIFFICULTY_OPTIONS: readonly {
  readonly value: DifficultyPreference;
  readonly label: string;
}[] = [
  { value: 'any', label: 'All' },
  { value: 'Easy', label: 'Easy' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Hard', label: 'Hard' },
];

const TIME_OPTIONS: readonly { readonly value: CookingTimePreference; readonly label: string }[] = [
  { value: 'any', label: 'None' },
  { value: 'under_15', label: 'Under 15 mins' },
  { value: '15_to_30', label: '15–30 mins' },
  { value: '30_to_45', label: '30–45 mins' },
  { value: 'over_45', label: 'Over 45 mins' },
];

/**
 * Cooking Preferences subpage (`/settings/preferences`) (Blueprint §3, §11; D04, D05, S9-D1, S9-D2, S9-D5):
 * - Preferred cuisines: 3 top-level groups + expandable searchable list of 82 normalized regional cuisines.
 * - Spice level (store-only per D04), Default servings (1–100, default 1), Measurement system,
 *   Preferred difficulty, Cooking-time preference. Zero Veg/Non-Veg toggle (S9-D2, D07).
 */
export function CookingPreferencesPage() {
  useDocumentTitle('Cooking Preferences — Settings');
  const settings = useSettingsData();
  const catalogue = useCatalogue();

  const [regionalExpanded, setRegionalExpanded] = useState(false);
  const [regionalQuery, setRegionalQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const regionalSearchContainerRef = useRef<HTMLDivElement>(null);
  const regionalMobileFocus = useMobileSearchFocus({
    containerRef: regionalSearchContainerRef,
    isSuggestionsOpen: regionalExpanded,
  });

  const regionalCuisines = useMemo(() => {
    const rawMappings = catalogue.bundle?.cuisines.rawCuisineMappings ?? [];
    const seen = new Set<string>();
    const list: { display: string; group: string }[] = [];
    for (const item of rawMappings) {
      const display = item.normalizedDisplay.trim();
      if (!display || seen.has(display)) continue;
      seen.add(display);
      list.push({ display, group: item.topLevelGroup });
    }
    return list.sort((a, b) => a.display.localeCompare(b.display));
  }, [catalogue.bundle]);

  const filteredRegionalCuisines = useMemo(() => {
    const q = regionalQuery.trim().toLowerCase();
    if (!q) return regionalCuisines;
    return regionalCuisines.filter(
      (c) => c.display.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    );
  }, [regionalCuisines, regionalQuery]);

  if (settings.isLoading || !settings.preferences) {
    return <PageSkeleton />;
  }

  if (settings.loadError) {
    return (
      <SettingsSubpageLayout
        title="Cooking Preferences"
        description="Manage your local cooking preferences."
      >
        <ErrorState
          title="Could not load Cooking Preferences"
          message={settings.loadError.message}
          onRetry={() => {
            void settings.refresh();
          }}
        />
      </SettingsSubpageLayout>
    );
  }

  const prefs = settings.preferences;
  const selectedCuisinesSet = new Set(prefs.preferredCuisines);

  const runSave = async (patch: Parameters<typeof settings.updatePreferences>[0]) => {
    setIsSaving(true);
    try {
      await settings.updatePreferences(patch);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCuisine = (label: string) => {
    const next = selectedCuisinesSet.has(label)
      ? prefs.preferredCuisines.filter((c) => c !== label)
      : [...prefs.preferredCuisines, label];
    void runSave({ preferredCuisines: next });
  };

  return (
    <SettingsSubpageLayout
      title="Cooking Preferences"
      description="Customize how Cooking Buddy prioritizes discovery, scales measurements, and prefills Meal Planner servings. Each setting saves locally on this device."
    >
      {/* 1. Preferred Cuisines (D04, S9-D5) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Preferred Cuisines
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Prioritizes your favourite cuisines on Explore without hiding other dishes, and powers
            Search&apos;s optional &ldquo;Apply my preferences&rdquo; filter.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
            Top-Level Cuisine Groups
          </p>
          <div className="flex flex-wrap gap-2">
            {ORDERED_CUISINE_GROUPS.map((group) => {
              const active = selectedCuisinesSet.has(group);
              return (
                <button
                  key={group}
                  type="button"
                  disabled={isSaving}
                  aria-pressed={active}
                  onClick={() => toggleCuisine(group)}
                  className={`inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]'
                  }`}
                >
                  {group}
                </button>
              );
            })}
          </div>
        </div>

        {prefs.preferredCuisines.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-[var(--color-text-muted)]">
              Selected ({prefs.preferredCuisines.length}):
            </span>
            {prefs.preferredCuisines.map((c) => (
              <Badge key={c} tone="terracotta">
                {c}
              </Badge>
            ))}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void runSave({ preferredCuisines: [] })}
              className="cursor-pointer text-xs font-semibold text-[var(--color-accent-primary)] underline underline-offset-2"
            >
              Clear all
            </button>
          </div>
        )}

        <div className="border-t border-[var(--color-border-subtle)] pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={regionalExpanded}
            onClick={() => setRegionalExpanded((prev) => !prev)}
            className="gap-1.5"
          >
            <span>Browse {regionalCuisines.length || 82} Regional Cuisines</span>
            {regionalExpanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>

          {regionalExpanded && (
            <div className="mt-3 space-y-3">
              <div ref={regionalSearchContainerRef}>
                <SearchInput
                  value={regionalQuery}
                  onChange={setRegionalQuery}
                  onFocus={regionalMobileFocus.handleFocus}
                  onBlur={regionalMobileFocus.handleBlur}
                  label="Search regional cuisines"
                  placeholder="Filter regional cuisines (e.g., South Indian, Gujarati, Punjabi, Italian)…"
                />
              </div>

              <div
                style={
                  regionalMobileFocus.suggestionMaxHeight !== undefined
                    ? { maxHeight: `${regionalMobileFocus.suggestionMaxHeight}px` }
                    : undefined
                }
                className="flex max-h-60 flex-wrap gap-2 overflow-y-auto overscroll-contain rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3"
              >
                {filteredRegionalCuisines.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    No regional cuisines matched &ldquo;{regionalQuery.trim()}&rdquo;.
                  </p>
                ) : (
                  filteredRegionalCuisines.map((cuisine) => {
                    const active = selectedCuisinesSet.has(cuisine.display);
                    return (
                      <button
                        key={cuisine.display}
                        type="button"
                        disabled={isSaving}
                        aria-pressed={active}
                        onClick={() => toggleCuisine(cuisine.display)}
                        className={`inline-flex min-h-10 cursor-pointer items-center rounded-[var(--radius-pill)] border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                            : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]'
                        }`}
                      >
                        {cuisine.display}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </Surface>

      {/* 2. Default Servings (S9-D1, D04) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Default Servings
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Prefills new Meal Planner recipe entries (1–100). Adjusting servings inside a Recipe
            Details page never overwrites this global default.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Default servings"
            className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]"
          >
            <button
              type="button"
              disabled={isSaving || prefs.defaultServings <= 1}
              aria-label="Decrease default servings"
              onClick={() =>
                void runSave({ defaultServings: Math.max(1, prefs.defaultServings - 1) })
              }
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-l-[var(--radius-md)] hover:bg-[var(--cb-beige-200)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span
              data-testid="default-servings-value"
              className="min-w-24 px-3 text-center text-sm font-semibold text-[var(--color-text-primary)]"
            >
              {prefs.defaultServings} {prefs.defaultServings === 1 ? 'serving' : 'servings'}
            </span>
            <button
              type="button"
              disabled={isSaving || prefs.defaultServings >= 100}
              aria-label="Increase default servings"
              onClick={() =>
                void runSave({ defaultServings: Math.min(100, prefs.defaultServings + 1) })
              }
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-r-[var(--radius-md)] hover:bg-[var(--cb-beige-200)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Surface>

      {/* 3. Measurement System (D04) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Measurement System
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Controls displayed ingredient units on Recipe Details wherever reliable same-dimension
            conversions exist.
          </p>
        </div>

        <div className="space-y-2" role="radiogroup" aria-label="Measurement system">
          {MEASUREMENT_OPTIONS.map((opt) => {
            const selected = prefs.measurementSystem === opt.value;
            return (
              <label
                key={opt.value}
                htmlFor={`measurement-${opt.value}`}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border px-4 py-2.5 transition-colors ${
                  selected
                    ? 'border-[var(--color-accent-primary)] bg-[var(--cb-cream-100)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] hover:bg-[var(--cb-cream-100)]'
                }`}
              >
                <input
                  id={`measurement-${opt.value}`}
                  type="radio"
                  name="measurementSystem"
                  value={opt.value}
                  checked={selected}
                  disabled={isSaving}
                  onChange={() => void runSave({ measurementSystem: opt.value })}
                  className="h-4 w-4 accent-[var(--color-accent-primary)]"
                />
                <span className="min-w-0 text-sm font-semibold text-[var(--color-text-primary)]">
                  {opt.label}
                  <span className="block text-xs font-normal text-[var(--color-text-secondary)]">
                    {opt.hint}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Surface>

      {/* 4. Spice Level (D04 — Store Only) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Spice Level
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Saved for your personal cooking profile. Because the recipe dataset has no reliable
            spice-level field, this preference never hides or filters recipes.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Spice level">
          {SPICE_OPTIONS.map((opt) => {
            const selected = prefs.spiceLevel === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSaving}
                onClick={() => void runSave({ spiceLevel: opt.value })}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Surface>

      {/* 5. Preferred Difficulty (D04) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Preferred Difficulty
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Used when you click &ldquo;Apply my preferences&rdquo; on the Search page.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Preferred difficulty">
          {DIFFICULTY_OPTIONS.map((opt) => {
            const selected = prefs.preferredDifficulty === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSaving}
                onClick={() => void runSave({ preferredDifficulty: opt.value })}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Surface>

      {/* 6. Cooking Time Preference (D04) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Cooking Time Preference
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Used when you click &ldquo;Apply my preferences&rdquo; on the Search page.
          </p>
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-label="Cooking time preference"
        >
          {TIME_OPTIONS.map((opt) => {
            const selected = prefs.cookingTimePreference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSaving}
                onClick={() => void runSave({ cookingTimePreference: opt.value })}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Surface>
    </SettingsSubpageLayout>
  );
}
