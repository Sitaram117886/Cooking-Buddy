import { z } from 'zod';
import type {
  CatalogueAllergenMappingsFile,
  CatalogueAllergensFile,
  CatalogueCourseMetadata,
  CatalogueCuisineMetadata,
  CatalogueDiscoveryBundle,
  CatalogueIngredientDictionary,
  CatalogueManifest,
  CatalogueMatchingBundle,
  CatalogueMatchingIndex,
  CatalogueNormalizationMappings,
  CatalogueRecipeChunk,
  CatalogueSearchIndex,
  CatalogueSubstitutionsFile,
  FullCatalogueRecipe,
  MatchingRecipeEntry,
} from '@/types/catalogue';

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

export interface CatalogueLoaderOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
}

export class CatalogueLoadError extends Error {
  readonly code: 'NETWORK_ERROR' | 'HTTP_ERROR' | 'INVALID_DATA' | 'CHUNK_NOT_FOUND' | 'ABORTED';
  readonly resourcePath: string;

  constructor(
    code: CatalogueLoadError['code'],
    resourcePath: string,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'CatalogueLoadError';
    this.code = code;
    this.resourcePath = resourcePath;
  }
}

const manifestFileEntrySchema = z.object({
  path: z.string().min(1),
  sha256: z.string().min(1),
  byteSize: z.number().int().nonnegative(),
});

const manifestSchema = z.object({
  schemaVersion: z.string().min(1),
  catalogueVersion: z.string().min(1),
  catalogueContentSha256: z.string().min(1),
  counts: z.object({
    sourceTotal: z.number().int().nonnegative(),
    approvedPoolTotal: z.number().int().nonnegative(),
    selectedCatalogueTotal: z.number().int().nonnegative(),
    curatedMultiTaskTotal: z.number().int().nonnegative().optional(),
    actionOnlyRecipeTotal: z.number().int().nonnegative().optional(),
    chunkCount: z.number().int().positive(),
    chunkSize: z.number().int().positive(),
  }),
  guardrails: z.object({
    dietaryFilteringEnabled: z.literal(false),
    canGuaranteeAllergySafety: z.literal(false),
    assumesStaplesAvailable: z.literal(false),
    supportsPublicRatings: z.literal(false),
    includesNutritionSection: z.literal(false),
    includesEquipmentFields: z.literal(false),
  }),
  searchIndex: manifestFileEntrySchema.extend({
    recipeCount: z.number().int().nonnegative(),
  }),
  matchingIndex: manifestFileEntrySchema.extend({
    recipeCount: z.number().int().nonnegative(),
    ingredientRowCount: z.number().int().nonnegative(),
  }),
  curatedTasks: manifestFileEntrySchema
    .extend({
      recipeCount: z.number().int().nonnegative(),
    })
    .optional(),
  chunks: z.array(
    manifestFileEntrySchema.extend({
      chunkId: z.string().min(1),
      recipeCount: z.number().int().positive(),
      firstRecipeId: z.string().min(1),
      lastRecipeId: z.string().min(1),
    }),
  ),
  referenceData: z.object({
    ingredientDictionary: manifestFileEntrySchema,
    ingredientNormalization: manifestFileEntrySchema,
    ingredientSubstitutions: manifestFileEntrySchema,
    allergens: manifestFileEntrySchema,
    ingredientAllergenMappings: manifestFileEntrySchema,
    cuisines: manifestFileEntrySchema,
    courses: manifestFileEntrySchema,
    dietProvenance: manifestFileEntrySchema,
  }),
});

const recipeSummarySchema = z.object({
  recipeId: z.string().min(1),
  chunkId: z.string().min(1),
  name: z.string().min(1),
  cuisineGroup: z.enum(['Indian', 'Continental', 'Other']),
  cuisineDisplay: z.string().min(1),
  courseDisplay: z.string().min(1),
  isDietLikeCourse: z.boolean(),
  totalTimeMins: z.number().int().positive(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  quickEasyBucket: z.enum(['under_15', '15_to_30', '30_to_45', 'over_45']),
  placeholderKey: z.string().min(1),
  ingredientIds: z.array(z.string().min(1)),
  verifiedAllergenIds: z.array(z.string().min(1)),
  needsReviewAllergenIds: z.array(z.string().min(1)),
  hasUnresolvedOrAmbiguousIngredients: z.boolean(),
});

const searchIndexSchema = z.object({
  schemaVersion: z.string().min(1),
  catalogueVersion: z.string().min(1),
  recipeCount: z.number().int().nonnegative(),
  recipes: z.array(recipeSummarySchema),
});

const dictionarySchema = z.object({
  schemaVersion: z.string().min(1),
  assumesStaplesAvailable: z.boolean(),
  categories: z.array(
    z.object({
      categoryId: z.string().min(1),
      displayName: z.string().min(1),
      description: z.string().optional(),
    }),
  ),
  ingredients: z.array(
    z.object({
      ingredientId: z.string().min(1),
      canonicalName: z.string().min(1),
      normalizedName: z.string().min(1),
      categoryId: z.string().min(1),
      primaryLanguage: z.string().min(1),
      aliases: z.array(
        z.object({
          alias: z.string().min(1),
          normalized: z.string().min(1),
          language: z.string().min(1),
        }),
      ),
      distinctFrom: z.array(z.string()),
    }),
  ),
});

const normalizationSchema = z.object({
  schemaVersion: z.string().min(1),
  aliasToIngredient: z.array(
    z.object({
      normalizedAlias: z.string().min(1),
      displayAlias: z.string().min(1),
      ingredientId: z.string().min(1),
      canonicalName: z.string().min(1),
      language: z.string().min(1),
      isCanonical: z.boolean(),
    }),
  ),
  ambiguousOrCompoundTerms: z.array(
    z.object({
      term: z.string().min(1),
      normalizedTerm: z.string().min(1),
      reason: z.string().min(1),
      candidateIngredientIds: z.array(z.string().min(1)),
      handlingPolicy: z.string().min(1),
    }),
  ),
});

const substitutionEntrySchema = z.object({
  substitutionId: z.string().min(1),
  recipeId: z.string().min(1),
  originalIngredientId: z.string().min(1),
  substituteIngredientId: z.string().min(1),
  ratio: z.number().positive(),
  notes: z.string(),
  approvalStatus: z.enum(['approved', 'pending_review', 'rejected']),
});

const substitutionsFileSchema = z.object({
  schemaVersion: z.string().min(1),
  policy: z.string().min(1),
  approvedSubstitutions: z.array(substitutionEntrySchema),
});

const quantityTypeSchema = z.enum([
  'exact',
  'approximate',
  'range',
  'to_taste',
  'as_required',
  'unspecified',
  'unknown',
]);

const matchingIngredientTupleSchema = z.tuple([
  z.string().min(1), // ingredientId
  z.enum(['essential', 'optional']), // role
  z.number().positive().nullable(), // quantity
  z.number().positive().nullable(), // quantityMax
  z.string().min(1).nullable(), // unit (original)
  z.string().min(1).nullable(), // unitNormalized
  quantityTypeSchema, // quantityType
]);

const rawMatchingIndexSchema = z.object({
  schemaVersion: z.string().min(1),
  catalogueVersion: z.string().min(1),
  recipeCount: z.number().int().nonnegative(),
  ingredientRowCount: z.number().int().nonnegative(),
  tupleFields: z.tuple([
    z.literal('ingredientId'),
    z.literal('role'),
    z.literal('quantity'),
    z.literal('quantityMax'),
    z.literal('unit'),
    z.literal('unitNormalized'),
    z.literal('quantityType'),
  ]),
  recipes: z.array(
    z.object({
      recipeId: z.string().min(1),
      ingredients: z.array(matchingIngredientTupleSchema),
    }),
  ),
});

const cuisinesSchema = z.object({
  schemaVersion: z.string().min(1),
  topLevelGroups: z.array(
    z.object({
      groupId: z.string().min(1),
      name: z.enum(['Indian', 'Continental', 'Other']),
      sourceRowCount: z.number().int().nonnegative(),
      approvedPoolRowCount: z.number().int().nonnegative(),
    }),
  ),
  rawCuisineMappings: z.array(
    z.object({
      rawLabel: z.string().min(1),
      normalizedDisplay: z.string().min(1),
      topLevelGroup: z.enum(['Indian', 'Continental', 'Other']),
      reviewFlag: z.string().min(1),
    }),
  ),
});

const coursesSchema = z.object({
  schemaVersion: z.string().min(1),
  courses: z.array(
    z.object({
      rawLabel: z.string().min(1),
      courseId: z.string().min(1),
      isDietLikeSourceLabel: z.boolean(),
    }),
  ),
});

const allergensSchema = z.object({
  schemaVersion: z.string().min(1),
  safetyDisclaimer: z.string().min(1),
  allergens: z.array(
    z.object({
      allergenId: z.string().min(1),
      displayName: z.string().min(1),
      description: z.string().min(1),
    }),
  ),
});

const allergenMappingsFileSchema = z.object({
  schemaVersion: z.string().min(1),
  safetyDisclaimer: z.string().min(1),
  runtimeInterpretationRules: z.record(z.string(), z.string()),
  unresolvedAllergenPolicyNotes: z.array(
    z.object({
      topic: z.string().min(1),
      affectedIngredientIds: z.array(z.string().min(1)),
      status: z.string().min(1),
      policy: z.string().min(1),
    }),
  ),
  mappings: z.array(
    z.object({
      ingredientId: z.string().min(1),
      allergenId: z.string().min(1),
      verificationStatus: z.enum(['verified', 'needs_review', 'unverified']),
      basis: z.string().min(1),
      evidenceNote: z.string().min(1),
    }),
  ),
});

const fullRecipeIngredientSchema = z.object({
  position: z.number().int().positive(),
  ingredientId: z.string().min(1).nullable(),
  categoryId: z.string().min(1).nullable(),
  resolutionStatus: z.string().min(1),
  originalText: z.string().min(1),
  displayName: z.string().min(1),
  normalizedName: z.string().min(1),
  quantity: z.number().positive().nullable(),
  quantityMax: z.number().positive().nullable(),
  unit: z.string().min(1).nullable(),
  unitNormalized: z.string().min(1).nullable(),
  quantityType: quantityTypeSchema,
  prepNote: z.string().nullable(),
  role: z.enum(['essential', 'optional']),
});

const fullRecipeStepSchema = z.object({
  stepId: z.string().min(1),
  order: z.number().int().positive(),
  text: z.string().min(1),
  durationSeconds: z.number().int().nonnegative().nullable(),
  durationSource: z.enum(['extracted', 'unspecified']),
  tips: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
  ingredientReferences: z.array(z.string()).optional(),
});

const fullRecipeTaskSchema = z.object({
  taskId: z.string().min(1),
  title: z.string().min(1).optional(),
  stepId: z.string().min(1),
  stepIds: z.array(z.string().min(1)).min(1).optional(),
  order: z.number().int().positive(),
  dependsOn: z.array(z.string().min(1)),
  stopwatchEligible: z.boolean().optional(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  durationSource: z.enum(['extracted', 'unspecified']),
});

const fullRecipeSchema = z.object({
  recipeId: z.string().min(1),
  catalogueVersion: z.string().min(1),
  source: z.record(z.string(), z.string()),
  name: z.string().min(1),
  description: z.string().nullable(),
  prepTimeMins: z.number().int().nonnegative().nullable(),
  cookTimeMins: z.number().int().nonnegative().nullable(),
  totalTimeMins: z.number().int().positive(),
  servings: z.number().int().positive(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  quickEasyBucket: z.enum(['under_15', '15_to_30', '30_to_45', 'over_45']),
  image: z.object({
    type: z.literal('placeholder'),
    sourceImageAvailable: z.boolean(),
    placeholderKey: z.string().min(1),
  }),
  cuisine: z.object({
    rawLabel: z.string().min(1),
    displayLabel: z.string().min(1),
    topLevelGroup: z.enum(['Indian', 'Continental', 'Other']),
    reviewFlag: z.string().min(1),
  }),
  course: z.object({
    rawLabel: z.string().min(1),
    displayLabel: z.string().min(1),
    isDietLikeSourceLabel: z.boolean(),
  }),
  dietProvenance: z.object({
    rawLabel: z.string(),
    dietaryFilteringEnabled: z.boolean(),
    isVerifiedClaim: z.boolean(),
  }),
  ingredients: z.array(fullRecipeIngredientSchema).min(1),
  allergenInfo: z.object({
    verifiedAllergenIds: z.array(z.string().min(1)),
    needsReviewAllergenIds: z.array(z.string().min(1)),
    hasUnresolvedOrAmbiguousIngredients: z.boolean(),
    canGuaranteeAllergySafety: z.literal(false),
  }),
  stepSplitBasis: z.string().min(1),
  steps: z.array(fullRecipeStepSchema).min(1),
  tasks: z.array(fullRecipeTaskSchema).min(1),
  sourceTraceability: z.object({
    sourceSrno: z.number().int().positive(),
    sourceUrl: z.string(),
    sourceOrigin: z.string().min(1),
    qualificationStatus: z.string().min(1),
    auditFlags: z.array(z.string()),
    duplicateCanonicalForSrnos: z.array(z.number().int()),
  }),
});

const chunkSchema = z.object({
  schemaVersion: z.string().min(1),
  catalogueVersion: z.string().min(1),
  chunkIndex: z.number().int().positive(),
  chunkId: z.string().min(1),
  recipeCount: z.number().int().positive(),
  firstRecipeId: z.string().min(1),
  lastRecipeId: z.string().min(1),
  recipes: z.array(fullRecipeSchema),
});

const DEFAULT_BASE_URL = '/recipe-data';

let cachedBundle: CatalogueDiscoveryBundle | null = null;
let inFlightBundlePromise: Promise<CatalogueDiscoveryBundle> | null = null;
let cachedMatchingBundle: CatalogueMatchingBundle | null = null;
let inFlightMatchingPromise: Promise<CatalogueMatchingBundle> | null = null;
let cachedAllergenMappings: CatalogueAllergenMappingsFile | null = null;
let inFlightAllergenMappingsPromise: Promise<CatalogueAllergenMappingsFile> | null = null;
let cachedSubstitutions: CatalogueSubstitutionsFile | null = null;
let inFlightSubstitutionsPromise: Promise<CatalogueSubstitutionsFile> | null = null;
const chunkCache = new Map<string, Promise<CatalogueRecipeChunk>>();

function resolveUrl(baseUrl: string, relPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanRel = relPath.replace(/^\/+/, '');
  return `${cleanBase}/${cleanRel}`;
}

const activeBrowserControllers = new Set<AbortController>();
let pagehideListenerAttached = false;
let isPageHiddenForUnload = false;

function abortActiveBrowserControllers(): void {
  for (const controller of Array.from(activeBrowserControllers)) {
    controller.abort();
  }
  activeBrowserControllers.clear();
}

function handlePageHide(): void {
  isPageHiddenForUnload = true;
  abortActiveBrowserControllers();
}

function handlePageShow(): void {
  isPageHiddenForUnload = false;
}

function ensurePagehideAbortHook(): void {
  if (pagehideListenerAttached || typeof window === 'undefined') {
    return;
  }
  pagehideListenerAttached = true;
  // Abort on both `beforeunload` (before WebKit tears down network loaders) and `pagehide`
  // (for bfcache / mobile navigation), strictly passive so no unload prompt is ever triggered.
  window.addEventListener('beforeunload', abortActiveBrowserControllers, { passive: true });
  window.addEventListener('pagehide', handlePageHide, { passive: true });
  window.addEventListener('pageshow', handlePageShow, { passive: true });
}

ensurePagehideAbortHook();

function isAbortFailure(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) {
    return true;
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

async function fetchJsonValidated<T>(
  baseUrl: string,
  relPath: string,
  schema: z.ZodType<T>,
  fetchFn: FetchLike,
  isCustomFetch: boolean,
): Promise<T> {
  const url = resolveUrl(baseUrl, relPath);
  if (!isCustomFetch) {
    ensurePagehideAbortHook();
    if (isPageHiddenForUnload) {
      throw new CatalogueLoadError(
        'ABORTED',
        relPath,
        `Catalogue request for "${relPath}" was cancelled during navigation.`,
      );
    }
  }

  const controller =
    !isCustomFetch && typeof AbortController !== 'undefined' ? new AbortController() : null;

  if (controller) {
    activeBrowserControllers.add(controller);
  }

  let rawData: unknown;
  try {
    let response: Pick<Response, 'ok' | 'status' | 'json'>;
    try {
      response = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
    } catch (error) {
      if (isAbortFailure(error, controller?.signal)) {
        throw new CatalogueLoadError(
          'ABORTED',
          relPath,
          `Catalogue request for "${relPath}" was cancelled during navigation.`,
          { cause: error },
        );
      }
      throw new CatalogueLoadError(
        'NETWORK_ERROR',
        relPath,
        `Unable to fetch catalogue resource "${relPath}". Please check your connection and try again.`,
        { cause: error },
      );
    }

    if (!response.ok) {
      throw new CatalogueLoadError(
        'HTTP_ERROR',
        relPath,
        `Catalogue resource "${relPath}" returned HTTP ${response.status}.`,
      );
    }

    try {
      rawData = await response.json();
    } catch (error) {
      if (isAbortFailure(error, controller?.signal)) {
        throw new CatalogueLoadError(
          'ABORTED',
          relPath,
          `Catalogue request for "${relPath}" was cancelled during navigation.`,
          { cause: error },
        );
      }
      throw new CatalogueLoadError(
        'INVALID_DATA',
        relPath,
        `Catalogue resource "${relPath}" did not contain valid JSON.`,
        { cause: error },
      );
    }
  } finally {
    if (controller) {
      activeBrowserControllers.delete(controller);
    }
  }

  const parsed = schema.safeParse(rawData);
  if (!parsed.success) {
    throw new CatalogueLoadError(
      'INVALID_DATA',
      relPath,
      `Catalogue resource "${relPath}" failed structural validation.`,
      { cause: parsed.error },
    );
  }

  return parsed.data;
}

/**
 * Loads and caches the lightweight discovery bundle (manifest, compact search index,
 * and reference datasets) once per browser session.
 * Deduplicates concurrent requests and evicts rejected promises so retry works cleanly.
 */
export function loadDiscoveryBundle(
  options?: CatalogueLoaderOptions,
): Promise<CatalogueDiscoveryBundle> {
  if (cachedBundle) {
    return Promise.resolve(cachedBundle);
  }
  if (inFlightBundlePromise) {
    return inFlightBundlePromise;
  }

  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const isCustomFetch = Boolean(options?.fetchFn);
  const fetchFn: FetchLike = options?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const promise = (async (): Promise<CatalogueDiscoveryBundle> => {
    const manifest = (await fetchJsonValidated(
      baseUrl,
      'manifest.json',
      manifestSchema,
      fetchFn,
      isCustomFetch,
    )) as CatalogueManifest;

    const [searchIndex, dictionary, normalization, cuisines, courses, allergens] =
      await Promise.all([
        fetchJsonValidated(
          baseUrl,
          manifest.searchIndex.path,
          searchIndexSchema,
          fetchFn,
          isCustomFetch,
        ) as Promise<CatalogueSearchIndex>,
        fetchJsonValidated(
          baseUrl,
          manifest.referenceData.ingredientDictionary.path,
          dictionarySchema,
          fetchFn,
          isCustomFetch,
        ) as Promise<CatalogueIngredientDictionary>,
        fetchJsonValidated(
          baseUrl,
          manifest.referenceData.ingredientNormalization.path,
          normalizationSchema,
          fetchFn,
          isCustomFetch,
        ) as Promise<CatalogueNormalizationMappings>,
        fetchJsonValidated(
          baseUrl,
          manifest.referenceData.cuisines.path,
          cuisinesSchema,
          fetchFn,
          isCustomFetch,
        ) as Promise<CatalogueCuisineMetadata>,
        fetchJsonValidated(
          baseUrl,
          manifest.referenceData.courses.path,
          coursesSchema,
          fetchFn,
          isCustomFetch,
        ) as Promise<CatalogueCourseMetadata>,
        fetchJsonValidated(
          baseUrl,
          manifest.referenceData.allergens.path,
          allergensSchema,
          fetchFn,
          isCustomFetch,
        ) as Promise<CatalogueAllergensFile>,
      ]);

    if (searchIndex.recipeCount !== searchIndex.recipes.length) {
      throw new CatalogueLoadError(
        'INVALID_DATA',
        manifest.searchIndex.path,
        `Discovery index recipeCount (${searchIndex.recipeCount}) did not match loaded array length (${searchIndex.recipes.length}).`,
      );
    }

    const bundle: CatalogueDiscoveryBundle = {
      manifest,
      searchIndex,
      dictionary,
      normalization,
      cuisines,
      courses,
      allergens,
    };
    cachedBundle = bundle;
    return bundle;
  })().catch((error: unknown) => {
    inFlightBundlePromise = null;
    throw error;
  });

  inFlightBundlePromise = promise;
  return promise;
}

/**
 * Lazy loader for full recipe chunks (used by Stages 5, 6, and 7).
 * Caches successful chunks in memory and evicts failed requests for clean retry.
 */
export async function loadRecipeChunk(
  chunkId: string,
  options?: CatalogueLoaderOptions,
): Promise<CatalogueRecipeChunk> {
  const existing = chunkCache.get(chunkId);
  if (existing) {
    return existing;
  }

  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const isCustomFetch = Boolean(options?.fetchFn);
  const fetchFn: FetchLike = options?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const bundle = await loadDiscoveryBundle(options);
  const chunkMeta = bundle.manifest.chunks.find((c) => c.chunkId === chunkId);
  if (!chunkMeta) {
    throw new CatalogueLoadError(
      'CHUNK_NOT_FOUND',
      chunkId,
      `Catalogue chunk "${chunkId}" is not registered in manifest.json.`,
    );
  }

  const promise = (
    fetchJsonValidated(
      baseUrl,
      chunkMeta.path,
      chunkSchema,
      fetchFn,
      isCustomFetch,
    ) as unknown as Promise<CatalogueRecipeChunk>
  ).catch((error: unknown) => {
    chunkCache.delete(chunkId);
    throw error;
  });

  chunkCache.set(chunkId, promise);
  return promise;
}

/**
 * Lazily loads a single full recipe by its stable `recipeId` (Stage 6).
 * Resolves `chunkId` via the cached discovery search index, fetches only that single chunk,
 * and returns `null` when `recipeId` is absent from the curated catalogue.
 */
export async function loadRecipeById(
  recipeId: string,
  options?: CatalogueLoaderOptions,
): Promise<FullCatalogueRecipe | null> {
  const trimmedId = recipeId.trim();
  if (!trimmedId) {
    return null;
  }

  const discovery = await loadDiscoveryBundle(options);
  const summary = discovery.searchIndex.recipes.find((entry) => entry.recipeId === trimmedId);
  if (!summary) {
    return null;
  }

  const chunk = await loadRecipeChunk(summary.chunkId, options);
  return chunk.recipes.find((recipe) => recipe.recipeId === trimmedId) ?? null;
}

/**
 * Lazily loads and caches `ingredient_allergen_mappings.json` (18 KB) for Recipe Details
 * per-ingredient allergen attribution (S6-D5). Never fetches `matching-index.json`.
 */
export function loadAllergenMappings(
  options?: CatalogueLoaderOptions,
): Promise<CatalogueAllergenMappingsFile> {
  if (cachedAllergenMappings) {
    return Promise.resolve(cachedAllergenMappings);
  }
  if (inFlightAllergenMappingsPromise) {
    return inFlightAllergenMappingsPromise;
  }

  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const isCustomFetch = Boolean(options?.fetchFn);
  const fetchFn: FetchLike = options?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const promise = (async (): Promise<CatalogueAllergenMappingsFile> => {
    const discovery = await loadDiscoveryBundle(options);
    const mappings = (await fetchJsonValidated(
      baseUrl,
      discovery.manifest.referenceData.ingredientAllergenMappings.path,
      allergenMappingsFileSchema,
      fetchFn,
      isCustomFetch,
    )) as CatalogueAllergenMappingsFile;
    cachedAllergenMappings = mappings;
    return mappings;
  })().catch((error: unknown) => {
    inFlightAllergenMappingsPromise = null;
    throw error;
  });

  inFlightAllergenMappingsPromise = promise;
  return promise;
}

/**
 * Lazily loads and caches `ingredients/substitutions.json` (766 B) independently of
 * `matching-index.json`, so Recipe Details can evaluate approved recipe-specific substitutions
 * without downloading the full 1.9 MB matching index.
 */
export function loadSubstitutions(
  options?: CatalogueLoaderOptions,
): Promise<CatalogueSubstitutionsFile> {
  if (cachedSubstitutions) {
    return Promise.resolve(cachedSubstitutions);
  }
  if (inFlightSubstitutionsPromise) {
    return inFlightSubstitutionsPromise;
  }

  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const isCustomFetch = Boolean(options?.fetchFn);
  const fetchFn: FetchLike = options?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const promise = (async (): Promise<CatalogueSubstitutionsFile> => {
    const discovery = await loadDiscoveryBundle(options);
    const subs = (await fetchJsonValidated(
      baseUrl,
      discovery.manifest.referenceData.ingredientSubstitutions.path,
      substitutionsFileSchema,
      fetchFn,
      isCustomFetch,
    )) as CatalogueSubstitutionsFile;
    cachedSubstitutions = subs;
    return subs;
  })().catch((error: unknown) => {
    inFlightSubstitutionsPromise = null;
    throw error;
  });

  inFlightSubstitutionsPromise = promise;
  return promise;
}

/**
 * Lazily loads and caches the compact ingredient-matching index and substitutions reference
 * (Stage 5 S5-D1). Never loads full recipe chunks.
 * Deduplicates concurrent requests and evicts rejected promises so retry works cleanly.
 */
export function loadMatchingBundle(
  options?: CatalogueLoaderOptions,
): Promise<CatalogueMatchingBundle> {
  if (cachedMatchingBundle) {
    return Promise.resolve(cachedMatchingBundle);
  }
  if (inFlightMatchingPromise) {
    return inFlightMatchingPromise;
  }

  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const isCustomFetch = Boolean(options?.fetchFn);
  const fetchFn: FetchLike = options?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const promise = (async (): Promise<CatalogueMatchingBundle> => {
    const discovery = await loadDiscoveryBundle(options);

    const [rawMatching, substitutions] = await Promise.all([
      fetchJsonValidated(
        baseUrl,
        discovery.manifest.matchingIndex.path,
        rawMatchingIndexSchema,
        fetchFn,
        isCustomFetch,
      ),
      loadSubstitutions(options),
    ]);

    if (rawMatching.recipeCount !== rawMatching.recipes.length) {
      throw new CatalogueLoadError(
        'INVALID_DATA',
        discovery.manifest.matchingIndex.path,
        `Matching index recipeCount (${rawMatching.recipeCount}) did not match loaded array length (${rawMatching.recipes.length}).`,
      );
    }

    let countedRows = 0;
    const unpackedRecipes: MatchingRecipeEntry[] = rawMatching.recipes.map((entry) => {
      countedRows += entry.ingredients.length;
      return {
        recipeId: entry.recipeId,
        ingredients: entry.ingredients.map(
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
      };
    });

    if (rawMatching.ingredientRowCount !== countedRows) {
      throw new CatalogueLoadError(
        'INVALID_DATA',
        discovery.manifest.matchingIndex.path,
        `Matching index ingredientRowCount (${rawMatching.ingredientRowCount}) did not match unpacked row count (${countedRows}).`,
      );
    }

    const matchingIndex: CatalogueMatchingIndex = {
      schemaVersion: rawMatching.schemaVersion,
      catalogueVersion: rawMatching.catalogueVersion,
      recipeCount: rawMatching.recipeCount,
      ingredientRowCount: rawMatching.ingredientRowCount,
      recipes: unpackedRecipes,
    };

    const result: CatalogueMatchingBundle = {
      matchingIndex,
      substitutions,
    };
    cachedMatchingBundle = result;
    return result;
  })().catch((error: unknown) => {
    inFlightMatchingPromise = null;
    throw error;
  });

  inFlightMatchingPromise = promise;
  return promise;
}

export function getCachedMatchingBundle(): CatalogueMatchingBundle | null {
  return cachedMatchingBundle;
}

export function getCachedDiscoveryBundle(): CatalogueDiscoveryBundle | null {
  return cachedBundle;
}

export function getCachedAllergenMappings(): CatalogueAllergenMappingsFile | null {
  return cachedAllergenMappings;
}

export function getCachedSubstitutions(): CatalogueSubstitutionsFile | null {
  return cachedSubstitutions;
}

export function resetCatalogueLoaderCache(): void {
  cachedBundle = null;
  inFlightBundlePromise = null;
  cachedMatchingBundle = null;
  inFlightMatchingPromise = null;
  cachedAllergenMappings = null;
  inFlightAllergenMappingsPromise = null;
  cachedSubstitutions = null;
  inFlightSubstitutionsPromise = null;
  isPageHiddenForUnload = false;
  chunkCache.clear();
}
