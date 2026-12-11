import { describe, expect, it } from 'vitest';
import type { FullCatalogueRecipeIngredient } from '@/types/catalogue';
import {
  clampServings,
  classifyNonlinearIngredient,
  formatCookingNumber,
  MAX_SERVINGS,
  MIN_SERVINGS,
  scaleIngredientRow,
  scaleRecipeIngredients,
} from './quantityScaler';

function makeIngredient(
  overrides: Partial<FullCatalogueRecipeIngredient>,
): FullCatalogueRecipeIngredient {
  return {
    position: 1,
    ingredientId: 'ing-onion',
    categoryId: 'cat-vegetables',
    resolutionStatus: 'mapped',
    originalText: '2 Onion - finely chopped',
    displayName: 'Onion',
    normalizedName: 'onion',
    quantity: 2,
    quantityMax: null,
    unit: null,
    unitNormalized: null,
    quantityType: 'exact',
    prepNote: 'finely chopped',
    role: 'essential',
    ...overrides,
  };
}

describe('quantityScaler (S6-D2, S6-D3, S6-D4)', () => {
  it('clamps serving counts strictly within 1..100', () => {
    expect(MIN_SERVINGS).toBe(1);
    expect(MAX_SERVINGS).toBe(100);
    expect(clampServings(0)).toBe(1);
    expect(clampServings(-10)).toBe(1);
    expect(clampServings(1)).toBe(1);
    expect(clampServings(50)).toBe(50);
    expect(clampServings(100)).toBe(100);
    expect(clampServings(150)).toBe(100);
    expect(clampServings(Number.NaN)).toBe(1);
  });

  it('scales exact quantities mathematically and preserves original quantities', () => {
    const onion = makeIngredient({
      quantity: 2,
      unit: null,
      unitNormalized: null,
      originalText: '2 Onions',
    });
    const result = scaleIngredientRow(onion, 4, 6, 'metric');
    expect(result.wasScaled).toBe(true);
    expect(result.adjustedQuantity).toBe(3);
    expect(result.adjustedDisplay).toBe('3');
    expect(result.originalDisplay).toBe('2');
    expect(result.showOriginalSecondary).toBe(true);
    // Original object untouched
    expect(onion.quantity).toBe(2);
  });

  it('scales numeric ranges on both endpoints', () => {
    const shallots = makeIngredient({
      ingredientId: 'ing-shallots',
      displayName: 'Shallots',
      normalizedName: 'shallots',
      quantity: 2,
      quantityMax: 3,
      quantityType: 'range',
      originalText: '2-3 Shallots',
    });

    const doubled = scaleIngredientRow(shallots, 4, 8, 'indian');
    expect(doubled.wasScaled).toBe(true);
    expect(doubled.adjustedQuantity).toBe(4);
    expect(doubled.adjustedQuantityMax).toBe(6);
    expect(doubled.adjustedDisplay).toBe('4–6');
    expect(doubled.originalDisplay).toBe('2–3');
    expect(doubled.showOriginalSecondary).toBe(true);
  });

  it('scales numeric approximate quantities while retaining approximate status and leaves non-numeric approximate unscaled', () => {
    const saffron = makeIngredient({
      ingredientId: 'ing-butter', // linear item with approximate numeric unit
      categoryId: 'cat-dairy',
      displayName: 'Butter',
      normalizedName: 'butter',
      quantity: 1,
      unit: 'pinch',
      unitNormalized: 'pinch',
      quantityType: 'approximate',
      originalText: '1 pinch Butter',
    });
    const scaledApprox = scaleIngredientRow(saffron, 2, 4, 'metric');
    expect(scaledApprox.wasScaled).toBe(true);
    expect(scaledApprox.isApproximate).toBe(true);
    expect(scaledApprox.adjustedQuantity).toBe(2);
    expect(scaledApprox.adjustedDisplay).toBe('2 pinch');
    expect(scaledApprox.wasUnitConverted).toBe(false);

    const handful = makeIngredient({
      ingredientId: 'ing-coriander-leaves',
      categoryId: 'cat-herbs-aromatics',
      displayName: 'Coriander Leaves',
      normalizedName: 'coriander leaves',
      quantity: null,
      unit: 'handful',
      unitNormalized: 'handful',
      quantityType: 'approximate',
      originalText: 'Coriander Leaves - a handful',
    });
    const unscaledApprox = scaleIngredientRow(handful, 2, 6, 'metric');
    expect(unscaledApprox.wasScaled).toBe(false);
    expect(unscaledApprox.isApproximate).toBe(true);
    expect(unscaledApprox.adjustedQuantity).toBeNull();
    expect(unscaledApprox.showOriginalSecondary).toBe(false);
  });

  it('never scales to_taste, as_required, unspecified, or unknown quantities', () => {
    for (const quantityType of ['to_taste', 'as_required', 'unspecified', 'unknown'] as const) {
      const ing = makeIngredient({
        quantity: null,
        unit: null,
        unitNormalized: null,
        quantityType,
      });
      const res = scaleIngredientRow(ing, 4, 12, 'metric');
      expect(res.wasScaled).toBe(false);
      expect(res.adjustedQuantity).toBeNull();
      expect(res.showOriginalSecondary).toBe(false);
    }
  });

  it('retains original quantities for nonlinear ingredients when scaled and emits generic guidance (S6-D3)', () => {
    // 1. cat-spices (e.g., Turmeric Powder, Salt)
    const turmeric = makeIngredient({
      ingredientId: 'ing-turmeric-powder',
      categoryId: 'cat-spices',
      displayName: 'Turmeric Powder',
      normalizedName: 'turmeric powder',
      quantity: 1,
      unit: 'tsp',
      unitNormalized: 'tsp',
      originalText: '1 tsp Turmeric powder',
    });
    const scaledTurmeric = scaleIngredientRow(turmeric, 4, 8, 'metric');
    expect(scaledTurmeric.wasScaled).toBe(false);
    expect(scaledTurmeric.retainedOriginalDueToNonlinearity).toBe(true);
    expect(scaledTurmeric.adjustedQuantity).toBe(1);
    expect(scaledTurmeric.adjustedDisplay).toBe('1 tsp');
    expect(scaledTurmeric.nonlinear.guidanceLabel).toBe('Adjust to taste');
    expect(scaledTurmeric.nonlinear.isGenericGuidance).toBe(true);

    // 2. Fruit Salt outside cat-spices (in cat-baking) -> Scale cautiously
    const fruitSalt = makeIngredient({
      ingredientId: 'ing-fruit-salt',
      categoryId: 'cat-baking',
      displayName: 'Fruit Salt',
      normalizedName: 'fruit salt',
      quantity: 1,
      unit: 'tsp',
      unitNormalized: 'tsp',
      originalText: '1 tsp Fruit Salt (Eno)',
    });
    const scaledFruitSalt = scaleIngredientRow(fruitSalt, 4, 8, 'metric');
    expect(scaledFruitSalt.retainedOriginalDueToNonlinearity).toBe(true);
    expect(scaledFruitSalt.adjustedQuantity).toBe(1);
    expect(scaledFruitSalt.nonlinear.guidanceKind).toBe('scale_cautiously');
    expect(scaledFruitSalt.nonlinear.guidanceLabel).toBe('Scale cautiously');

    // 3. Green chilli in cat-vegetables -> Adjust to taste
    const greenChilli = makeIngredient({
      ingredientId: 'ing-green-chilli',
      categoryId: 'cat-vegetables',
      displayName: 'Green Chilli',
      normalizedName: 'green chilli',
      quantity: 2,
      quantityMax: 3,
      quantityType: 'range',
      originalText: '2-3 Green Chillies',
    });
    const scaledChilli = scaleIngredientRow(greenChilli, 4, 12, 'metric');
    expect(scaledChilli.retainedOriginalDueToNonlinearity).toBe(true);
    expect(scaledChilli.adjustedDisplay).toBe('2–3');
    expect(scaledChilli.nonlinear.guidanceLabel).toBe('Adjust to taste');

    // 4. Defensive salt fallback outside cat-spices (excludes "unsalted butter")
    expect(
      classifyNonlinearIngredient({
        ingredientId: 'ing-custom-pink-salt',
        categoryId: 'cat-condiments-sauces',
        normalizedName: 'himalayan pink salt',
      }).isNonlinear,
    ).toBe(true);
    expect(
      classifyNonlinearIngredient({
        ingredientId: 'ing-butter',
        categoryId: 'cat-dairy',
        normalizedName: 'unsalted butter',
      }).isNonlinear,
    ).toBe(false);

    // 5. At 1x servings, nonlinear ingredients are NOT flagged as retained-due-to-scaling
    const unscaledTurmeric = scaleIngredientRow(turmeric, 4, 4, 'metric');
    expect(unscaledTurmeric.retainedOriginalDueToNonlinearity).toBe(false);
  });

  it('applies S6-D4 measurementSystem conversions strictly within same dimension', () => {
    // Metric: converts imperial lb/oz -> g/kg; retains tsp/tbsp/cup
    const lbPaneer = makeIngredient({
      ingredientId: 'ing-paneer',
      categoryId: 'cat-dairy',
      displayName: 'Paneer',
      normalizedName: 'paneer',
      quantity: 1,
      unit: 'lb',
      unitNormalized: 'lb',
      originalText: '1 lb Paneer',
    });
    const metricFromLb = scaleIngredientRow(lbPaneer, 4, 4, 'metric');
    expect(metricFromLb.wasUnitConverted).toBe(true);
    expect(metricFromLb.adjustedUnitNormalized).toBe('g');
    expect(metricFromLb.adjustedDisplay).toBe('455 g');
    expect(metricFromLb.originalDisplay).toBe('1 lb');
    expect(metricFromLb.showOriginalSecondary).toBe(true);

    const cupFlour = makeIngredient({
      ingredientId: 'ing-wheat-flour',
      categoryId: 'cat-grains',
      displayName: 'Wheat Flour',
      normalizedName: 'wheat flour',
      quantity: 1,
      unit: 'cup',
      unitNormalized: 'cup',
      originalText: '1 cup Wheat Flour',
    });
    const metricCup = scaleIngredientRow(cupFlour, 4, 4, 'metric');
    expect(metricCup.wasUnitConverted).toBe(false);
    expect(metricCup.adjustedDisplay).toBe('1 cup');

    // Imperial: converts g/kg -> oz/lb and ml/L -> tsp/tbsp/cup
    const gramsPaneer = makeIngredient({
      ingredientId: 'ing-paneer',
      categoryId: 'cat-dairy',
      displayName: 'Paneer',
      normalizedName: 'paneer',
      quantity: 200,
      unit: 'grams',
      unitNormalized: 'g',
      originalText: '200 grams Paneer',
    });
    const imperialFromGrams = scaleIngredientRow(gramsPaneer, 4, 4, 'imperial');
    expect(imperialFromGrams.wasUnitConverted).toBe(true);
    expect(imperialFromGrams.adjustedUnitNormalized).toBe('oz');
    expect(imperialFromGrams.adjustedDisplay).toBe('7.05 oz');
    expect(imperialFromGrams.originalDisplay).toBe('200 grams');
    expect(imperialFromGrams.showOriginalSecondary).toBe(true);

    const mlWaterSmall = makeIngredient({
      ingredientId: 'ing-water',
      categoryId: 'cat-liquids',
      displayName: 'Water',
      normalizedName: 'water',
      quantity: 10,
      unit: 'ml',
      unitNormalized: 'ml',
      originalText: '10 ml Water',
    });
    expect(scaleIngredientRow(mlWaterSmall, 4, 4, 'imperial').adjustedDisplay).toBe('2 tsp');

    const mlWaterMid = makeIngredient({
      ...mlWaterSmall,
      quantity: 30,
      originalText: '30 ml Water',
    });
    expect(scaleIngredientRow(mlWaterMid, 4, 4, 'imperial').adjustedDisplay).toBe('2 tbsp');

    const mlWaterCup = makeIngredient({
      ...mlWaterSmall,
      quantity: 120,
      originalText: '120 ml Water',
    });
    expect(scaleIngredientRow(mlWaterCup, 4, 4, 'imperial').adjustedDisplay).toBe('½ cup');

    // Indian: preserves authored units untouched
    const indianGrams = scaleIngredientRow(gramsPaneer, 4, 4, 'indian');
    expect(indianGrams.wasUnitConverted).toBe(false);
    expect(indianGrams.adjustedDisplay).toBe('200 grams');
  });

  it('formats kitchen-friendly fractions cleanly', () => {
    expect(formatCookingNumber(0.5, 'cup')).toBe('½');
    expect(formatCookingNumber(1.25, 'tsp')).toBe('1 ¼');
    expect(formatCookingNumber(0.333, 'cup')).toBe('⅓');
    expect(formatCookingNumber(2.75, 'tbsp')).toBe('2 ¾');
    expect(formatCookingNumber(150, 'g')).toBe('150');
  });

  it('aggregates hasRetainedNonlinearIngredients across a recipe', () => {
    const result = scaleRecipeIngredients(
      {
        servings: 4,
        ingredients: [
          makeIngredient({ position: 1, quantity: 2 }),
          makeIngredient({
            position: 2,
            ingredientId: 'ing-salt',
            categoryId: 'cat-spices',
            displayName: 'Salt',
            normalizedName: 'salt',
            quantity: 1,
            unit: 'tsp',
            unitNormalized: 'tsp',
          }),
        ],
      },
      8,
      'metric',
    );
    expect(result.isScaled).toBe(true);
    expect(result.scaleFactor).toBe(2);
    expect(result.hasRetainedNonlinearIngredients).toBe(true);
    expect(result.rows[0]?.adjustedDisplay).toBe('4');
    expect(result.rows[1]?.adjustedDisplay).toBe('1 tsp');
    expect(result.rows[1]?.retainedOriginalDueToNonlinearity).toBe(true);
  });
});
