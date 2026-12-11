import { describe, expect, it } from 'vitest';
import dictionaryJson from '../../../recipe-data/ingredients/dictionary.json';
import matchingIndexJson from '../../../recipe-data/matching-index.json';
import normalizationJson from '../../../recipe-data/ingredients/normalization_mappings.json';
import searchIndexJson from '../../../recipe-data/search-index.json';
import substitutionsJson from '../../../recipe-data/ingredients/substitutions.json';
import type { DislikedIngredientEntry } from '@/database';
import type {
  CatalogueIngredientDictionary,
  CatalogueMatchingIndex,
  CatalogueNormalizationMappings,
  CatalogueRecipeSummary,
  CatalogueSearchIndex,
  CatalogueSubstitutionEntry,
  CatalogueSubstitutionsFile,
  MatchingRecipeIngredientRow,
} from '@/types/catalogue';
import { createIngredientRecognizer, type SelectedIngredient } from './ingredientRecognizer';
import { analyzeRecipeIngredients, matchRecipesByIngredients } from './matchingEngine';
import { UNABLE_TO_VERIFY_QUANTITY_MESSAGE } from './unitConverter';

const dictionary = dictionaryJson as unknown as CatalogueIngredientDictionary;
const normalization = normalizationJson as unknown as CatalogueNormalizationMappings;
const searchIndex = searchIndexJson as unknown as CatalogueSearchIndex;
const productionSubstitutions = substitutionsJson as unknown as CatalogueSubstitutionsFile;
const recognizer = createIngredientRecognizer(dictionary, normalization);

function unpackProductionMatchingIndex(): CatalogueMatchingIndex {
  const raw = matchingIndexJson as unknown as {
    schemaVersion: string;
    catalogueVersion: string;
    recipeCount: number;
    ingredientRowCount: number;
    recipes: Array<{
      recipeId: string;
      ingredients: Array<
        [
          string,
          'essential' | 'optional',
          number | null,
          number | null,
          string | null,
          string | null,
          MatchingRecipeIngredientRow['quantityType'],
        ]
      >;
    }>;
  };
  return {
    schemaVersion: raw.schemaVersion,
    catalogueVersion: raw.catalogueVersion,
    recipeCount: raw.recipeCount,
    ingredientRowCount: raw.ingredientRowCount,
    recipes: raw.recipes.map((r) => ({
      recipeId: r.recipeId,
      ingredients: r.ingredients.map(
        ([ingredientId, role, quantity, quantityMax, unit, unitNormalized, quantityType]) => ({
          ingredientId,
          role,
          quantity,
          quantityMax,
          unit,
          unitNormalized,
          quantityType,
        }),
      ),
    })),
  };
}

const productionMatchingIndex = unpackProductionMatchingIndex();

function makeSelection(
  ingredientId: string,
  qty: number | null = null,
  unit: string | null = null,
): SelectedIngredient {
  const base = recognizer.createCanonicalSelection(ingredientId)!;
  return {
    ...base,
    quantityInput: qty !== null ? String(qty) : '',
    quantity: qty,
    unit,
  };
}

function makeFixtureRecipe(recipeId: string, name: string): CatalogueRecipeSummary {
  return {
    recipeId,
    chunkId: 'recipes-001',
    name,
    cuisineGroup: 'Indian',
    cuisineDisplay: 'Indian',
    courseDisplay: 'Lunch',
    isDietLikeCourse: false,
    totalTimeMins: 25,
    difficulty: 'Medium',
    quickEasyBucket: '15_to_30',
    placeholderKey: 'placeholder-indian',
    ingredientIds: [],
    verifiedAllergenIds: [],
    needsReviewAllergenIds: [],
    hasUnresolvedOrAmbiguousIngredients: false,
  };
}

describe('matchingEngine (Blueprint §5.3, §7.2, §7.3; S5-D2..S5-D6)', () => {
  it('enforces Quick Mode presence-only, Ready/Almost/Explore priority, single-group placement, and zero staple assumptions', () => {
    const recipes = [
      makeFixtureRecipe('r-ready', 'Simple Potato Onion'),
      makeFixtureRecipe('r-almost', 'Aloo Tamatar (1 missing + optional garnish)'),
      makeFixtureRecipe('r-explore', 'Spiced Curry (4 missing)'),
    ];
    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 3,
      ingredientRowCount: 12,
      recipes: [
        {
          recipeId: 'r-ready',
          ingredients: [
            {
              ingredientId: 'ing-potato',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-onion',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            // Optional garnish does not block Ready to Cook
            {
              ingredientId: 'ing-coriander-leaves',
              role: 'optional',
              quantity: 2,
              quantityMax: null,
              unit: 'tablespoons',
              unitNormalized: 'tbsp',
              quantityType: 'exact',
            },
          ],
        },
        {
          recipeId: 'r-almost',
          ingredients: [
            {
              ingredientId: 'ing-potato',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            // Salt is NOT assumed available (assumesStaplesAvailable: false) -> 1 missing -> Almost Ready
            {
              ingredientId: 'ing-salt',
              role: 'essential',
              quantity: null,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'to_taste',
            },
            {
              ingredientId: 'ing-mint-leaves',
              role: 'optional',
              quantity: null,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'unspecified',
            },
          ],
        },
        {
          recipeId: 'r-explore',
          ingredients: [
            {
              ingredientId: 'ing-potato',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-salt',
              role: 'essential',
              quantity: null,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'to_taste',
            },
            {
              ingredientId: 'ing-turmeric-powder',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'teaspoon',
              unitNormalized: 'tsp',
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-cumin-seeds',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'teaspoon',
              unitNormalized: 'tsp',
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-sunflower-oil',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: 'tablespoons',
              unitNormalized: 'tbsp',
              quantityType: 'exact',
            },
          ],
        },
      ],
    };

    // Quick Mode ignores quantities (even a tiny entered quantity stays Available in Quick Mode)
    const output = matchRecipesByIngredients({
      mode: 'quick',
      selectedIngredients: [makeSelection('ing-potato', 0.1, 'count'), makeSelection('ing-onion')],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
    });

    expect(output.ready.map((r) => r.recipe.recipeId)).toEqual(['r-ready']);
    expect(output.almostReady.map((r) => r.recipe.recipeId)).toEqual(['r-almost']);
    expect(output.exploreMore.map((r) => r.recipe.recipeId)).toEqual(['r-explore']);
    expect(output.almostReady[0]?.missingEssentialCount).toBe(1);
    expect(output.exploreMore[0]?.missingEssentialCount).toBe(4);
    // Each recipe appears in at most one group
    const allIds = [...output.ready, ...output.almostReady, ...output.exploreMore].map(
      (r) => r.recipe.recipeId,
    );
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it('handles Detailed Mode shortages, duplicate ingredient aggregation, and uncertainty without manufacturing missing counts', () => {
    const recipes = [
      makeFixtureRecipe('r-verified', 'Verified Sufficient'),
      makeFixtureRecipe('r-short', 'Duplicate Cumin Shortage'),
      makeFixtureRecipe('r-uncertain', 'Incompatible Unit Uncertainty'),
    ];
    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 3,
      ingredientRowCount: 6,
      recipes: [
        {
          recipeId: 'r-verified',
          ingredients: [
            {
              ingredientId: 'ing-milk',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'cup',
              unitNormalized: 'cup',
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-salt',
              role: 'essential',
              quantity: null,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'to_taste',
            },
          ],
        },
        {
          recipeId: 'r-short',
          ingredients: [
            // Two duplicate rows for ing-cumin-seeds (1 tsp + 1 tsp = 2 tsp total): counts as ONE essential ingredient!
            {
              ingredientId: 'ing-cumin-seeds',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'teaspoon',
              unitNormalized: 'tsp',
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-cumin-seeds',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'teaspoon',
              unitNormalized: 'tsp',
              quantityType: 'exact',
            },
          ],
        },
        {
          recipeId: 'r-uncertain',
          ingredients: [
            // Recipe asks for cup (volume); user provides g (mass) -> Unable to verify quantity (no volume-to-mass conversion)
            {
              ingredientId: 'ing-sugar',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'cup',
              unitNormalized: 'cup',
              quantityType: 'exact',
            },
          ],
        },
      ],
    };

    const output = matchRecipesByIngredients({
      mode: 'detailed',
      selectedIngredients: [
        makeSelection('ing-milk', 250, 'ml'), // >= 240 ml -> sufficient
        makeSelection('ing-salt'), // to_taste -> presence_only (sufficient!)
        makeSelection('ing-cumin-seeds', 1, 'tsp'), // < 2 tsp aggregated -> 1 Partial
        makeSelection('ing-sugar', 200, 'g'), // volume vs mass -> unverifiable
      ],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
    });

    expect(output.ready.map((r) => r.recipe.recipeId)).toEqual(['r-verified']);

    const shortRecipe = output.almostReady.find((r) => r.recipe.recipeId === 'r-short');
    expect(shortRecipe).toBeDefined();
    expect(shortRecipe?.totalEssentialCount).toBe(1); // deduplicated!
    expect(shortRecipe?.partialEssentialCount).toBe(1);
    expect(shortRecipe?.missingEssentialCount).toBe(0);
    expect(shortRecipe?.essentialIngredients[0]?.state).toBe('partial');

    // Uncertain recipe is NOT classified as Ready to Cook, AND has 0 manufactured missing/shortage counts
    const uncertainRecipe = output.almostReady.find((r) => r.recipe.recipeId === 'r-uncertain');
    expect(uncertainRecipe).toBeDefined();
    expect(uncertainRecipe?.classificationReason).toBe('quantity_unverified');
    expect(uncertainRecipe?.missingEssentialCount).toBe(0);
    expect(uncertainRecipe?.partialEssentialCount).toBe(0);
    expect(uncertainRecipe?.unverifiableEssentialCount).toBe(1);
    expect(uncertainRecipe?.essentialIngredients[0]?.quantityNotice).toBe(
      UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
    );
  });

  it('evaluates only explicitly approved recipe-specific substitutions with ratios and rejects pending/rejected/wrong-recipe entries', () => {
    const recipes = [makeFixtureRecipe('r-sub', 'Paneer Gravy')];
    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 1,
      ingredientRowCount: 2,
      recipes: [
        {
          recipeId: 'r-sub',
          ingredients: [
            {
              ingredientId: 'ing-paneer',
              role: 'essential',
              quantity: 200,
              quantityMax: null,
              unit: 'grams',
              unitNormalized: 'g',
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-butter',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: 'tablespoons',
              unitNormalized: 'tbsp',
              quantityType: 'exact',
            },
          ],
        },
      ],
    };

    const fixtureSubs: CatalogueSubstitutionEntry[] = [
      // Approved for r-sub: paneer -> tofu at 1.25 ratio (requires 250g tofu for 200g paneer)
      {
        substitutionId: 'sub-1',
        recipeId: 'r-sub',
        originalIngredientId: 'ing-paneer',
        substituteIngredientId: 'ing-tofu',
        ratio: 1.25,
        notes: 'Firm tofu works in this gravy.',
        approvalStatus: 'approved',
      },
      // Pending -> must NEVER count
      {
        substitutionId: 'sub-2',
        recipeId: 'r-sub',
        originalIngredientId: 'ing-butter',
        substituteIngredientId: 'ing-ghee',
        ratio: 1,
        notes: 'Pending review',
        approvalStatus: 'pending_review',
      },
      // Rejected -> must NEVER count
      {
        substitutionId: 'sub-3',
        recipeId: 'r-sub',
        originalIngredientId: 'ing-butter',
        substituteIngredientId: 'ing-olive-oil',
        ratio: 1,
        notes: 'Rejected',
        approvalStatus: 'rejected',
      },
      // Approved for DIFFERENT recipe -> must NEVER count for r-sub
      {
        substitutionId: 'sub-4',
        recipeId: 'r-other',
        originalIngredientId: 'ing-butter',
        substituteIngredientId: 'ing-sunflower-oil',
        ratio: 1,
        notes: 'Other recipe only',
        approvalStatus: 'approved',
      },
    ];

    // Quick Mode: tofu covers paneer (Substituted); pending/rejected/other-recipe subs for butter do NOT cover butter
    const quickOut = matchRecipesByIngredients({
      mode: 'quick',
      selectedIngredients: [
        makeSelection('ing-tofu'),
        makeSelection('ing-ghee'),
        makeSelection('ing-olive-oil'),
        makeSelection('ing-sunflower-oil'),
      ],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
      substitutions: fixtureSubs,
    });
    expect(quickOut.almostReady).toHaveLength(1);
    expect(quickOut.almostReady[0]?.substitutedEssentialCount).toBe(1);
    expect(quickOut.almostReady[0]?.missingEssentialCount).toBe(1);

    // Detailed Mode with butter + 200g tofu (needs 200 * 1.25 = 250g tofu) -> partial shortage
    const detailedShort = matchRecipesByIngredients({
      mode: 'detailed',
      selectedIngredients: [
        makeSelection('ing-tofu', 200, 'g'),
        makeSelection('ing-butter', 2, 'tbsp'),
      ],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
      substitutions: fixtureSubs,
    });
    expect(detailedShort.ready).toHaveLength(0);
    expect(detailedShort.almostReady[0]?.partialEssentialCount).toBe(1);

    // Detailed Mode with butter + 250g tofu -> Ready to Cook (Substituted + sufficient!)
    const detailedReady = matchRecipesByIngredients({
      mode: 'detailed',
      selectedIngredients: [
        makeSelection('ing-tofu', 250, 'g'),
        makeSelection('ing-butter', 2, 'tbsp'),
      ],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
      substitutions: fixtureSubs,
    });
    expect(detailedReady.ready).toHaveLength(1);
    expect(detailedReady.ready[0]?.substitutedEssentialCount).toBe(1);

    // Verify production substitutions file remains empty
    expect(productionSubstitutions.approvedSubstitutions).toEqual([]);
  });

  it('evaluates D02 canonical and manual disliked ingredients safely without hiding recipes or crossing distinct identities', () => {
    const recipes = [
      makeFixtureRecipe('r-karela', 'Masala Karela'),
      makeFixtureRecipe('r-coriander-seeds', 'Coriander Seed Curry'),
    ];
    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 2,
      ingredientRowCount: 4,
      recipes: [
        {
          recipeId: 'r-karela',
          ingredients: [
            {
              ingredientId: 'ing-bitter-gourd',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-onion',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
          ],
        },
        {
          recipeId: 'r-coriander-seeds',
          ingredients: [
            {
              ingredientId: 'ing-coriander-seeds',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: 'teaspoon',
              unitNormalized: 'tsp',
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-onion',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
          ],
        },
      ],
    };

    const dislikes: DislikedIngredientEntry[] = [
      {
        id: 'd-1',
        kind: 'canonical',
        ingredientId: 'ing-bitter-gourd',
        displayName: 'Bitter Gourd',
        normalizedKey: 'bitter gourd',
      },
      // Disliking coriander leaves must NOT flag coriander seeds
      {
        id: 'd-2',
        kind: 'canonical',
        ingredientId: 'ing-coriander-leaves',
        displayName: 'Coriander Leaves',
        normalizedKey: 'coriander leaves',
      },
      // Manual ambiguous term "dhaniya" must NOT guess coriander seeds
      {
        id: 'd-3',
        kind: 'manual',
        ingredientId: null,
        displayName: 'dhaniya',
        normalizedKey: 'dhaniya',
      },
    ];

    const out = matchRecipesByIngredients({
      mode: 'quick',
      selectedIngredients: [makeSelection('ing-onion')],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
      dislikedIngredients: dislikes,
    });

    // Neither recipe is hidden; only r-karela is flagged with neutral dislike metadata
    expect(out.almostReady).toHaveLength(2);
    const karela = out.almostReady.find((r) => r.recipe.recipeId === 'r-karela');
    const seeds = out.almostReady.find((r) => r.recipe.recipeId === 'r-coriander-seeds');
    expect(karela?.dislikes.hasDislikedIngredients).toBe(true);
    expect(karela?.dislikes.matchedDislikes[0]?.displayName).toBe('Bitter Gourd');
    expect(seeds?.dislikes.hasDislikedIngredients).toBe(false);
  });

  it('does not fabricate matches for unknown manual-only ingredients and matches all 2,594 production recipes well under 300ms', () => {
    const manualOnly = recognizer.createManualSelection('Dragon Fruit')!;
    const manualOut = matchRecipesByIngredients({
      mode: 'quick',
      selectedIngredients: [manualOnly],
      recipes: searchIndex.recipes,
      matchingIndex: productionMatchingIndex,
      dictionary,
      normalization,
      substitutions: productionSubstitutions.approvedSubstitutions,
    });
    expect(manualOut.totalMatched).toBe(0);
    expect(manualOut.manualSelectedCount).toBe(1);

    // Performance benchmark against real 2,594-recipe production matching index
    const realSelection = [
      makeSelection('ing-potato', 4, 'count'),
      makeSelection('ing-onion', 3, 'count'),
      makeSelection('ing-tomato', 3, 'count'),
      makeSelection('ing-salt'),
      makeSelection('ing-turmeric-powder', 2, 'tsp'),
      makeSelection('ing-cumin-seeds', 2, 'tsp'),
      makeSelection('ing-red-chilli-powder', 2, 'tsp'),
      makeSelection('ing-sunflower-oil', 4, 'tbsp'),
    ];

    const t0 = performance.now();
    const realOut = matchRecipesByIngredients({
      mode: 'detailed',
      selectedIngredients: realSelection,
      recipes: searchIndex.recipes,
      matchingIndex: productionMatchingIndex,
      dictionary,
      normalization,
      substitutions: productionSubstitutions.approvedSubstitutions,
    });
    const elapsedMs = performance.now() - t0;

    expect(realOut.totalMatched).toBeGreaterThan(100);
    expect(elapsedMs).toBeLessThan(300);
  });

  it('retains both essential and optional rows when the same canonical ingredient appears in both roles (AUD-05)', () => {
    // 1. Controlled fixture
    const recipes = [makeFixtureRecipe('r-dual-role', 'Dual Role Garnish Dish')];
    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 1,
      ingredientRowCount: 3,
      recipes: [
        {
          recipeId: 'r-dual-role',
          ingredients: [
            {
              ingredientId: 'ing-green-chilli',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-green-chilli',
              role: 'optional',
              quantity: 1,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-onion',
              role: 'essential',
              quantity: 1,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
          ],
        },
      ],
    };

    const out = matchRecipesByIngredients({
      mode: 'quick',
      selectedIngredients: [makeSelection('ing-onion')],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
    });
    expect(out.almostReady).toHaveLength(1);
    const match = out.almostReady[0]!;
    // Essential missing count is 1 (not 2!), and optional garnish row is ALSO retained
    expect(match.missingEssentialCount).toBe(1);
    expect(match.essentialIngredients.map((i) => i.ingredientId)).toEqual([
      'ing-green-chilli',
      'ing-onion',
    ]);
    expect(match.optionalIngredients.map((i) => i.ingredientId)).toEqual(['ing-green-chilli']);

    // 2. Actual production catalogue data (cb-in-00351 has ing-green-chilli as both essential and optional)
    const prodRecipe = searchIndex.recipes.find((r) => r.recipeId === 'cb-in-00351')!;
    expect(prodRecipe).toBeDefined();
    const prodOut = matchRecipesByIngredients({
      mode: 'quick',
      selectedIngredients: [makeSelection('ing-green-chilli')],
      recipes: [prodRecipe],
      matchingIndex: productionMatchingIndex,
      dictionary,
      normalization,
    });
    const prodMatch = [...prodOut.ready, ...prodOut.almostReady, ...prodOut.exploreMore][0]!;
    expect(prodMatch.essentialIngredients.some((i) => i.ingredientId === 'ing-green-chilli')).toBe(
      true,
    );
    expect(prodMatch.optionalIngredients.some((i) => i.ingredientId === 'ing-green-chilli')).toBe(
      true,
    );
  });

  it('keeps 4+ unverifiable essential ingredients out of Explore More, handles whole+null quirk through matchingEngine, and matches non-ambiguous manual dislikes (AUD-03, AUD-08)', () => {
    const recipes = [
      makeFixtureRecipe('r-four-unverifiable', 'Four Unverifiable Essential Items'),
      makeFixtureRecipe('r-whole-null', 'Whole Wheat Flour Quirk Dish'),
    ];
    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 2,
      ingredientRowCount: 5,
      recipes: [
        {
          recipeId: 'r-four-unverifiable',
          ingredients: [
            {
              ingredientId: 'ing-potato',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-onion',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-tomato',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
            {
              ingredientId: 'ing-bitter-gourd',
              role: 'essential',
              quantity: 2,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
            },
          ],
        },
        {
          recipeId: 'r-whole-null',
          ingredients: [
            // Non-numeric "Whole Wheat Flour - for dusting" (quantity: null, unitNormalized: 'whole')
            {
              ingredientId: 'ing-whole-wheat-flour',
              role: 'essential',
              quantity: null,
              quantityMax: null,
              unit: 'Whole',
              unitNormalized: 'whole',
              quantityType: 'unspecified',
            },
          ],
        },
      ],
    };

    const manualDislikes: DislikedIngredientEntry[] = [
      {
        id: 'd-manual-karela',
        kind: 'manual',
        ingredientId: null,
        displayName: 'Karela',
        normalizedKey: 'karela',
      },
    ];

    const out = matchRecipesByIngredients({
      mode: 'detailed',
      selectedIngredients: [
        makeSelection('ing-potato'), // missing qty -> unverifiable
        makeSelection('ing-onion'), // missing qty -> unverifiable
        makeSelection('ing-tomato'), // missing qty -> unverifiable
        makeSelection('ing-bitter-gourd'), // missing qty -> unverifiable
        makeSelection('ing-whole-wheat-flour', 2, 'count'), // must NOT verify against null+whole!
      ],
      recipes,
      matchingIndex,
      dictionary,
      normalization,
      dislikedIngredients: manualDislikes,
    });

    // Neither recipe is Ready to Cook, AND 4 unverifiable ingredients MUST NOT push into Explore More!
    expect(out.ready).toHaveLength(0);
    expect(out.exploreMore).toHaveLength(0);
    expect(out.almostReady).toHaveLength(2);

    const fourUnv = out.almostReady.find((r) => r.recipe.recipeId === 'r-four-unverifiable')!;
    expect(fourUnv.classificationReason).toBe('quantity_unverified');
    expect(fourUnv.missingEssentialCount).toBe(0);
    expect(fourUnv.partialEssentialCount).toBe(0);
    expect(fourUnv.unverifiableEssentialCount).toBe(4);
    // Manual non-ambiguous dislike "Karela" matches ing-bitter-gourd safely
    expect(fourUnv.dislikes.hasDislikedIngredients).toBe(true);
    expect(fourUnv.dislikes.matchedDislikes[0]?.displayName).toBe('Karela');

    const wholeNull = out.almostReady.find((r) => r.recipe.recipeId === 'r-whole-null')!;
    expect(wholeNull.classificationReason).toBe('quantity_unverified');
    expect(wholeNull.missingEssentialCount).toBe(0);
    expect(wholeNull.partialEssentialCount).toBe(0);
    expect(wholeNull.unverifiableEssentialCount).toBe(1);
    expect(wholeNull.essentialIngredients[0]?.quantityNotice).toBe(
      UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
    );
  });

  it('analyzes a single recipe for Recipe Details across Quick Mode, scaled Detailed Mode, and scaled nonlinear ingredients', () => {
    const recipe = {
      recipeId: 'cb-in-test-s6',
      servings: 4,
      ingredients: [
        {
          position: 1,
          ingredientId: 'ing-paneer',
          categoryId: 'cat-dairy',
          resolutionStatus: 'mapped',
          originalText: '200 grams Paneer',
          displayName: 'Paneer',
          normalizedName: 'paneer',
          quantity: 200,
          quantityMax: null,
          unit: 'grams',
          unitNormalized: 'g',
          quantityType: 'exact' as const,
          prepNote: 'cubed',
          role: 'essential' as const,
        },
        {
          position: 2,
          ingredientId: 'ing-turmeric-powder',
          categoryId: 'cat-spices',
          resolutionStatus: 'mapped',
          originalText: '1 tsp Turmeric powder',
          displayName: 'Turmeric Powder',
          normalizedName: 'turmeric powder',
          quantity: 1,
          quantityMax: null,
          unit: 'tsp',
          unitNormalized: 'tsp',
          quantityType: 'exact' as const,
          prepNote: null,
          role: 'essential' as const,
        },
        {
          position: 3,
          ingredientId: 'ing-coriander-leaves',
          categoryId: 'cat-herbs-aromatics',
          resolutionStatus: 'mapped',
          originalText: '2 tbsp Coriander leaves - for garnish',
          displayName: 'Coriander Leaves',
          normalizedName: 'coriander leaves',
          quantity: 2,
          quantityMax: null,
          unit: 'tbsp',
          unitNormalized: 'tbsp',
          quantityType: 'exact' as const,
          prepNote: 'chopped',
          role: 'optional' as const,
        },
      ],
    };

    // Empty selection returns hasActiveSelection = false without false missing flags
    const empty = analyzeRecipeIngredients({
      recipe,
      mode: 'quick',
      selectedIngredients: [],
      selectedServings: 4,
      dictionary,
      normalization,
    });
    expect(empty.hasActiveSelection).toBe(false);
    expect(empty.missingEssentialCount).toBe(0);

    // Detailed Mode at 1x servings (4): 250g paneer >= 200g & 1 tsp turmeric >= 1 tsp -> both available
    const baseDetailed = analyzeRecipeIngredients({
      recipe,
      mode: 'detailed',
      selectedIngredients: [
        makeSelection('ing-paneer', 250, 'g'),
        makeSelection('ing-turmeric-powder', 1, 'tsp'),
      ],
      selectedServings: 4,
      dictionary,
      normalization,
    });
    expect(baseDetailed.hasActiveSelection).toBe(true);
    expect(baseDetailed.availableEssentialCount).toBe(2);
    expect(baseDetailed.partialEssentialCount).toBe(0);
    expect(baseDetailed.unverifiableEssentialCount).toBe(0);

    // Detailed Mode scaled to 8 servings (2x):
    // - Paneer now requires 400g -> 250g is a confirmed partial shortage!
    // - Turmeric is nonlinear (retains original per S6-D3) -> reports Unable to verify quantity!
    const scaledDetailed = analyzeRecipeIngredients({
      recipe,
      mode: 'detailed',
      selectedIngredients: [
        makeSelection('ing-paneer', 250, 'g'),
        makeSelection('ing-turmeric-powder', 1, 'tsp'),
      ],
      selectedServings: 8,
      dictionary,
      normalization,
    });
    expect(scaledDetailed.partialEssentialCount).toBe(1);
    expect(scaledDetailed.detailByIngredientAndRole.get('ing-paneer::essential')?.state).toBe(
      'partial',
    );
    const turmericDetail = scaledDetailed.detailByIngredientAndRole.get(
      'ing-turmeric-powder::essential',
    );
    expect(turmericDetail?.state).toBe('available');
    expect(turmericDetail?.quantityNotice).toBe(UNABLE_TO_VERIFY_QUANTITY_MESSAGE);
    expect(scaledDetailed.unverifiableEssentialCount).toBe(1);
  });
});
