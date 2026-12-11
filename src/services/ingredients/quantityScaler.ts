import {
  convertQuantity,
  isApproximateUnit,
  normalizeUnitKey,
  resolveUnitDefinition,
} from './unitConverter';
import type { MeasurementSystem, QuantityType } from '@/database';
import type { FullCatalogueRecipe, FullCatalogueRecipeIngredient } from '@/types/catalogue';

export const MIN_SERVINGS = 1;
export const MAX_SERVINGS = 100;

export type NonlinearGuidanceKind = 'adjust_to_taste' | 'scale_cautiously';

export interface NonlinearClassification {
  readonly isNonlinear: boolean;
  readonly guidanceKind: NonlinearGuidanceKind | null;
  /** Generic cooking guidance label (never attributed to the recipe author per S6-D3). */
  readonly guidanceLabel: string | null;
  readonly isGenericGuidance: boolean;
}

/**
 * Leavening agents and concentrated extracts whose scaling behaves nonlinearly (S6-D3).
 * Main-body baking ingredients (e.g., cocoa powder, custard powder, dark chocolate) scale linearly.
 */
const NONLINEAR_SCALE_CAUTIOUSLY_IDS = new Set<string>([
  'ing-active-dry-yeast',
  'ing-baking-powder',
  'ing-baking-soda',
  'ing-fruit-salt',
  'ing-rose-water',
  'ing-vanilla-extract',
]);

/**
 * Salts and fresh hot chillies outside or inside `cat-spices` whose seasoning intensity
 * scales nonlinearly (S6-D3). All `cat-spices` entries are also covered below.
 */
const NONLINEAR_ADJUST_TO_TASTE_IDS = new Set<string>([
  'ing-salt',
  'ing-black-salt',
  'ing-rock-salt',
  'ing-sea-salt',
  'ing-green-chilli',
  'ing-red-chilli-fresh',
]);

/**
 * Deterministic nonlinear ingredient classifier (S6-D3).
 * Covers all `cat-spices` records, salt records regardless of category, baking leaveners &
 * concentrated extracts, and fresh hot chillies, plus defensive salt-name fallback.
 */
export function classifyNonlinearIngredient(
  ingredient: Pick<FullCatalogueRecipeIngredient, 'ingredientId' | 'categoryId' | 'normalizedName'>,
): NonlinearClassification {
  const id = ingredient.ingredientId ?? '';

  if (NONLINEAR_SCALE_CAUTIOUSLY_IDS.has(id)) {
    return {
      isNonlinear: true,
      guidanceKind: 'scale_cautiously',
      guidanceLabel: 'Scale cautiously',
      isGenericGuidance: true,
    };
  }

  if (NONLINEAR_ADJUST_TO_TASTE_IDS.has(id) || ingredient.categoryId === 'cat-spices') {
    return {
      isNonlinear: true,
      guidanceKind: 'adjust_to_taste',
      guidanceLabel: 'Adjust to taste',
      isGenericGuidance: true,
    };
  }

  // Defensive check for any salt ingredient outside cat-spices (excluding "unsalted" items)
  const norm = ingredient.normalizedName.trim().toLowerCase();
  if (/\bsalt\b/.test(norm) && !/\bunsalted\b/.test(norm)) {
    return {
      isNonlinear: true,
      guidanceKind: 'adjust_to_taste',
      guidanceLabel: 'Adjust to taste',
      isGenericGuidance: true,
    };
  }

  return {
    isNonlinear: false,
    guidanceKind: null,
    guidanceLabel: null,
    isGenericGuidance: false,
  };
}

export function clampServings(value: number): number {
  if (!Number.isFinite(value)) {
    return MIN_SERVINGS;
  }
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(value)));
}

const KITCHEN_FRACTIONS: readonly { value: number; glyph: string }[] = [
  { value: 0.125, glyph: '⅛' },
  { value: 0.25, glyph: '¼' },
  { value: 1 / 3, glyph: '⅓' },
  { value: 0.5, glyph: '½' },
  { value: 2 / 3, glyph: '⅔' },
  { value: 0.75, glyph: '¾' },
];

const FRACTION_UNITS = new Set<string>([
  'tsp',
  'tbsp',
  'cup',
  'count',
  'whole',
  'clove',
  'sprig',
  'inch',
  'stalk',
  'small',
  'large',
  'packet',
  'pinch',
  'handful',
  'drop',
]);

/**
 * Formats a positive numeric cooking quantity with sensible kitchen-friendly rounding (S6-D4).
 */
export function formatCookingNumber(value: number, unitKey: string | null): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '';
  }

  const normUnit = unitKey ? normalizeUnitKey(unitKey) : null;

  // Use clean kitchen fractions for spoons, cups, counts, discrete & approximate units
  if (normUnit === null || FRACTION_UNITS.has(normUnit)) {
    const whole = Math.floor(value);
    const frac = value - whole;

    if (frac < 0.03) {
      return whole > 0 ? String(whole) : formatDecimal(value);
    }
    if (frac > 0.97) {
      return String(whole + 1);
    }

    for (const candidate of KITCHEN_FRACTIONS) {
      if (Math.abs(frac - candidate.value) <= 0.025) {
        return whole > 0 ? `${whole} ${candidate.glyph}` : candidate.glyph;
      }
    }

    return formatDecimal(value);
  }

  // Metric mass/volume: round cleanly for practical kitchen reading
  if (normUnit === 'g' || normUnit === 'ml') {
    if (value >= 100) {
      return String(Math.round(value / 5) * 5);
    }
    if (value >= 10) {
      return String(Math.round(value));
    }
    return formatDecimal(value);
  }

  if (normUnit === 'kg' || normUnit === 'l') {
    return formatDecimal(value, 2);
  }

  // Imperial oz / lb
  if (normUnit === 'oz') {
    if (value >= 10) {
      return formatDecimal(value, 1);
    }
    return formatDecimal(value, 2);
  }

  if (normUnit === 'lb') {
    return formatDecimal(value, 2);
  }

  return formatDecimal(value);
}

function formatDecimal(value: number, maxDecimals: number = 2): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(value * factor) / factor;
  if (rounded <= 0) {
    return Number(value.toPrecision(2)).toString();
  }
  return rounded.toFixed(maxDecimals).replace(/\.?0+$/, '');
}

function formatUnitDisplayLabel(
  unitKey: string | null,
  originalUnit: string | null,
  wasConverted: boolean,
): string | null {
  if (!wasConverted) {
    if (originalUnit && originalUnit.trim()) {
      return originalUnit.trim();
    }
    if (!unitKey || unitKey === 'count') {
      return null;
    }
    return unitKey;
  }

  if (!unitKey || unitKey === 'count') {
    return null;
  }
  if (unitKey === 'l') return 'L';
  return unitKey;
}

interface UnitSystemConversionOutput {
  readonly quantity: number;
  readonly quantityMax: number | null;
  readonly unitKey: string | null;
  readonly unitLabel: string | null;
  readonly wasConverted: boolean;
}

/**
 * Applies D04 / S6-D4 measurement-system conversion strictly within existing Stage 5
 * same-dimension constants (`unitConverter.ts`). Never infers volume-to-mass or density.
 */
function convertMeasurementForDisplay(
  quantity: number,
  quantityMax: number | null,
  unitNormalized: string | null,
  originalUnit: string | null,
  measurementSystem: MeasurementSystem,
): UnitSystemConversionOutput {
  const rawKey = normalizeUnitKey(unitNormalized ?? originalUnit);
  const keepOriginal = (): UnitSystemConversionOutput => ({
    quantity,
    quantityMax,
    unitKey: rawKey,
    unitLabel: formatUnitDisplayLabel(rawKey, originalUnit, false),
    wasConverted: false,
  });

  if (!rawKey || isApproximateUnit(rawKey) || measurementSystem === 'indian') {
    return keepOriginal();
  }

  const def = resolveUnitDefinition(rawKey);
  if (!def || def.dimension === 'count' || def.dimension === 'discrete') {
    return keepOriginal();
  }

  // Metric: convert supported imperial oz/lb -> g/kg; retain suitable tsp/tbsp/cup units (S6-D4)
  if (measurementSystem === 'metric') {
    if (rawKey === 'oz' || rawKey === 'lb') {
      const inGrams = convertQuantity(quantity, rawKey, 'g');
      if (!inGrams.ok) return keepOriginal();
      const maxInGrams = quantityMax !== null ? convertQuantity(quantityMax, rawKey, 'g') : null;
      if (maxInGrams && !maxInGrams.ok) return keepOriginal();

      const referenceMax = maxInGrams ? maxInGrams.value : inGrams.value;
      const targetUnit = referenceMax >= 1000 ? 'kg' : 'g';
      const convertedMin = convertQuantity(quantity, rawKey, targetUnit);
      const convertedMax =
        quantityMax !== null ? convertQuantity(quantityMax, rawKey, targetUnit) : null;
      if (!convertedMin.ok || (convertedMax && !convertedMax.ok)) return keepOriginal();

      return {
        quantity: convertedMin.value,
        quantityMax: convertedMax ? convertedMax.value : null,
        unitKey: targetUnit,
        unitLabel: formatUnitDisplayLabel(targetUnit, originalUnit, true),
        wasConverted: true,
      };
    }

    return keepOriginal();
  }

  // Imperial: convert g/kg -> oz/lb and ml/L -> tsp/tbsp/cup (S6-D4)
  if (measurementSystem === 'imperial') {
    if (rawKey === 'g' || rawKey === 'kg') {
      const inOz = convertQuantity(quantity, rawKey, 'oz');
      if (!inOz.ok) return keepOriginal();
      const maxInOz = quantityMax !== null ? convertQuantity(quantityMax, rawKey, 'oz') : null;
      if (maxInOz && !maxInOz.ok) return keepOriginal();

      const referenceMax = maxInOz ? maxInOz.value : inOz.value;
      const targetUnit = referenceMax >= 16 ? 'lb' : 'oz';
      const convertedMin = convertQuantity(quantity, rawKey, targetUnit);
      const convertedMax =
        quantityMax !== null ? convertQuantity(quantityMax, rawKey, targetUnit) : null;
      if (!convertedMin.ok || (convertedMax && !convertedMax.ok)) return keepOriginal();

      return {
        quantity: convertedMin.value,
        quantityMax: convertedMax ? convertedMax.value : null,
        unitKey: targetUnit,
        unitLabel: formatUnitDisplayLabel(targetUnit, originalUnit, true),
        wasConverted: true,
      };
    }

    if (rawKey === 'ml' || rawKey === 'l') {
      const inMl = convertQuantity(quantity, rawKey, 'ml');
      if (!inMl.ok) return keepOriginal();
      const maxInMl = quantityMax !== null ? convertQuantity(quantityMax, rawKey, 'ml') : null;
      if (maxInMl && !maxInMl.ok) return keepOriginal();

      // Clean culinary volume thresholds: <15 ml -> tsp, 15..59 ml -> tbsp, >=60 ml (1/4 cup) -> cup
      const referenceValue = inMl.value;
      const targetUnit = referenceValue >= 60 ? 'cup' : referenceValue >= 15 ? 'tbsp' : 'tsp';
      const convertedMin = convertQuantity(quantity, rawKey, targetUnit);
      const convertedMax =
        quantityMax !== null ? convertQuantity(quantityMax, rawKey, targetUnit) : null;
      if (!convertedMin.ok || (convertedMax && !convertedMax.ok)) return keepOriginal();

      return {
        quantity: convertedMin.value,
        quantityMax: convertedMax ? convertedMax.value : null,
        unitKey: targetUnit,
        unitLabel: formatUnitDisplayLabel(targetUnit, originalUnit, true),
        wasConverted: true,
      };
    }
  }

  return keepOriginal();
}

function formatNumericPair(
  qty: number,
  qtyMax: number | null,
  unitKey: string | null,
  unitLabel: string | null,
  isRange: boolean,
): string {
  const minText = formatCookingNumber(qty, unitKey);
  const numberPart =
    isRange && qtyMax !== null && qtyMax > qty
      ? `${minText}–${formatCookingNumber(qtyMax, unitKey)}`
      : minText;
  return unitLabel ? `${numberPart} ${unitLabel}` : numberPart;
}

export function formatOriginalIngredientQuantity(
  ingredient: Pick<
    FullCatalogueRecipeIngredient,
    'quantity' | 'quantityMax' | 'unit' | 'unitNormalized' | 'quantityType'
  >,
): string {
  switch (ingredient.quantityType) {
    case 'to_taste':
      return 'To taste';
    case 'as_required':
      return 'As required';
    case 'unspecified':
      return ingredient.unit ? `${ingredient.unit} (unspecified)` : 'Unspecified';
    case 'unknown':
      return 'Unknown quantity';
    case 'approximate': {
      if (ingredient.quantity === null || ingredient.quantity <= 0) {
        return ingredient.unit ? `Approx. (${ingredient.unit})` : 'Approximate';
      }
      const key = normalizeUnitKey(ingredient.unitNormalized ?? ingredient.unit);
      const label = formatUnitDisplayLabel(key, ingredient.unit, false);
      return formatNumericPair(ingredient.quantity, null, key, label, false);
    }
    case 'range': {
      if (ingredient.quantity === null || ingredient.quantity <= 0) {
        return 'Unspecified';
      }
      const key = normalizeUnitKey(ingredient.unitNormalized ?? ingredient.unit);
      const label = formatUnitDisplayLabel(key, ingredient.unit, false);
      return formatNumericPair(ingredient.quantity, ingredient.quantityMax, key, label, true);
    }
    case 'exact': {
      if (ingredient.quantity === null || ingredient.quantity <= 0) {
        return 'Unspecified';
      }
      const key = normalizeUnitKey(ingredient.unitNormalized ?? ingredient.unit);
      const label = formatUnitDisplayLabel(key, ingredient.unit, false);
      return formatNumericPair(ingredient.quantity, null, key, label, false);
    }
  }
}

export interface ScaledIngredientRow {
  readonly ingredient: FullCatalogueRecipeIngredient;
  readonly quantityType: QuantityType;
  /** Prominent display string for the ingredient quantity. */
  readonly adjustedDisplay: string;
  /** Original authored quantity display string (always preserved). */
  readonly originalDisplay: string;
  /** True when adjustedDisplay differs from originalDisplay due to scaling or unit conversion. */
  readonly showOriginalSecondary: boolean;
  readonly adjustedQuantity: number | null;
  readonly adjustedQuantityMax: number | null;
  readonly adjustedUnitNormalized: string | null;
  readonly wasScaled: boolean;
  readonly wasUnitConverted: boolean;
  readonly isApproximate: boolean;
  /** True when S6-D3 retained the original quantity because the ingredient is nonlinear and servings changed. */
  readonly retainedOriginalDueToNonlinearity: boolean;
  readonly nonlinear: NonlinearClassification;
}

export interface ScaledRecipeIngredientsResult {
  readonly baseServings: number;
  readonly selectedServings: number;
  readonly scaleFactor: number;
  readonly isScaled: boolean;
  readonly measurementSystem: MeasurementSystem;
  readonly hasRetainedNonlinearIngredients: boolean;
  readonly rows: readonly ScaledIngredientRow[];
}

/**
 * Scales and formats a single recipe ingredient deterministically (Blueprint §7.2; S6-D2, S6-D3, S6-D4).
 * Never mutates the source ingredient record.
 */
export function scaleIngredientRow(
  ingredient: FullCatalogueRecipeIngredient,
  baseServings: number,
  selectedServings: number,
  measurementSystem: MeasurementSystem = 'metric',
): ScaledIngredientRow {
  const safeBase = baseServings > 0 ? baseServings : 1;
  const safeSelected = clampServings(selectedServings);
  const isScaled = safeSelected !== safeBase;
  const scaleFactor = safeSelected / safeBase;

  const originalDisplay = formatOriginalIngredientQuantity(ingredient);
  const nonlinear = classifyNonlinearIngredient(ingredient);
  const isApproximate = ingredient.quantityType === 'approximate';

  // Non-scalable quantity types never scale mathematically (S6-D3)
  if (
    ingredient.quantityType === 'to_taste' ||
    ingredient.quantityType === 'as_required' ||
    ingredient.quantityType === 'unspecified' ||
    ingredient.quantityType === 'unknown'
  ) {
    return {
      ingredient,
      quantityType: ingredient.quantityType,
      adjustedDisplay: originalDisplay,
      originalDisplay,
      showOriginalSecondary: false,
      adjustedQuantity: null,
      adjustedQuantityMax: null,
      adjustedUnitNormalized: ingredient.unitNormalized,
      wasScaled: false,
      wasUnitConverted: false,
      isApproximate: false,
      retainedOriginalDueToNonlinearity: false,
      nonlinear,
    };
  }

  // Non-numeric approximate (e.g., "handful", "a few", "few drops"): retain original unscaled (S6-D3)
  if (
    ingredient.quantity === null ||
    !Number.isFinite(ingredient.quantity) ||
    ingredient.quantity <= 0
  ) {
    return {
      ingredient,
      quantityType: ingredient.quantityType,
      adjustedDisplay: originalDisplay,
      originalDisplay,
      showOriginalSecondary: false,
      adjustedQuantity: null,
      adjustedQuantityMax: null,
      adjustedUnitNormalized: ingredient.unitNormalized,
      wasScaled: false,
      wasUnitConverted: false,
      isApproximate,
      retainedOriginalDueToNonlinearity: false,
      nonlinear,
    };
  }

  // S6-D3: Nonlinear ingredients retain their original authored quantities when servings change
  const retainedOriginalDueToNonlinearity = isScaled && nonlinear.isNonlinear;
  const effectiveFactor = retainedOriginalDueToNonlinearity ? 1 : scaleFactor;
  const wasScaled = isScaled && !retainedOriginalDueToNonlinearity;

  const scaledMin = ingredient.quantity * effectiveFactor;
  const isRange =
    ingredient.quantityType === 'range' &&
    ingredient.quantityMax !== null &&
    ingredient.quantityMax > ingredient.quantity;
  const scaledMax = isRange ? ingredient.quantityMax! * effectiveFactor : null;

  // Apply D04 / S6-D4 measurement system conversion (never converts approximate units)
  const converted = isApproximate
    ? {
        quantity: scaledMin,
        quantityMax: scaledMax,
        unitKey: normalizeUnitKey(ingredient.unitNormalized ?? ingredient.unit),
        unitLabel: formatUnitDisplayLabel(
          normalizeUnitKey(ingredient.unitNormalized ?? ingredient.unit),
          ingredient.unit,
          false,
        ),
        wasConverted: false,
      }
    : convertMeasurementForDisplay(
        scaledMin,
        scaledMax,
        ingredient.unitNormalized,
        ingredient.unit,
        measurementSystem,
      );

  const adjustedDisplay = formatNumericPair(
    converted.quantity,
    converted.quantityMax,
    converted.unitKey,
    converted.unitLabel,
    isRange,
  );

  const showOriginalSecondary =
    (wasScaled || converted.wasConverted) && adjustedDisplay !== originalDisplay;

  return {
    ingredient,
    quantityType: ingredient.quantityType,
    adjustedDisplay,
    originalDisplay,
    showOriginalSecondary,
    adjustedQuantity: converted.quantity,
    adjustedQuantityMax: converted.quantityMax,
    adjustedUnitNormalized: converted.unitKey,
    wasScaled,
    wasUnitConverted: converted.wasConverted,
    isApproximate,
    retainedOriginalDueToNonlinearity,
    nonlinear,
  };
}

/**
 * Scales all ingredients of a recipe deterministically without mutating the source recipe.
 */
export function scaleRecipeIngredients(
  recipe: Pick<FullCatalogueRecipe, 'servings' | 'ingredients'>,
  selectedServings: number,
  measurementSystem: MeasurementSystem = 'metric',
): ScaledRecipeIngredientsResult {
  const safeBase = recipe.servings > 0 ? recipe.servings : 1;
  const safeSelected = clampServings(selectedServings);
  const rows = recipe.ingredients.map((ing) =>
    scaleIngredientRow(ing, safeBase, safeSelected, measurementSystem),
  );

  return {
    baseServings: safeBase,
    selectedServings: safeSelected,
    scaleFactor: safeSelected / safeBase,
    isScaled: safeSelected !== safeBase,
    measurementSystem,
    hasRetainedNonlinearIngredients: rows.some((r) => r.retainedOriginalDueToNonlinearity),
    rows,
  };
}
