import { useCallback, useMemo, useRef, useState } from 'react';
import type { DislikedIngredientEntry } from '@/database';
import {
  createIngredientRecognizer,
  matchRecipesByIngredients,
  parseUserQuantityInput,
  type AmbiguousIngredientResolution,
  type IngredientMatchOutput,
  type IngredientRecognizer,
  type MatchingMode,
  type SelectedIngredient,
} from '@/services/ingredients';
import type { CatalogueDiscoveryBundle, CatalogueMatchingBundle } from '@/types/catalogue';

let cachedRecognizerBundle: CatalogueDiscoveryBundle | null = null;
let cachedRecognizer: IngredientRecognizer | null = null;

function getOrCreateRecognizer(bundle: CatalogueDiscoveryBundle): IngredientRecognizer {
  if (cachedRecognizer && cachedRecognizerBundle === bundle) {
    return cachedRecognizer;
  }
  cachedRecognizerBundle = bundle;
  cachedRecognizer = createIngredientRecognizer(bundle.dictionary, bundle.normalization);
  return cachedRecognizer;
}

/**
 * Lightweight in-memory SPA session state for What Can I Cook? (AUD-07).
 * Preserves selected ingredients, entered quantities/units, and Quick/Detailed mode
 * when navigating to a recipe and returning via browser Back within the same session.
 * Never persisted to IndexedDB (not a Pantry feature); a fresh page load always starts
 * in Quick Mode with no selected ingredients.
 */
export interface WhatCanICookSessionState {
  readonly mode: MatchingMode;
  readonly selectedIngredients: readonly SelectedIngredient[];
}

let inMemorySessionState: WhatCanICookSessionState = {
  mode: 'quick',
  selectedIngredients: [],
};

/**
 * Read-only accessor for Recipe Details Ingredient Analysis (Blueprint §5.4).
 * Returns the active in-memory What Can I Cook? session without introducing IndexedDB persistence.
 */
export function getWhatCanICookSessionState(): WhatCanICookSessionState {
  return inMemorySessionState;
}

export function resetWhatCanICookSessionState(): void {
  inMemorySessionState = {
    mode: 'quick',
    selectedIngredients: [],
  };
}

export interface SelectionFeedback {
  readonly kind: 'duplicate' | 'added_manual' | 'added_alias';
  readonly message: string;
}

export interface UseWhatCanICookParams {
  readonly discoveryBundle: CatalogueDiscoveryBundle | null;
  readonly matchingBundle: CatalogueMatchingBundle | null;
  readonly dislikedIngredients: readonly DislikedIngredientEntry[];
}

export interface UseWhatCanICookResult {
  readonly mode: MatchingMode;
  readonly setMode: (nextMode: MatchingMode) => void;
  readonly recognizer: IngredientRecognizer | null;
  readonly selectedIngredients: readonly SelectedIngredient[];
  readonly selectedCanonicalIds: ReadonlySet<string>;
  readonly pendingAmbiguous: AmbiguousIngredientResolution | null;
  readonly dismissAmbiguous: () => void;
  readonly feedback: SelectionFeedback | null;
  readonly clearFeedback: () => void;
  readonly addCanonical: (ingredientId: string, matchedAlias?: string | null) => boolean;
  readonly toggleCanonical: (ingredientId: string) => void;
  readonly addManual: (rawInput: string) => boolean;
  readonly submitInput: (rawInput: string) => 'added' | 'duplicate' | 'ambiguous' | 'empty';
  readonly removeIngredient: (selectionId: string) => void;
  readonly clearAllIngredients: () => void;
  readonly updateQuantityInput: (selectionId: string, rawQuantity: string) => void;
  readonly updateUnit: (selectionId: string, unit: string | null) => void;
  readonly matchOutput: IngredientMatchOutput | null;
}

/**
 * Manages What Can I Cook? ingredient selection, Quick/Detailed mode state,
 * ambiguous resolution, and pure deterministic matching (Blueprint §5.3, §7.1–§7.3).
 */
export function useWhatCanICook({
  discoveryBundle,
  matchingBundle,
  dislikedIngredients,
}: UseWhatCanICookParams): UseWhatCanICookResult {
  // Blueprint §5.3: Quick Mode is always the default on a fresh load;
  // in-memory session state restores selections/mode when returning via browser Back (AUD-07).
  const [mode, setModeState] = useState<MatchingMode>(() => inMemorySessionState.mode);
  const [selectedIngredients, setSelectedIngredientsState] = useState<SelectedIngredient[]>(() => [
    ...inMemorySessionState.selectedIngredients,
  ]);
  const [pendingAmbiguous, setPendingAmbiguous] = useState<AmbiguousIngredientResolution | null>(
    null,
  );
  const [feedback, setFeedback] = useState<SelectionFeedback | null>(null);

  // Synchronous ref mirrors committed/next selection so duplicate checks and boolean return
  // values stay pure outside React state updaters (AUD-01, StrictMode-safe).
  const selectedRef = useRef<SelectedIngredient[]>(selectedIngredients);

  const commitSelected = useCallback((next: SelectedIngredient[]) => {
    selectedRef.current = next;
    inMemorySessionState = {
      ...inMemorySessionState,
      selectedIngredients: next,
    };
    setSelectedIngredientsState(next);
  }, []);

  const setMode = useCallback((nextMode: MatchingMode) => {
    inMemorySessionState = {
      ...inMemorySessionState,
      mode: nextMode,
    };
    setModeState(nextMode);
  }, []);

  const recognizer = useMemo(
    () => (discoveryBundle ? getOrCreateRecognizer(discoveryBundle) : null),
    [discoveryBundle],
  );

  const selectedCanonicalIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of selectedIngredients) {
      if (item.kind === 'canonical' && item.ingredientId !== null) {
        ids.add(item.ingredientId);
      }
    }
    return ids;
  }, [selectedIngredients]);

  const addCanonical = useCallback(
    (ingredientId: string, matchedAlias: string | null = null): boolean => {
      if (!recognizer) return false;
      const candidate = recognizer.createCanonicalSelection(ingredientId, matchedAlias);
      if (!candidate) return false;

      const dup = recognizer.checkDuplicate(selectedRef.current, candidate);
      if (dup.isDuplicate) {
        setFeedback({
          kind: 'duplicate',
          message: matchedAlias
            ? `"${candidate.displayName}" is already selected (matched via ${matchedAlias}).`
            : `"${candidate.displayName}" is already selected.`,
        });
        setPendingAmbiguous(null);
        return false;
      }

      commitSelected([...selectedRef.current, candidate]);
      if (candidate.matchedAlias) {
        setFeedback({
          kind: 'added_alias',
          message: `Added ${candidate.displayName} (recognized from "${candidate.matchedAlias}").`,
        });
      } else {
        setFeedback(null);
      }
      setPendingAmbiguous(null);
      return true;
    },
    [recognizer, commitSelected],
  );

  const toggleCanonical = useCallback(
    (ingredientId: string) => {
      if (!recognizer) return;
      const exists = selectedRef.current.some(
        (item) => item.kind === 'canonical' && item.ingredientId === ingredientId,
      );
      if (exists) {
        commitSelected(
          selectedRef.current.filter(
            (item) => !(item.kind === 'canonical' && item.ingredientId === ingredientId),
          ),
        );
        setFeedback(null);
        return;
      }
      const candidate = recognizer.createCanonicalSelection(ingredientId);
      if (!candidate) return;
      commitSelected([...selectedRef.current, candidate]);
      setFeedback(null);
    },
    [recognizer, commitSelected],
  );

  const addManual = useCallback(
    (rawInput: string): boolean => {
      if (!recognizer) return false;
      const candidate = recognizer.createManualSelection(rawInput);
      if (!candidate) return false;

      const dup = recognizer.checkDuplicate(selectedRef.current, candidate);
      if (dup.isDuplicate) {
        setFeedback({
          kind: 'duplicate',
          message: `"${dup.existing?.displayName ?? candidate.displayName}" is already selected.`,
        });
        setPendingAmbiguous(null);
        return false;
      }

      commitSelected([...selectedRef.current, candidate]);
      setFeedback({
        kind: 'added_manual',
        message: `Kept "${candidate.displayName}" as a manual ingredient.`,
      });
      setPendingAmbiguous(null);
      return true;
    },
    [recognizer, commitSelected],
  );

  const submitInput = useCallback(
    (rawInput: string): 'added' | 'duplicate' | 'ambiguous' | 'empty' => {
      if (!recognizer) return 'empty';
      const resolved = recognizer.resolveInput(rawInput);

      if (resolved.kind === 'empty') {
        return 'empty';
      }

      if (resolved.kind === 'ambiguous') {
        setPendingAmbiguous(resolved.resolution);
        setFeedback(null);
        return 'ambiguous';
      }

      if (resolved.kind === 'exact') {
        const added = addCanonical(resolved.ingredient.ingredientId, resolved.matchedAlias);
        return added ? 'added' : 'duplicate';
      }

      // Unrecognized manual ingredient: never silently replace; keep selected as manual
      const added = addManual(resolved.originalInput);
      return added ? 'added' : 'duplicate';
    },
    [recognizer, addCanonical, addManual],
  );

  const removeIngredient = useCallback(
    (selectionId: string) => {
      commitSelected(selectedRef.current.filter((item) => item.selectionId !== selectionId));
      setFeedback(null);
    },
    [commitSelected],
  );

  const clearAllIngredients = useCallback(() => {
    commitSelected([]);
    setPendingAmbiguous(null);
    setFeedback(null);
  }, [commitSelected]);

  const updateQuantityInput = useCallback(
    (selectionId: string, rawQuantity: string) => {
      const parsed = parseUserQuantityInput(rawQuantity);
      commitSelected(
        selectedRef.current.map((item) =>
          item.selectionId === selectionId
            ? {
                ...item,
                quantityInput: rawQuantity,
                quantity: parsed,
              }
            : item,
        ),
      );
    },
    [commitSelected],
  );

  const updateUnit = useCallback(
    (selectionId: string, unit: string | null) => {
      commitSelected(
        selectedRef.current.map((item) =>
          item.selectionId === selectionId
            ? {
                ...item,
                unit: unit && unit.trim() ? unit : null,
              }
            : item,
        ),
      );
    },
    [commitSelected],
  );

  const dismissAmbiguous = useCallback(() => setPendingAmbiguous(null), []);
  const clearFeedback = useCallback(() => setFeedback(null), []);

  const matchOutput = useMemo<IngredientMatchOutput | null>(() => {
    if (!discoveryBundle || !matchingBundle) {
      return null;
    }
    return matchRecipesByIngredients({
      mode,
      selectedIngredients,
      recipes: discoveryBundle.searchIndex.recipes,
      matchingIndex: matchingBundle.matchingIndex,
      dictionary: discoveryBundle.dictionary,
      normalization: discoveryBundle.normalization,
      substitutions: matchingBundle.substitutions.approvedSubstitutions,
      dislikedIngredients,
    });
  }, [discoveryBundle, matchingBundle, mode, selectedIngredients, dislikedIngredients]);

  return {
    mode,
    setMode,
    recognizer,
    selectedIngredients,
    selectedCanonicalIds,
    pendingAmbiguous,
    dismissAmbiguous,
    feedback,
    clearFeedback,
    addCanonical,
    toggleCanonical,
    addManual,
    submitInput,
    removeIngredient,
    clearAllIngredients,
    updateQuantityInput,
    updateUnit,
    matchOutput,
  };
}
