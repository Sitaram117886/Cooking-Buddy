import type { MatchingRecipeIngredientRow } from '@/types/catalogue';

/** Exact Blueprint §5.3 / §7.2 / S5-D3 message for unreliable quantity comparisons. */
export const UNABLE_TO_VERIFY_QUANTITY_MESSAGE = 'Unable to verify quantity' as const;

export type UnitDimension = 'volume' | 'mass' | 'count' | 'discrete';

export interface UnitDefinition {
  readonly key: string;
  readonly label: string;
  readonly dimension: UnitDimension;
  /** Factor to convert 1 unit into the dimension's base unit (ml, g, count, or discrete self). */
  readonly toBaseFactor: number;
  readonly baseUnit: string;
}

/**
 * Approved S5-D2 unit conversion standards.
 * Strictly same-dimension only: zero volume-to-mass conversions and zero density tables.
 */
const UNIT_DEFINITIONS: Readonly<Record<string, UnitDefinition>> = {
  // Volume (base: ml)
  ml: { key: 'ml', label: 'ml', dimension: 'volume', toBaseFactor: 1, baseUnit: 'ml' },
  tsp: { key: 'tsp', label: 'tsp', dimension: 'volume', toBaseFactor: 5, baseUnit: 'ml' },
  tbsp: { key: 'tbsp', label: 'tbsp', dimension: 'volume', toBaseFactor: 15, baseUnit: 'ml' },
  cup: { key: 'cup', label: 'cup', dimension: 'volume', toBaseFactor: 240, baseUnit: 'ml' },
  l: { key: 'l', label: 'L', dimension: 'volume', toBaseFactor: 1000, baseUnit: 'ml' },

  // Mass (base: g)
  g: { key: 'g', label: 'g', dimension: 'mass', toBaseFactor: 1, baseUnit: 'g' },
  oz: { key: 'oz', label: 'oz', dimension: 'mass', toBaseFactor: 28.3495, baseUnit: 'g' },
  lb: { key: 'lb', label: 'lb', dimension: 'mass', toBaseFactor: 453.592, baseUnit: 'g' },
  kg: { key: 'kg', label: 'kg', dimension: 'mass', toBaseFactor: 1000, baseUnit: 'g' },

  // Count (base: count)
  count: {
    key: 'count',
    label: 'pcs / count',
    dimension: 'count',
    toBaseFactor: 1,
    baseUnit: 'count',
  },

  // Discrete same-unit-only comparisons
  clove: {
    key: 'clove',
    label: 'clove',
    dimension: 'discrete',
    toBaseFactor: 1,
    baseUnit: 'clove',
  },
  sprig: {
    key: 'sprig',
    label: 'sprig',
    dimension: 'discrete',
    toBaseFactor: 1,
    baseUnit: 'sprig',
  },
  inch: { key: 'inch', label: 'inch', dimension: 'discrete', toBaseFactor: 1, baseUnit: 'inch' },
  stalk: {
    key: 'stalk',
    label: 'stalk',
    dimension: 'discrete',
    toBaseFactor: 1,
    baseUnit: 'stalk',
  },
  small: {
    key: 'small',
    label: 'small',
    dimension: 'discrete',
    toBaseFactor: 1,
    baseUnit: 'small',
  },
  large: {
    key: 'large',
    label: 'large',
    dimension: 'discrete',
    toBaseFactor: 1,
    baseUnit: 'large',
  },
  packet: {
    key: 'packet',
    label: 'packet',
    dimension: 'discrete',
    toBaseFactor: 1,
    baseUnit: 'packet',
  },
};

/** Approximate units never undergo numerical conversion (S5-D2). */
const APPROXIMATE_UNITS = new Set<string>([
  'pinch',
  'pinches',
  'handful',
  'handfuls',
  'drop',
  'drops',
]);

const UNIT_SYNONYMS: Readonly<Record<string, string>> = {
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  cup: 'cup',
  cups: 'cup',
  l: 'l',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  count: 'count',
  piece: 'count',
  pieces: 'count',
  pc: 'count',
  pcs: 'count',
  whole: 'count',
  clove: 'clove',
  cloves: 'clove',
  sprig: 'sprig',
  sprigs: 'sprig',
  inch: 'inch',
  inches: 'inch',
  stalk: 'stalk',
  stalks: 'stalk',
  small: 'small',
  large: 'large',
  packet: 'packet',
  packets: 'packet',
};

export interface DetailedUnitOption {
  readonly value: string;
  readonly label: string;
  readonly group: 'Count' | 'Volume' | 'Weight' | 'Discrete';
}

export const DETAILED_MODE_UNIT_OPTIONS: readonly DetailedUnitOption[] = [
  { value: 'count', label: 'pcs / count', group: 'Count' },
  { value: 'tsp', label: 'tsp', group: 'Volume' },
  { value: 'tbsp', label: 'tbsp', group: 'Volume' },
  { value: 'cup', label: 'cup', group: 'Volume' },
  { value: 'ml', label: 'ml', group: 'Volume' },
  { value: 'l', label: 'L', group: 'Volume' },
  { value: 'g', label: 'g', group: 'Weight' },
  { value: 'kg', label: 'kg', group: 'Weight' },
  { value: 'oz', label: 'oz', group: 'Weight' },
  { value: 'lb', label: 'lb', group: 'Weight' },
  { value: 'clove', label: 'clove', group: 'Discrete' },
  { value: 'sprig', label: 'sprig', group: 'Discrete' },
  { value: 'inch', label: 'inch', group: 'Discrete' },
  { value: 'stalk', label: 'stalk', group: 'Discrete' },
];

export function normalizeUnitKey(unit: string | null | undefined): string | null {
  if (unit === null || unit === undefined) {
    return null;
  }
  const cleaned = unit.trim().toLowerCase();
  if (!cleaned) {
    return null;
  }
  if (APPROXIMATE_UNITS.has(cleaned)) {
    return cleaned;
  }
  return UNIT_SYNONYMS[cleaned] ?? cleaned;
}

export function isApproximateUnit(unit: string | null | undefined): boolean {
  if (!unit) return false;
  return APPROXIMATE_UNITS.has(unit.trim().toLowerCase());
}

/**
 * Resolves a unit string (or null for unitless numeric count) to its UnitDefinition.
 * Returns null if the unit is approximate or unsupported.
 */
export function resolveUnitDefinition(unit: string | null | undefined): UnitDefinition | null {
  const normalized = normalizeUnitKey(unit);
  if (normalized === null) {
    return UNIT_DEFINITIONS.count!;
  }
  if (APPROXIMATE_UNITS.has(normalized)) {
    return null;
  }
  return UNIT_DEFINITIONS[normalized] ?? null;
}

export type UnitConversionResult =
  | {
      readonly ok: true;
      readonly value: number;
      readonly dimension: UnitDimension;
      readonly baseUnit: string;
    }
  | {
      readonly ok: false;
      readonly reason:
        'invalid_amount' | 'approximate_unit' | 'unsupported_unit' | 'incompatible_units';
    };

/**
 * Converts a positive quantity from one unit to another strictly within the same physical dimension.
 * Never performs volume-to-mass conversion or invents density assumptions (S5-D2).
 */
export function convertQuantity(
  amount: number,
  fromUnit: string | null | undefined,
  toUnit: string | null | undefined,
): UnitConversionResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'invalid_amount' };
  }
  if (isApproximateUnit(fromUnit) || isApproximateUnit(toUnit)) {
    return { ok: false, reason: 'approximate_unit' };
  }

  const fromDef = resolveUnitDefinition(fromUnit);
  const toDef = resolveUnitDefinition(toUnit);
  if (!fromDef || !toDef) {
    return { ok: false, reason: 'unsupported_unit' };
  }

  if (fromDef.dimension !== toDef.dimension || fromDef.baseUnit !== toDef.baseUnit) {
    return { ok: false, reason: 'incompatible_units' };
  }

  const inBase = amount * fromDef.toBaseFactor;
  const converted = inBase / toDef.toBaseFactor;
  return {
    ok: true,
    value: converted,
    dimension: toDef.dimension,
    baseUnit: toDef.baseUnit,
  };
}

/**
 * Parses positive user-entered numeric quantities (decimals, simple fractions like "1/2",
 * mixed fractions like "1 1/2" or "1-1/2"). Returns null for empty or invalid input.
 */
export function parseUserQuantityInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Mixed fraction: "1 1/2" or "1-1/2"
  const mixedMatch = /^(\d+)\s*(?:\s|-)\s*(\d+)\s*\/\s*(\d+)$/.exec(trimmed);
  if (mixedMatch) {
    const whole = Number(mixedMatch[1]);
    const num = Number(mixedMatch[2]);
    const den = Number(mixedMatch[3]);
    if (den <= 0) return null;
    const total = whole + num / den;
    return Number.isFinite(total) && total > 0 ? total : null;
  }

  // Simple fraction: "1/2"
  const fracMatch = /^(\d+)\s*\/\s*(\d+)$/.exec(trimmed);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den <= 0) return null;
    const total = num / den;
    return Number.isFinite(total) && total > 0 ? total : null;
  }

  // Plain integer or decimal (including leading-dot decimals like ".5")
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export type QuantityComparisonStatus = 'presence_only' | 'sufficient' | 'partial' | 'unverifiable';

export interface QuantityComparisonOutcome {
  readonly status: QuantityComparisonStatus;
  /** Exact Blueprint message when status === 'unverifiable', otherwise null. */
  readonly message: typeof UNABLE_TO_VERIFY_QUANTITY_MESSAGE | null;
  /** True when status === 'partial' and another duplicate row was also unverifiable. */
  readonly hasAdditionalUncertainty: boolean;
  readonly availableInBase: number | null;
  readonly requiredMinInBase: number | null;
  readonly shortageInBase: number | null;
  readonly baseUnit: string | null;
}

const COMPARISON_EPSILON = 1e-6;

/**
 * Compares a user's available quantity/unit against one or more recipe requirement rows
 * belonging to the same canonical ingredient within one recipe (S5-D2, S5-D3).
 *
 * `scaleRatio` supports approved recipe-specific substitution ratios (defaults to 1).
 */
export function compareAvailableToRequirements(
  availableQuantity: number | null,
  availableUnit: string | null,
  requirementRows: readonly MatchingRecipeIngredientRow[],
  scaleRatio: number = 1,
): QuantityComparisonOutcome {
  if (requirementRows.length === 0) {
    return {
      status: 'presence_only',
      message: null,
      hasAdditionalUncertainty: false,
      availableInBase: null,
      requiredMinInBase: null,
      shortageInBase: null,
      baseUnit: null,
    };
  }

  if (!Number.isFinite(scaleRatio) || scaleRatio <= 0) {
    return {
      status: 'unverifiable',
      message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
      hasAdditionalUncertainty: false,
      availableInBase: null,
      requiredMinInBase: null,
      shortageInBase: null,
      baseUnit: null,
    };
  }

  const numericRows: MatchingRecipeIngredientRow[] = [];
  let hasUnverifiableRow = false;

  for (const row of requirementRows) {
    // Non-numeric presence-only requirements (S5-D3 Rule 5)
    if (row.quantityType === 'to_taste' || row.quantityType === 'as_required') {
      continue;
    }

    // Approximate, unspecified, unknown, or missing numeric quantity (including the "Whole" quirk
    // where quantity === null with unitNormalized === 'whole') cannot be numerically verified.
    if (
      row.quantity === null ||
      !Number.isFinite(row.quantity) ||
      row.quantity <= 0 ||
      row.quantityType === 'approximate' ||
      row.quantityType === 'unspecified' ||
      row.quantityType === 'unknown' ||
      isApproximateUnit(row.unitNormalized ?? row.unit)
    ) {
      hasUnverifiableRow = true;
      continue;
    }

    // Exact or Range with valid positive numeric quantity
    numericRows.push(row);
  }

  // Case 1: Only presence-only (to_taste / as_required) and/or unverifiable rows
  if (numericRows.length === 0) {
    if (hasUnverifiableRow) {
      return {
        status: 'unverifiable',
        message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
        hasAdditionalUncertainty: false,
        availableInBase: null,
        requiredMinInBase: null,
        shortageInBase: null,
        baseUnit: null,
      };
    }
    return {
      status: 'presence_only',
      message: null,
      hasAdditionalUncertainty: false,
      availableInBase: null,
      requiredMinInBase: null,
      shortageInBase: null,
      baseUnit: null,
    };
  }

  // Case 2: Recipe has numeric requirements, but user did not enter a valid quantity
  if (availableQuantity === null || !Number.isFinite(availableQuantity) || availableQuantity <= 0) {
    return {
      status: 'unverifiable',
      message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
      hasAdditionalUncertainty: false,
      availableInBase: null,
      requiredMinInBase: null,
      shortageInBase: null,
      baseUnit: null,
    };
  }

  const userUnitDef = resolveUnitDefinition(availableUnit);
  if (!userUnitDef) {
    return {
      status: 'unverifiable',
      message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
      hasAdditionalUncertainty: false,
      availableInBase: null,
      requiredMinInBase: null,
      shortageInBase: null,
      baseUnit: null,
    };
  }

  const availableInBase = availableQuantity * userUnitDef.toBaseFactor;
  let compatibleMinSum = 0;
  let compatibleMaxSum = 0;
  let compatibleRowCount = 0;
  let hasIncompatibleNumericRow = false;
  let hasOpenRange = false;

  for (const row of numericRows) {
    const reqUnitKey = row.unitNormalized ?? row.unit;
    const reqUnitDef = resolveUnitDefinition(reqUnitKey);
    if (
      !reqUnitDef ||
      reqUnitDef.dimension !== userUnitDef.dimension ||
      reqUnitDef.baseUnit !== userUnitDef.baseUnit
    ) {
      hasIncompatibleNumericRow = true;
      continue;
    }

    const reqMin = row.quantity! * scaleRatio;
    const reqMax =
      row.quantityType === 'range' && row.quantityMax !== null && row.quantityMax > row.quantity!
        ? row.quantityMax * scaleRatio
        : reqMin;

    if (reqMax > reqMin + COMPARISON_EPSILON) {
      hasOpenRange = true;
    }

    compatibleMinSum += reqMin * reqUnitDef.toBaseFactor;
    compatibleMaxSum += reqMax * reqUnitDef.toBaseFactor;
    compatibleRowCount += 1;
  }

  if (compatibleRowCount === 0) {
    return {
      status: 'unverifiable',
      message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
      hasAdditionalUncertainty: false,
      availableInBase,
      requiredMinInBase: null,
      shortageInBase: null,
      baseUnit: userUnitDef.baseUnit,
    };
  }

  // Confirmed shortage: even the verified minimum exceeds what the user has
  if (availableInBase + COMPARISON_EPSILON < compatibleMinSum) {
    return {
      status: 'partial',
      message: null,
      hasAdditionalUncertainty: hasIncompatibleNumericRow || hasUnverifiableRow,
      availableInBase,
      requiredMinInBase: compatibleMinSum,
      shortageInBase: compatibleMinSum - availableInBase,
      baseUnit: userUnitDef.baseUnit,
    };
  }

  // Uncertainty check (S5-D3):
  // Do NOT claim full sufficiency if another duplicate row is incompatible/unverifiable
  // or if user meets the range minimum but not the range maximum.
  if (
    hasIncompatibleNumericRow ||
    hasUnverifiableRow ||
    (hasOpenRange && availableInBase + COMPARISON_EPSILON < compatibleMaxSum)
  ) {
    return {
      status: 'unverifiable',
      message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
      hasAdditionalUncertainty: false,
      availableInBase,
      requiredMinInBase: compatibleMinSum,
      shortageInBase: null,
      baseUnit: userUnitDef.baseUnit,
    };
  }

  return {
    status: 'sufficient',
    message: null,
    hasAdditionalUncertainty: false,
    availableInBase,
    requiredMinInBase: compatibleMinSum,
    shortageInBase: 0,
    baseUnit: userUnitDef.baseUnit,
  };
}

/** Formats a source requirement row faithfully preserving its original unit and quantity. */
export function formatRecipeRequirementSummary(
  rows: readonly MatchingRecipeIngredientRow[],
): string {
  return rows
    .map((row) => {
      if (row.quantityType === 'to_taste') return 'to taste';
      if (row.quantityType === 'as_required') return 'as required';
      if (row.quantity === null) {
        return row.unit ? `${row.unit} (unspecified)` : 'unspecified';
      }
      const qtyPart =
        row.quantityType === 'range' && row.quantityMax !== null
          ? `${row.quantity}–${row.quantityMax}`
          : String(row.quantity);
      return row.unit ? `${qtyPart} ${row.unit}` : qtyPart;
    })
    .join(' + ');
}
