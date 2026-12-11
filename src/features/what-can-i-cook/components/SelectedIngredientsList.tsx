import { useState } from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { Badge, Button, IngredientChip } from '@/components/ui';
import {
  DETAILED_MODE_UNIT_OPTIONS,
  type MatchingMode,
  type SelectedIngredient,
} from '@/services/ingredients';

export interface SelectedIngredientsListProps {
  readonly mode: MatchingMode;
  readonly selectedIngredients: readonly SelectedIngredient[];
  readonly onRemove: (selectionId: string) => void;
  readonly onClearAll: () => void;
  readonly onUpdateQuantityInput: (selectionId: string, rawQuantity: string) => void;
  readonly onUpdateUnit: (selectionId: string, unit: string | null) => void;
}

const UNIT_GROUPS = ['Count', 'Volume', 'Weight', 'Discrete'] as const;

function formatChipQuantity(item: SelectedIngredient): string | undefined {
  const trimmed = item.quantityInput.trim();
  if (!trimmed) return undefined;
  return item.unit ? `${trimmed} ${item.unit}` : trimmed;
}

/**
 * Displays selected ingredient chips and an expandable list with optional
 * quantity/unit controls in Detailed Mode (Blueprint §5.3, §7.2; S5-D2, S5-D3).
 * Preserves all entered quantities when switching between Quick and Detailed Mode.
 */
export function SelectedIngredientsList({
  mode,
  selectedIngredients,
  onRemove,
  onClearAll,
  onUpdateQuantityInput,
  onUpdateUnit,
}: SelectedIngredientsListProps) {
  const [isListExpanded, setIsListExpanded] = useState(false);

  if (selectedIngredients.length === 0) {
    return null;
  }

  const showDetailedRows = mode === 'detailed' || isListExpanded;

  return (
    <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Selected Ingredients
          </h2>
          <Badge tone="terracotta">{selectedIngredients.length}</Badge>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'quick' && (
            <button
              type="button"
              onClick={() => setIsListExpanded((prev) => !prev)}
              aria-expanded={isListExpanded}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)]"
            >
              <span>{isListExpanded ? 'Compact view' : 'Expand list'}</span>
              {isListExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}

          <Button type="button" variant="ghost" size="sm" onClick={onClearAll}>
            Clear All
          </Button>
        </div>
      </div>

      {/* Selected chips (always visible and removable) */}
      <div className="flex flex-wrap gap-2" aria-label="Selected ingredient chips">
        {selectedIngredients.map((item) => (
          <IngredientChip
            key={item.selectionId}
            label={item.kind === 'manual' ? `${item.displayName} (manual)` : item.displayName}
            quantity={formatChipQuantity(item)}
            status="selected"
            onRemove={() => onRemove(item.selectionId)}
          />
        ))}
      </div>

      {/* Expandable list & Detailed Mode quantity/unit editors */}
      {showDetailedRows && (
        <div className="space-y-2 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3">
          {mode === 'detailed' && (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Enter optional quantities and units (e.g. <code>2</code>, <code>1/2</code>,{' '}
              <code>250</code>). Only same-dimension units are converted; incompatible or missing
              quantities show “Unable to verify quantity”.
            </p>
          )}

          <ul className="divide-y divide-[var(--color-border-subtle)]">
            {selectedIngredients.map((item) => {
              const hasInvalidQuantity =
                item.quantityInput.trim().length > 0 && item.quantity === null;

              return (
                <li
                  key={item.selectionId}
                  className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">
                        {item.displayName}
                      </span>
                      {item.kind === 'manual' && <Badge tone="neutral">Manual</Badge>}
                      {item.matchedAlias && (
                        <span className="text-xs text-[var(--color-text-muted)]">
                          (via “{item.matchedAlias}”)
                        </span>
                      )}
                    </div>
                    {hasInvalidQuantity && (
                      <p className="mt-0.5 text-xs text-[var(--color-status-danger-hover)]">
                        Enter a positive number or fraction (e.g. 2, 1.5, 1/2).
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {mode === 'detailed' && (
                      <>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.quantityInput}
                          onChange={(e) => onUpdateQuantityInput(item.selectionId, e.target.value)}
                          placeholder="Qty (optional)"
                          aria-label={`Quantity for ${item.displayName}`}
                          className="min-h-11 w-28 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:border-[var(--color-accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent-primary)]"
                        />

                        <select
                          value={item.unit ?? 'count'}
                          onChange={(e) => onUpdateUnit(item.selectionId, e.target.value)}
                          aria-label={`Unit for ${item.displayName}`}
                          className="min-h-11 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-2.5 py-1.5 text-sm text-[var(--color-text-primary)] focus-visible:border-[var(--color-accent-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent-primary)]"
                        >
                          {UNIT_GROUPS.map((groupName) => (
                            <optgroup key={groupName} label={groupName}>
                              {DETAILED_MODE_UNIT_OPTIONS.filter((u) => u.group === groupName).map(
                                (u) => (
                                  <option key={u.value} value={u.value}>
                                    {u.label}
                                  </option>
                                ),
                              )}
                            </optgroup>
                          ))}
                        </select>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemove(item.selectionId)}
                      aria-label={`Remove ${item.displayName} from list`}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-status-danger-soft)] hover:text-[var(--color-status-danger-hover)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
