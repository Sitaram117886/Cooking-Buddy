import { describe, expect, it } from 'vitest';
import type { MatchingRecipeIngredientRow } from '@/types/catalogue';
import {
  compareAvailableToRequirements,
  convertQuantity,
  parseUserQuantityInput,
  UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
} from './unitConverter';

function makeRow(
  overrides: Partial<MatchingRecipeIngredientRow> = {},
): MatchingRecipeIngredientRow {
  return {
    ingredientId: 'ing-onion',
    role: 'essential',
    quantity: 1,
    quantityMax: null,
    unit: 'cup',
    unitNormalized: 'cup',
    quantityType: 'exact',
    ...overrides,
  };
}

describe('unitConverter (S5-D2 & S5-D3)', () => {
  it('converts strictly within volume and mass using approved S5-D2 standards', () => {
    const tspToMl = convertQuantity(3, 'tsp', 'ml');
    expect(tspToMl).toMatchObject({ ok: true, value: 15, dimension: 'volume', baseUnit: 'ml' });

    const tbspToTsp = convertQuantity(2, 'tbsp', 'tsp');
    expect(tbspToTsp).toMatchObject({ ok: true, value: 6 });

    const cupToMl = convertQuantity(1, 'cup', 'ml');
    expect(cupToMl).toMatchObject({ ok: true, value: 240 });

    const literToCup = convertQuantity(1.2, 'l', 'cup');
    expect(literToCup).toMatchObject({ ok: true, value: 5 });

    const kgToG = convertQuantity(0.5, 'kg', 'g');
    expect(kgToG).toMatchObject({ ok: true, value: 500, dimension: 'mass', baseUnit: 'g' });

    const lbToG = convertQuantity(1, 'lb', 'g');
    expect(lbToG.ok).toBe(true);
    if (lbToG.ok) expect(lbToG.value).toBeCloseTo(453.592, 3);

    const ozToG = convertQuantity(1, 'oz', 'g');
    expect(ozToG.ok).toBe(true);
    if (ozToG.ok) expect(ozToG.value).toBeCloseTo(28.3495, 4);
  });

  it('rejects all volume-to-mass conversions, cross-discrete conversions, and approximate units', () => {
    expect(convertQuantity(1, 'cup', 'g')).toEqual({ ok: false, reason: 'incompatible_units' });
    expect(convertQuantity(250, 'ml', 'g')).toEqual({ ok: false, reason: 'incompatible_units' });
    expect(convertQuantity(2, 'clove', 'g')).toEqual({ ok: false, reason: 'incompatible_units' });
    expect(convertQuantity(2, 'clove', 'sprig')).toEqual({
      ok: false,
      reason: 'incompatible_units',
    });
    expect(convertQuantity(1, 'pinch', 'tsp')).toEqual({ ok: false, reason: 'approximate_unit' });
    expect(convertQuantity(1, 'handful', 'cup')).toEqual({ ok: false, reason: 'approximate_unit' });
    expect(convertQuantity(2, 'clove', 'clove')).toMatchObject({ ok: true, value: 2 });
  });

  it('parses decimal, leading-dot decimal, simple fraction, and mixed fraction user quantities safely (AUD-09)', () => {
    expect(parseUserQuantityInput('2')).toBe(2);
    expect(parseUserQuantityInput('1.5')).toBe(1.5);
    expect(parseUserQuantityInput('0.5')).toBe(0.5);
    expect(parseUserQuantityInput('.5')).toBe(0.5);
    expect(parseUserQuantityInput('.25')).toBe(0.25);
    expect(parseUserQuantityInput('1/2')).toBe(0.5);
    expect(parseUserQuantityInput('1 1/2')).toBe(1.5);
    expect(parseUserQuantityInput('2-1/4')).toBe(2.25);
    expect(parseUserQuantityInput('')).toBeNull();
    expect(parseUserQuantityInput('.')).toBeNull();
    expect(parseUserQuantityInput('..5')).toBeNull();
    expect(parseUserQuantityInput('1.2.3')).toBeNull();
    expect(parseUserQuantityInput('-.5')).toBeNull();
    expect(parseUserQuantityInput('-0.5')).toBeNull();
    expect(parseUserQuantityInput('0')).toBeNull();
    expect(parseUserQuantityInput('-3')).toBeNull();
    expect(parseUserQuantityInput('1/0')).toBeNull();
    expect(parseUserQuantityInput('abc')).toBeNull();
  });

  it('handles exact, range, to_taste, as_required, approximate, unspecified, and whole-unit quirks per S5-D3', () => {
    // Exact volume comparison: 120 ml vs 1 cup (240 ml) -> partial shortage
    const shortRes = compareAvailableToRequirements(120, 'ml', [
      makeRow({ quantity: 1, unitNormalized: 'cup' }),
    ]);
    expect(shortRes.status).toBe('partial');
    expect(shortRes.shortageInBase).toBeCloseTo(120, 4);

    // Exact volume comparison: 240 ml vs 1 cup -> sufficient
    const enoughRes = compareAvailableToRequirements(240, 'ml', [
      makeRow({ quantity: 1, unitNormalized: 'cup' }),
    ]);
    expect(enoughRes.status).toBe('sufficient');
    expect(enoughRes.message).toBeNull();

    // Non-numeric presence-only: to_taste & as_required
    expect(
      compareAvailableToRequirements(null, null, [
        makeRow({ quantity: null, unit: null, unitNormalized: null, quantityType: 'to_taste' }),
      ]).status,
    ).toBe('presence_only');
    expect(
      compareAvailableToRequirements(null, null, [
        makeRow({ quantity: null, unit: null, unitNormalized: null, quantityType: 'as_required' }),
      ]).status,
    ).toBe('presence_only');

    // Approximate & unspecified -> exact "Unable to verify quantity"
    const approxRes = compareAvailableToRequirements(5, 'g', [
      makeRow({ quantity: 1, unit: 'pinch', unitNormalized: 'pinch', quantityType: 'approximate' }),
    ]);
    expect(approxRes.status).toBe('unverifiable');
    expect(approxRes.message).toBe(UNABLE_TO_VERIFY_QUANTITY_MESSAGE);

    // Whole-unit parsing quirk: non-numeric "Whole Wheat Flour" (quantity: null, unitNormalized: 'whole')
    // must NOT be treated as a numerical count
    const wholeQuirkNull = compareAvailableToRequirements(4, 'count', [
      makeRow({
        quantity: null,
        unit: 'Whole',
        unitNormalized: 'whole',
        quantityType: 'unspecified',
      }),
    ]);
    expect(wholeQuirkNull.status).toBe('unverifiable');
    expect(wholeQuirkNull.message).toBe(UNABLE_TO_VERIFY_QUANTITY_MESSAGE);

    // Numeric whole count ("4 Whole Eggs") compares safely with count
    const wholeNumeric = compareAvailableToRequirements(4, 'count', [
      makeRow({ quantity: 4, unit: 'Whole', unitNormalized: 'whole', quantityType: 'exact' }),
    ]);
    expect(wholeNumeric.status).toBe('sufficient');

    // Numeric range (2-3 Green Chillies): <2 is partial, 2 is unverifiable (meets min, below max), >=3 is sufficient
    const rangeRow = makeRow({
      quantity: 2,
      quantityMax: 3,
      unit: null,
      unitNormalized: null,
      quantityType: 'range',
    });
    expect(compareAvailableToRequirements(1, 'count', [rangeRow]).status).toBe('partial');
    const rangeMid = compareAvailableToRequirements(2, 'count', [rangeRow]);
    expect(rangeMid.status).toBe('unverifiable');
    expect(rangeMid.message).toBe(UNABLE_TO_VERIFY_QUANTITY_MESSAGE);
    expect(compareAvailableToRequirements(3, 'count', [rangeRow]).status).toBe('sufficient');
  });

  it('aggregates duplicate ingredient rows safely and preserves uncertainty on mixed/incompatible rows', () => {
    // Two compatible rows: 1 tsp + 1 tsp = 2 tsp (10 ml)
    const dupCompatible = [
      makeRow({ quantity: 1, unit: 'teaspoon', unitNormalized: 'tsp' }),
      makeRow({ quantity: 1, unit: 'teaspoon', unitNormalized: 'tsp' }),
    ];
    expect(compareAvailableToRequirements(1, 'tsp', dupCompatible).status).toBe('partial');
    expect(compareAvailableToRequirements(10, 'ml', dupCompatible).status).toBe('sufficient');

    // Mixed exact (1 tbsp) + unspecified ("to deep fry")
    const dupMixed = [
      makeRow({ quantity: 1, unit: 'tablespoon', unitNormalized: 'tbsp', quantityType: 'exact' }),
      makeRow({ quantity: null, unit: null, unitNormalized: null, quantityType: 'unspecified' }),
    ];
    // Below the known 1 tbsp -> confirmed shortage (partial)
    const mixedShort = compareAvailableToRequirements(1, 'tsp', dupMixed);
    expect(mixedShort.status).toBe('partial');
    expect(mixedShort.hasAdditionalUncertainty).toBe(true);
    // Meets the 1 tbsp, but deep-fry amount is unspecified -> unverifiable (NOT sufficient!)
    const mixedUncertain = compareAvailableToRequirements(2, 'tbsp', dupMixed);
    expect(mixedUncertain.status).toBe('unverifiable');
    expect(mixedUncertain.message).toBe(UNABLE_TO_VERIFY_QUANTITY_MESSAGE);
  });
});
