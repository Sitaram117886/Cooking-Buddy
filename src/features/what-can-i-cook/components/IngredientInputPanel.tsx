import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AlertCircle, Check, Plus, Sparkles } from 'lucide-react';
import { Badge, Button, SearchInput } from '@/components/ui';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import type { SelectionFeedback } from '@/hooks/useWhatCanICook';
import type {
  AmbiguousIngredientResolution,
  IngredientRecognizer,
  IngredientSuggestionItem,
} from '@/services/ingredients';
import { cn } from '@/utils/cn';

export interface IngredientInputPanelProps {
  readonly recognizer: IngredientRecognizer | null;
  readonly selectedCanonicalIds: ReadonlySet<string>;
  readonly pendingAmbiguous: AmbiguousIngredientResolution | null;
  readonly feedback: SelectionFeedback | null;
  readonly onSubmitInput: (raw: string) => 'added' | 'duplicate' | 'ambiguous' | 'empty';
  readonly onSelectCanonical: (ingredientId: string, matchedAlias?: string | null) => boolean;
  readonly onAddManual: (raw: string) => boolean;
  readonly onDismissAmbiguous: () => void;
}

type DropdownEntry =
  | { readonly kind: 'canonical'; readonly suggestion: IngredientSuggestionItem }
  | { readonly kind: 'manual'; readonly rawText: string };

/**
 * Ingredient search, alias recognition, explicit ambiguous disambiguation,
 * and manual entry input (Blueprint §5.3, §7.1; S5-D6).
 */
export function IngredientInputPanel({
  recognizer,
  selectedCanonicalIds,
  pendingAmbiguous,
  feedback,
  onSubmitInput,
  onSelectCanonical,
  onAddManual,
  onDismissAmbiguous,
}: IngredientInputPanelProps) {
  const [inputValue, setInputValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputWrapperRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const suggestionResult = useMemo(() => {
    if (!recognizer || !inputValue.trim()) {
      return { ambiguous: null, suggestions: [] };
    }
    return recognizer.getSuggestions(inputValue, 8);
  }, [recognizer, inputValue]);

  const trimmed = inputValue.trim();

  const hasExactCanonicalHit = useMemo(() => {
    if (!recognizer || !trimmed) return false;
    return recognizer.resolveInput(trimmed).kind === 'exact';
  }, [recognizer, trimmed]);

  const dropdownEntries = useMemo<DropdownEntry[]>(() => {
    const list: DropdownEntry[] = suggestionResult.suggestions.map((suggestion) => ({
      kind: 'canonical',
      suggestion,
    }));
    // Always let users add manual text explicitly when not already an exact canonical match
    if (trimmed.length > 0 && !hasExactCanonicalHit) {
      list.push({ kind: 'manual', rawText: trimmed });
    }
    return list;
  }, [suggestionResult.suggestions, trimmed, hasExactCanonicalHit]);

  const showDropdown = isOpen && trimmed.length > 0 && dropdownEntries.length > 0;
  const boundedIndex = activeIndex >= 0 && activeIndex < dropdownEntries.length ? activeIndex : -1;
  const activeDescendantId = boundedIndex >= 0 ? `${listboxId}-opt-${boundedIndex}` : undefined;

  const mobileFocus = useMobileSearchFocus({
    containerRef: inputWrapperRef,
    isSuggestionsOpen: showDropdown,
  });

  useEffect(() => {
    function handleOutside(event: PointerEvent | MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  function activateEntry(entry: DropdownEntry) {
    if (entry.kind === 'canonical') {
      onSelectCanonical(entry.suggestion.ingredientId, entry.suggestion.matchedAlias);
      setInputValue('');
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    onAddManual(entry.rawText);
    setInputValue('');
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && showDropdown) {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === 'ArrowDown' && showDropdown) {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= dropdownEntries.length ? 0 : prev + 1));
      return;
    }

    if (event.key === 'ArrowUp' && showDropdown) {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? dropdownEntries.length - 1 : prev - 1));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (showDropdown && boundedIndex >= 0) {
        const entry = dropdownEntries[boundedIndex];
        if (entry) {
          activateEntry(entry);
          return;
        }
      }
      const outcome = onSubmitInput(inputValue);
      if (outcome === 'added' || outcome === 'duplicate') {
        setInputValue('');
      }
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div ref={containerRef} className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div ref={inputWrapperRef} className="relative flex-1" onKeyDownCapture={handleKeyDown}>
          <SearchInput
            value={inputValue}
            onChange={(next) => {
              setInputValue(next);
              setIsOpen(true);
              setActiveIndex(-1);
            }}
            onSubmit={() => {
              // Handled via handleKeyDown Enter so listbox selection and Enter work uniformly
            }}
            onClear={() => {
              setInputValue('');
              setIsOpen(false);
              setActiveIndex(-1);
            }}
            onFocus={() => {
              mobileFocus.handleFocus();
              if (trimmed.length > 0) setIsOpen(true);
            }}
            onBlur={() => {
              mobileFocus.handleBlur();
            }}
            label="Add ingredients you have"
            placeholder="Type an ingredient (e.g. Aloo, Dahi, Tomato, Shimla mirch)..."
            ariaExpanded={showDropdown}
            ariaControls={showDropdown ? listboxId : undefined}
            ariaActiveDescendant={activeDescendantId}
            ariaAutocomplete="list"
          />

          {showDropdown && (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Ingredient suggestions"
              style={
                mobileFocus.suggestionMaxHeight !== undefined
                  ? { maxHeight: `${mobileFocus.suggestionMaxHeight}px` }
                  : undefined
              }
              className="absolute right-0 left-0 z-30 mt-1.5 max-h-80 overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-2 shadow-[var(--shadow-elevated)] max-sm:z-40"
            >
              {suggestionResult.ambiguous && (
                <div className="mb-2 rounded-[var(--radius-md)] border border-[var(--color-accent-highlight)]/40 bg-[var(--color-accent-highlight-soft)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                  <p className="font-semibold">
                    “{suggestionResult.ambiguous.originalInput}” could refer to multiple distinct
                    ingredients — choose one below or keep it as manual:
                  </p>
                </div>
              )}

              {dropdownEntries.map((entry, idx) => {
                const isActive = idx === boundedIndex;

                if (entry.kind === 'manual') {
                  return (
                    <button
                      key={`manual:${entry.rawText}`}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      type="button"
                      aria-selected={isActive}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => activateEntry(entry)}
                      className={cn(
                        'mt-1 flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-md)] border-t border-[var(--color-border-subtle)] px-3 py-2 text-left text-sm transition-colors',
                        isActive
                          ? 'bg-[var(--cb-beige-200)] text-[var(--color-text-primary)]'
                          : 'text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)]',
                      )}
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--color-text-primary)]">
                        <Plus className="h-4 w-4 shrink-0 text-[var(--color-accent-primary)]" />
                        Add “{entry.rawText}” as manual ingredient
                      </span>
                      <Badge tone="neutral">Manual</Badge>
                    </button>
                  );
                }

                const sug = entry.suggestion;
                const alreadySelected = selectedCanonicalIds.has(sug.ingredientId);

                return (
                  <button
                    key={sug.ingredientId}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    type="button"
                    aria-selected={isActive}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => activateEntry(entry)}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 text-left text-sm transition-colors',
                      isActive
                        ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-text-primary)]'
                        : 'text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{sug.canonicalName}</span>
                      {sug.matchedAlias && (
                        <span className="ml-2 text-xs text-[var(--color-text-secondary)]">
                          via “{sug.matchedAlias}”
                        </span>
                      )}
                      {sug.matchKind === 'fuzzy' && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Did you mean?
                        </span>
                      )}
                    </span>

                    {alreadySelected ? (
                      <Badge tone="green" className="gap-1">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Selected
                      </Badge>
                    ) : (
                      <span className="text-xs font-medium text-[var(--color-accent-primary)]">
                        Add
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="primary"
          disabled={!trimmed}
          onClick={() => {
            const outcome = onSubmitInput(inputValue);
            if (outcome === 'added' || outcome === 'duplicate') {
              setInputValue('');
            }
            setIsOpen(false);
            setActiveIndex(-1);
          }}
        >
          Add Ingredient
        </Button>
      </div>

      {/* Explicit Ambiguous Term Disambiguation Panel (never auto-selects per S5-D6 & §7.1) */}
      {pendingAmbiguous && (
        <div
          role="region"
          aria-label="Resolve ambiguous ingredient"
          className="rounded-[var(--radius-lg)] border border-[var(--color-accent-highlight)]/50 bg-[var(--color-accent-highlight-soft)] p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Which ingredient did you mean by “{pendingAmbiguous.originalInput}”?
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {pendingAmbiguous.reason}
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={onDismissAmbiguous}>
              Dismiss
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {pendingAmbiguous.candidates.map((candidate) => (
              <Button
                key={candidate.ingredientId}
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  onSelectCanonical(candidate.ingredientId, pendingAmbiguous.originalInput);
                  setInputValue('');
                }}
              >
                {candidate.canonicalName}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onAddManual(pendingAmbiguous.originalInput);
                setInputValue('');
              }}
            >
              Keep “{pendingAmbiguous.originalInput}” as manual
            </Button>
          </div>
        </div>
      )}

      {/* Non-blocking duplicate / alias / manual status feedback */}
      {feedback && (
        <p
          role="status"
          aria-live="polite"
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium',
            feedback.kind === 'duplicate'
              ? 'text-[var(--color-status-warning-hover)]'
              : 'text-[var(--color-text-secondary)]',
          )}
        >
          {feedback.kind === 'duplicate' && (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </p>
      )}
    </div>
  );
}
