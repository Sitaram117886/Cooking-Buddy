import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, ShieldAlert, X } from 'lucide-react';
import { ErrorState, PageSkeleton } from '@/components/common';
import { Badge, Button, SearchInput, Surface } from '@/components/ui';
import {
  generateRecordId,
  TEXT_LIMITS,
  type AllergyPreferenceRecord,
  type AllergySeverity,
} from '@/database';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import { normalizeSearchText } from '@/services/search';
import { SettingsSubpageLayout } from './components/SettingsSubpageLayout';
import { useSettingsData } from './hooks/useSettingsData';

const SEVERITY_OPTIONS: readonly {
  readonly value: AllergySeverity | '';
  readonly label: string;
}[] = [
  { value: '', label: 'Unspecified' },
  { value: 'mild', label: 'Mild' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'severe', label: 'Severe' },
];

/**
 * Allergies & Ingredients to Avoid subpage (`/settings/allergies`) (Blueprint §14.3; D02, D05):
 * - Section 1: Medical Allergy Preferences (`allergyPreferences`, 10 reference allergens,
 *   optional severity/notes, safety disclaimer, V1.0 coconut policy note).
 * - Section 2: Personal Disliked Ingredients (`preferences.dislikedIngredients[]`, strictly separate
 *   from medical allergies, supporting canonical dictionary ingredients and manual entries).
 */
export function AllergiesSettingsPage() {
  useDocumentTitle('Allergies & Ingredients to Avoid — Settings');
  const settings = useSettingsData();
  const catalogue = useCatalogue();

  const [editingAllergenId, setEditingAllergenId] = useState<string | null>(null);
  const [draftSeverity, setDraftSeverity] = useState<AllergySeverity | ''>('');
  const [draftNotes, setDraftNotes] = useState('');
  const [isSavingAllergy, setIsSavingAllergy] = useState(false);

  // Disliked ingredients search / manual entry
  const [dislikeQuery, setDislikeQuery] = useState('');
  const [isSavingDislike, setIsSavingDislike] = useState(false);
  const dislikeSearchContainerRef = useRef<HTMLDivElement>(null);

  const allergens = useMemo(() => catalogue.bundle?.allergens.allergens ?? [], [catalogue.bundle]);
  const safetyDisclaimer =
    catalogue.bundle?.allergens.safetyDisclaimer ??
    'Allergy information is based on listed ingredients only and cannot guarantee allergy safety. Cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out.';

  const matchingCanonicalIngredients = useMemo(() => {
    const q = normalizeSearchText(dislikeQuery);
    const dict = catalogue.bundle?.dictionary.ingredients ?? [];
    if (!q) return [];
    return dict
      .filter(
        (ing) =>
          ing.normalizedName.includes(q) || ing.aliases.some((a) => a.normalized.includes(q)),
      )
      .slice(0, 8);
  }, [catalogue.bundle, dislikeQuery]);

  const dislikeMobileFocus = useMobileSearchFocus({
    containerRef: dislikeSearchContainerRef,
    isSuggestionsOpen: matchingCanonicalIngredients.length > 0,
  });

  if (settings.isLoading || !settings.preferences) {
    return <PageSkeleton />;
  }

  if (settings.loadError) {
    return (
      <SettingsSubpageLayout
        title="Allergies & Ingredients to Avoid"
        description="Manage local allergy warnings and personal disliked ingredients."
      >
        <ErrorState
          title="Could not load allergy settings"
          message={settings.loadError.message}
          onRetry={() => {
            void settings.refresh();
          }}
        />
      </SettingsSubpageLayout>
    );
  }

  const dislikedIngredients = settings.preferences.dislikedIngredients;

  const handleToggleAllergen = async (
    allergenId: string,
    displayName: string,
    existing: AllergyPreferenceRecord | undefined,
  ) => {
    setIsSavingAllergy(true);
    try {
      if (existing) {
        await settings.removeAllergy(existing, displayName);
        if (editingAllergenId === allergenId) {
          setEditingAllergenId(null);
        }
      } else {
        await settings.addAllergy({ allergenId, severity: null, notes: null }, displayName);
      }
    } finally {
      setIsSavingAllergy(false);
    }
  };

  const openAllergyDetails = (record: AllergyPreferenceRecord) => {
    setEditingAllergenId(record.allergenId);
    setDraftSeverity(record.severity ?? '');
    setDraftNotes(record.notes ?? '');
  };

  const handleSaveAllergyDetails = async (record: AllergyPreferenceRecord, displayName: string) => {
    setIsSavingAllergy(true);
    try {
      const res = await settings.updateAllergy(
        record.allergyId,
        record.revision,
        {
          severity: draftSeverity === '' ? null : draftSeverity,
          notes: draftNotes.trim() ? draftNotes.trim() : null,
        },
        displayName,
      );
      if (res.ok) {
        setEditingAllergenId(null);
      }
    } finally {
      setIsSavingAllergy(false);
    }
  };

  const handleAddCanonicalDislike = async (ingredientId: string, canonicalName: string) => {
    setIsSavingDislike(true);
    try {
      const res = await settings.addDislikedIngredient({
        id: generateRecordId('dis'),
        kind: 'canonical',
        ingredientId,
        displayName: canonicalName,
        normalizedKey: normalizeSearchText(canonicalName),
      });
      if (res.ok) {
        setDislikeQuery('');
      }
    } finally {
      setIsSavingDislike(false);
    }
  };

  const handleAddManualDislike = async () => {
    const trimmed = dislikeQuery.trim();
    if (!trimmed) return;
    setIsSavingDislike(true);
    try {
      const res = await settings.addDislikedIngredient({
        id: generateRecordId('dis'),
        kind: 'manual',
        ingredientId: null,
        displayName: trimmed,
        normalizedKey: normalizeSearchText(trimmed) || trimmed.toLowerCase(),
      });
      if (res.ok) {
        setDislikeQuery('');
      }
    } finally {
      setIsSavingDislike(false);
    }
  };

  return (
    <SettingsSubpageLayout
      title="Allergies & Ingredients to Avoid"
      description="Allergy preferences remain strictly local on this device and are kept separate from personal disliked ingredients."
    >
      {/* Prominent Allergy Safety Disclaimer (Blueprint §14.3) */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning-soft)] p-4 text-sm text-[var(--color-status-warning-hover)]"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="space-y-1.5">
          <p className="font-semibold">Important allergy safety notice</p>
          <p>{safetyDisclaimer}</p>
          <p className="text-xs">
            <strong>Coconut note (V1.0):</strong> Coconut is not classified under Tree Nuts in
            Cooking Buddy V1.0. If you prefer to avoid coconut, add it under{' '}
            <em>Personal Disliked Ingredients</em> below.
          </p>
        </div>
      </div>

      {/* SECTION 1: Medical Allergies */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-status-danger)]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Medical Allergies ({settings.allergies.length})
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Selected allergens trigger prominent safety warnings on recipe cards, Recipe Details,
              What Can I Cook?, and Meal Planner.
            </p>
          </div>
        </div>

        {allergens.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">Loading reference allergens…</p>
        ) : (
          <ul className="space-y-2.5" aria-label="Reference allergens">
            {allergens.map((allergen) => {
              const saved = settings.allergyByAllergenId.get(allergen.allergenId);
              const isSelected = Boolean(saved);
              const isEditingDetails = editingAllergenId === allergen.allergenId && saved;

              return (
                <li
                  key={allergen.allergenId}
                  className={`rounded-[var(--radius-md)] border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-[var(--color-status-danger)]/45 bg-[var(--color-status-danger-soft)]/45'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isSavingAllergy}
                        onChange={() =>
                          void handleToggleAllergen(
                            allergen.allergenId,
                            allergen.displayName,
                            saved,
                          )
                        }
                        className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-status-danger)]"
                      />
                      <span className="min-w-0 space-y-0.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                            {allergen.displayName}
                          </span>
                          {saved?.severity && (
                            <Badge tone="danger" className="capitalize">
                              {saved.severity}
                            </Badge>
                          )}
                        </span>
                        <span className="block text-xs text-[var(--color-text-secondary)]">
                          {allergen.description}
                        </span>
                        {saved?.notes && !isEditingDetails && (
                          <span className="block text-xs text-[var(--color-text-muted)]">
                            Note: {saved.notes}
                          </span>
                        )}
                      </span>
                    </label>

                    {saved && !isEditingDetails && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openAllergyDetails(saved)}
                      >
                        Severity &amp; Notes
                      </Button>
                    )}
                  </div>

                  {isEditingDetails && saved && (
                    <div className="mt-3 space-y-3 border-t border-[var(--color-border-subtle)] pt-3">
                      <div className="space-y-1">
                        <label
                          htmlFor={`severity-${allergen.allergenId}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          Severity (optional)
                        </label>
                        <select
                          id={`severity-${allergen.allergenId}`}
                          value={draftSeverity}
                          onChange={(e) => setDraftSeverity(e.target.value as AllergySeverity | '')}
                          className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 text-sm text-[var(--color-text-primary)]"
                        >
                          {SEVERITY_OPTIONS.map((opt) => (
                            <option key={opt.label} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`allergy-notes-${allergen.allergenId}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          Plain-text note (optional)
                        </label>
                        <textarea
                          id={`allergy-notes-${allergen.allergenId}`}
                          rows={2}
                          maxLength={TEXT_LIMITS.allergyNotes}
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder="Optional personal note (e.g., check spice blends)…"
                          className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          isLoading={isSavingAllergy}
                          onClick={() => void handleSaveAllergyDetails(saved, allergen.displayName)}
                        >
                          Save Details
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSavingAllergy}
                          onClick={() => setEditingAllergenId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Surface>

      {/* SECTION 2: Personal Disliked Ingredients (D02 — Strictly Separate from Allergies) */}
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Personal Disliked Ingredients ({dislikedIngredients.length})
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Taste preferences only — never treated as medical allergies. Disliked ingredients appear
            as neutral preference notes on Recipe Details and What Can I Cook?.
          </p>
        </div>

        <div className="space-y-3">
          <div ref={dislikeSearchContainerRef}>
            <SearchInput
              value={dislikeQuery}
              onChange={setDislikeQuery}
              onFocus={dislikeMobileFocus.handleFocus}
              onBlur={dislikeMobileFocus.handleBlur}
              onSubmit={() => {
                void handleAddManualDislike();
              }}
              label="Add a disliked ingredient"
              placeholder="Search ingredient dictionary or type any ingredient (e.g., Bitter Gourd, Coconut)…"
            />
          </div>

          {matchingCanonicalIngredients.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--color-text-muted)]">
                Matching dictionary ingredients:
              </p>
              <div
                style={
                  dislikeMobileFocus.suggestionMaxHeight !== undefined
                    ? { maxHeight: `${dislikeMobileFocus.suggestionMaxHeight}px` }
                    : undefined
                }
                className="flex flex-wrap gap-2 max-sm:overflow-y-auto max-sm:overscroll-contain"
              >
                {matchingCanonicalIngredients.map((ing) => (
                  <button
                    key={ing.ingredientId}
                    type="button"
                    disabled={isSavingDislike}
                    onClick={() =>
                      void handleAddCanonicalDislike(ing.ingredientId, ing.canonicalName)
                    }
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--cb-cream-100)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{ing.canonicalName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {dislikeQuery.trim().length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={isSavingDislike}
              onClick={() => void handleAddManualDislike()}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add &ldquo;{dislikeQuery.trim()}&rdquo; as personal dislike</span>
            </Button>
          )}
        </div>

        {dislikedIngredients.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
            No disliked ingredients saved yet.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label="Disliked ingredients list">
            {dislikedIngredients.map((item) => (
              <li
                key={item.id}
                className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--cb-beige-100)] px-3.5 py-1.5 text-sm text-[var(--color-text-primary)]"
              >
                <span>{item.displayName}</span>
                <button
                  type="button"
                  disabled={isSavingDislike}
                  aria-label={`Remove ${item.displayName} from disliked ingredients`}
                  onClick={() => void settings.removeDislikedIngredient(item.id)}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </SettingsSubpageLayout>
  );
}
