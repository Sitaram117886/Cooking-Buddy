import { describe, expect, it } from 'vitest';
import dictionaryJson from '../../../recipe-data/ingredients/dictionary.json';
import normalizationJson from '../../../recipe-data/ingredients/normalization_mappings.json';
import type {
  CatalogueIngredientDictionary,
  CatalogueNormalizationMappings,
} from '@/types/catalogue';
import { createIngredientRecognizer } from './ingredientRecognizer';

const dictionary = dictionaryJson as unknown as CatalogueIngredientDictionary;
const normalization = normalizationJson as unknown as CatalogueNormalizationMappings;

describe('ingredientRecognizer (Blueprint §5.3, §7.1; S5-D6)', () => {
  const recognizer = createIngredientRecognizer(dictionary, normalization);

  it('recognizes all Blueprint §7.1 English, Hindi, and regional alias examples accurately', () => {
    const cases: Array<[string, string]> = [
      ['Aloo', 'ing-potato'],
      ['Potato', 'ing-potato'],
      ['Potatoes', 'ing-potato'],
      ['Batata', 'ing-potato'],
      ['Urulaikizhangu', 'ing-potato'],
      ['Shimla Mirch', 'ing-capsicum-green'],
      ['Capsicum', 'ing-capsicum-green'],
      ['Bell Pepper', 'ing-capsicum-green'],
      ['Baingan', 'ing-eggplant'],
      ['Eggplant', 'ing-eggplant'],
      ['Brinjal', 'ing-eggplant'],
      ['Kathirikai', 'ing-eggplant'],
      ['Bhindi', 'ing-okra'],
      ['Okra', 'ing-okra'],
      ['Lady Finger', 'ing-okra'],
      ['Vendakkai', 'ing-okra'],
      ['Dahi', 'ing-curd'],
      ['Curd', 'ing-curd'],
      ['Yogurt', 'ing-curd'],
      ['Thayir', 'ing-curd'],
      ['Red Chili', 'ing-red-chilli-fresh'],
      ['Red Chilies', 'ing-red-chilli-fresh'],
      ['Hara Dhaniya', 'ing-coriander-leaves'],
      ['Sabut Dhaniya', 'ing-coriander-seeds'],
      ['Dhaniya Powder', 'ing-coriander-powder'],
      ['Adrak', 'ing-ginger-fresh'],
      ['Sonth', 'ing-ginger-powder'],
      ['Hari Mirch', 'ing-green-chilli'],
      ['Sukhi Lal Mirch', 'ing-red-chilli-dry'],
      ['Lal Mirch Powder', 'ing-red-chilli-powder'],
    ];

    for (const [input, expectedId] of cases) {
      const result = recognizer.resolveInput(input);
      expect(result.kind, `Expected exact match for "${input}"`).toBe('exact');
      if (result.kind === 'exact') {
        expect(result.ingredient.ingredientId).toBe(expectedId);
      }
    }
  });

  it('handles singular and plural variations safely (including conservative f -> ves per AUD-04) without losing canonical identity', () => {
    const exactPluralSingularCases: Array<[string, string]> = [
      ['tomatoes', 'ing-tomato'],
      ['onions', 'ing-onion'],
      ['oat', 'ing-oats'],
      ['coriander leaf', 'ing-coriander-leaves'],
      ['coriander leaves', 'ing-coriander-leaves'],
      ['curry leaf', 'ing-curry-leaves'],
      ['curry leaves', 'ing-curry-leaves'],
      ['mint leaf', 'ing-mint-leaves'],
      ['mint leaves', 'ing-mint-leaves'],
      ['fenugreek leaf', 'ing-fenugreek-leaves-fresh'],
      ['fenugreek leaves', 'ing-fenugreek-leaves-fresh'],
    ];

    for (const [input, expectedId] of exactPluralSingularCases) {
      const res = recognizer.resolveInput(input);
      expect(res.kind, `Expected exact match for "${input}"`).toBe('exact');
      if (res.kind === 'exact') {
        expect(res.ingredient.ingredientId).toBe(expectedId);
      }
    }

    // Negative tests: conservative f -> ves must NOT fabricate matches for unrelated terms or cross distinctFrom
    expect(recognizer.resolveInput('leaf').kind).toBe('unrecognized');
    expect(recognizer.resolveInput('beef').kind).toBe('unrecognized');
    expect(recognizer.resolveInput('chef').kind).toBe('unrecognized');
    const corLeafSuggestions = recognizer.getSuggestions('coriander leaf');
    expect(
      corLeafSuggestions.suggestions.some(
        (s) =>
          s.ingredientId === 'ing-coriander-seeds' || s.ingredientId === 'ing-coriander-powder',
      ),
    ).toBe(false);
  });

  it('strictly preserves distinct culinary identities and distinctFrom boundaries', () => {
    const distinctPairs: Array<[string, string]> = [
      ['Coriander Leaves', 'Coriander Seeds'],
      ['Coriander Seeds', 'Coriander Powder'],
      ['Fresh Ginger', 'Ginger Powder'],
      ['Green Chilli', 'Fresh Red Chilli'],
      ['Green Chilli', 'Dry Red Chilli'],
      ['Green Chilli', 'Red Chilli Powder'],
      ['Green Chilli', 'Green Capsicum'],
      ['Green Capsicum', 'Red Capsicum'],
      ['Red Capsicum', 'Yellow Capsicum'],
      ['Peanuts', 'Almonds'],
    ];

    for (const [a, b] of distinctPairs) {
      const resA = recognizer.resolveInput(a);
      const resB = recognizer.resolveInput(b);
      expect(resA.kind).toBe('exact');
      expect(resB.kind).toBe('exact');
      if (resA.kind === 'exact' && resB.kind === 'exact') {
        expect(resA.ingredient.ingredientId).not.toBe(resB.ingredient.ingredientId);
      }
    }

    // Typing an exact ingredient must NOT suggest its distinctFrom counterparts
    const freshGingerSuggestions = recognizer.getSuggestions('fresh ginger');
    expect(
      freshGingerSuggestions.suggestions.some((s) => s.ingredientId === 'ing-ginger-powder'),
    ).toBe(false);

    const corianderLeavesSuggestions = recognizer.getSuggestions('coriander leaves');
    expect(
      corianderLeavesSuggestions.suggestions.some(
        (s) =>
          s.ingredientId === 'ing-coriander-seeds' || s.ingredientId === 'ing-coriander-powder',
      ),
    ).toBe(false);
  });

  it('never auto-resolves ambiguous terms (dhaniya, coriander, lal mirch, oil, cheese) and exposes explicit candidates', () => {
    for (const term of ['dhaniya', 'dhania', 'coriander', 'Dhaniya  ']) {
      const res = recognizer.resolveInput(term);
      expect(res.kind, `Expected ambiguous for "${term}"`).toBe('ambiguous');
      if (res.kind === 'ambiguous') {
        expect(res.resolution.candidates.map((c) => c.ingredientId)).toEqual([
          'ing-coriander-leaves',
          'ing-coriander-seeds',
          'ing-coriander-powder',
        ]);
        expect(res.resolution.originalInput).toBe(term.trim());
      }
    }

    const lalMirch = recognizer.resolveInput('lal mirch');
    expect(lalMirch.kind).toBe('ambiguous');
    if (lalMirch.kind === 'ambiguous') {
      expect(lalMirch.resolution.candidates.map((c) => c.ingredientId)).toEqual([
        'ing-red-chilli-fresh',
        'ing-red-chilli-dry',
        'ing-red-chilli-powder',
      ]);
    }

    const sug = recognizer.getSuggestions('lal mirch');
    expect(sug.ambiguous).not.toBeNull();
    expect(sug.ambiguous?.candidates).toHaveLength(3);
  });

  it('provides conservative fuzzy suggestions without silently replacing user input', () => {
    // Minor typo ("pottao" -> Potato suggestion), but resolveInput stays unrecognized so input is never silently replaced
    const resolved = recognizer.resolveInput('pottao');
    expect(resolved.kind).toBe('unrecognized');
    if (resolved.kind === 'unrecognized') {
      expect(resolved.originalInput).toBe('pottao');
      expect(resolved.suggestions.some((s) => s.ingredientId === 'ing-potato')).toBe(true);
    }

    const capsicumTypo = recognizer.getSuggestions('capscium');
    expect(capsicumTypo.suggestions.some((s) => s.ingredientId === 'ing-capsicum-green')).toBe(
      true,
    );
  });

  it('preserves unknown manual ingredients untouched and detects canonical and manual duplicates', () => {
    const unknown = recognizer.resolveInput('Smoked Jackfruit');
    expect(unknown.kind).toBe('unrecognized');
    if (unknown.kind === 'unrecognized') {
      expect(unknown.originalInput).toBe('Smoked Jackfruit');
    }

    const manual = recognizer.createManualSelection('Smoked Jackfruit')!;
    expect(manual.kind).toBe('manual');
    expect(manual.ingredientId).toBeNull();
    expect(manual.displayName).toBe('Smoked Jackfruit');

    const potatoFromEn = recognizer.createCanonicalSelection('ing-potato')!;
    const potatoFromAloo = recognizer.createCanonicalSelection('ing-potato', 'Aloo')!;
    const selected = [potatoFromEn, manual];

    // Alias resolving to same canonical ID is detected as duplicate
    expect(recognizer.checkDuplicate(selected, potatoFromAloo).isDuplicate).toBe(true);
    // Case-insensitive manual duplicate is detected
    const manualDup = recognizer.createManualSelection('  smoked jackfruit  ')!;
    expect(recognizer.checkDuplicate(selected, manualDup).isDuplicate).toBe(true);
    // Distinct canonical ingredient is NOT a duplicate
    const sweetPotato = recognizer.createCanonicalSelection('ing-sweet-potato')!;
    expect(recognizer.checkDuplicate(selected, sweetPotato).isDuplicate).toBe(false);
  });

  it('exposes exactly the 14 approved dictionary categories with all 266 canonical ingredients', () => {
    expect(recognizer.categories).toHaveLength(14);
    const totalIngredients = recognizer.categories.reduce(
      (sum, group) => sum + group.ingredients.length,
      0,
    );
    expect(totalIngredients).toBe(266);
  });
});
