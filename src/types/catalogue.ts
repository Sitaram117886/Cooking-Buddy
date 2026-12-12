import type { RecipeDifficulty } from '@/components/recipe';
import type { RecipePlaceholderKey } from '@/components/recipe';
import type { IngredientRole, QuantityType } from '@/database';

export type CuisineGroup = 'Indian' | 'Continental' | 'Other';
export type QuickEasyBucket = 'under_15' | '15_to_30' | '30_to_45' | 'over_45';

export interface ManifestFileEntry {
  readonly path: string;
  readonly sha256: string;
  readonly byteSize: number;
}

export interface ManifestChunkEntry extends ManifestFileEntry {
  readonly chunkId: string;
  readonly recipeCount: number;
  readonly firstRecipeId: string;
  readonly lastRecipeId: string;
}

export interface ManifestSearchIndexEntry extends ManifestFileEntry {
  readonly recipeCount: number;
}

export interface ManifestMatchingIndexEntry extends ManifestFileEntry {
  readonly recipeCount: number;
  readonly ingredientRowCount: number;
}

export interface ManifestCuratedTasksEntry extends ManifestFileEntry {
  readonly recipeCount: number;
}

export interface CatalogueManifest {
  readonly schemaVersion: string;
  readonly catalogueVersion: string;
  readonly catalogueContentSha256: string;
  readonly counts: {
    readonly sourceTotal: number;
    readonly approvedPoolTotal: number;
    readonly selectedCatalogueTotal: number;
    readonly curatedMultiTaskTotal?: number;
    readonly actionOnlyRecipeTotal?: number;
    readonly chunkCount: number;
    readonly chunkSize: number;
  };
  readonly guardrails: {
    readonly dietaryFilteringEnabled: boolean;
    readonly canGuaranteeAllergySafety: boolean;
    readonly assumesStaplesAvailable: boolean;
    readonly supportsPublicRatings: boolean;
    readonly includesNutritionSection: boolean;
    readonly includesEquipmentFields: boolean;
  };
  readonly searchIndex: ManifestSearchIndexEntry;
  readonly matchingIndex: ManifestMatchingIndexEntry;
  readonly curatedTasks?: ManifestCuratedTasksEntry;
  readonly chunks: readonly ManifestChunkEntry[];
  readonly referenceData: {
    readonly ingredientDictionary: ManifestFileEntry;
    readonly ingredientNormalization: ManifestFileEntry;
    readonly ingredientSubstitutions: ManifestFileEntry;
    readonly allergens: ManifestFileEntry;
    readonly ingredientAllergenMappings: ManifestFileEntry;
    readonly cuisines: ManifestFileEntry;
    readonly courses: ManifestFileEntry;
    readonly dietProvenance: ManifestFileEntry;
  };
}

export interface CatalogueRecipeSummary {
  readonly recipeId: string;
  readonly chunkId: string;
  readonly name: string;
  readonly cuisineGroup: CuisineGroup;
  readonly cuisineDisplay: string;
  readonly courseDisplay: string;
  readonly isDietLikeCourse: boolean;
  readonly totalTimeMins: number;
  readonly difficulty: RecipeDifficulty;
  readonly quickEasyBucket: QuickEasyBucket;
  readonly placeholderKey: RecipePlaceholderKey | string;
  readonly ingredientIds: readonly string[];
  readonly verifiedAllergenIds: readonly string[];
  readonly needsReviewAllergenIds: readonly string[];
  readonly hasUnresolvedOrAmbiguousIngredients: boolean;
}

export interface CatalogueSearchIndex {
  readonly schemaVersion: string;
  readonly catalogueVersion: string;
  readonly recipeCount: number;
  readonly recipes: readonly CatalogueRecipeSummary[];
}

export interface CatalogueIngredientAlias {
  readonly alias: string;
  readonly normalized: string;
  readonly language: string;
}

export interface CatalogueIngredientEntry {
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly normalizedName: string;
  readonly categoryId: string;
  readonly primaryLanguage: string;
  readonly aliases: readonly CatalogueIngredientAlias[];
  readonly distinctFrom: readonly string[];
}

export interface CatalogueIngredientCategory {
  readonly categoryId: string;
  readonly displayName: string;
  readonly description?: string;
}

export interface CatalogueIngredientDictionary {
  readonly schemaVersion: string;
  readonly assumesStaplesAvailable: boolean;
  readonly categories: readonly CatalogueIngredientCategory[];
  readonly ingredients: readonly CatalogueIngredientEntry[];
}

export interface CatalogueAliasMapping {
  readonly normalizedAlias: string;
  readonly displayAlias: string;
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly language: string;
  readonly isCanonical: boolean;
}

export interface CatalogueAmbiguousTerm {
  readonly term: string;
  readonly normalizedTerm: string;
  readonly reason: string;
  readonly candidateIngredientIds: readonly string[];
  readonly handlingPolicy: string;
}

export interface CatalogueNormalizationMappings {
  readonly schemaVersion: string;
  readonly aliasToIngredient: readonly CatalogueAliasMapping[];
  readonly ambiguousOrCompoundTerms: readonly CatalogueAmbiguousTerm[];
}

export type SubstitutionApprovalStatus = 'approved' | 'pending_review' | 'rejected';

export interface CatalogueSubstitutionEntry {
  readonly substitutionId: string;
  readonly recipeId: string;
  readonly originalIngredientId: string;
  readonly substituteIngredientId: string;
  readonly ratio: number;
  readonly notes: string;
  readonly approvalStatus: SubstitutionApprovalStatus;
}

export interface CatalogueSubstitutionsFile {
  readonly schemaVersion: string;
  readonly policy: string;
  readonly approvedSubstitutions: readonly CatalogueSubstitutionEntry[];
}

export interface MatchingRecipeIngredientRow {
  readonly ingredientId: string;
  readonly role: IngredientRole;
  readonly quantity: number | null;
  readonly quantityMax: number | null;
  readonly unit: string | null;
  readonly unitNormalized: string | null;
  readonly quantityType: QuantityType;
}

export interface MatchingRecipeEntry {
  readonly recipeId: string;
  readonly ingredients: readonly MatchingRecipeIngredientRow[];
}

export interface CatalogueMatchingIndex {
  readonly schemaVersion: string;
  readonly catalogueVersion: string;
  readonly recipeCount: number;
  readonly ingredientRowCount: number;
  readonly recipes: readonly MatchingRecipeEntry[];
}

export interface CatalogueMatchingBundle {
  readonly matchingIndex: CatalogueMatchingIndex;
  readonly substitutions: CatalogueSubstitutionsFile;
}

export interface CatalogueCuisineTopLevelGroup {
  readonly groupId: string;
  readonly name: CuisineGroup;
  readonly sourceRowCount: number;
  readonly approvedPoolRowCount: number;
}

export interface CatalogueCuisineMapping {
  readonly rawLabel: string;
  readonly normalizedDisplay: string;
  readonly topLevelGroup: CuisineGroup;
  readonly reviewFlag: string;
}

export interface CatalogueCuisineMetadata {
  readonly schemaVersion: string;
  readonly topLevelGroups: readonly CatalogueCuisineTopLevelGroup[];
  readonly rawCuisineMappings: readonly CatalogueCuisineMapping[];
}

export interface CatalogueCourseEntry {
  readonly rawLabel: string;
  readonly courseId: string;
  readonly isDietLikeSourceLabel: boolean;
}

export interface CatalogueCourseMetadata {
  readonly schemaVersion: string;
  readonly courses: readonly CatalogueCourseEntry[];
}

export interface CatalogueAllergenEntry {
  readonly allergenId: string;
  readonly displayName: string;
  readonly description: string;
}

export interface CatalogueAllergensFile {
  readonly schemaVersion: string;
  readonly safetyDisclaimer: string;
  readonly allergens: readonly CatalogueAllergenEntry[];
}

export type AllergenVerificationStatus = 'verified' | 'needs_review' | 'unverified';

export interface CatalogueAllergenMappingEntry {
  readonly ingredientId: string;
  readonly allergenId: string;
  readonly verificationStatus: AllergenVerificationStatus;
  readonly basis: string;
  readonly evidenceNote: string;
}

export interface UnresolvedAllergenPolicyNote {
  readonly topic: string;
  readonly affectedIngredientIds: readonly string[];
  readonly status: string;
  readonly policy: string;
}

export interface CatalogueAllergenMappingsFile {
  readonly schemaVersion: string;
  readonly safetyDisclaimer: string;
  readonly runtimeInterpretationRules: Readonly<Record<string, string>>;
  readonly unresolvedAllergenPolicyNotes: readonly UnresolvedAllergenPolicyNote[];
  readonly mappings: readonly CatalogueAllergenMappingEntry[];
}

export interface FullCatalogueRecipeStep {
  readonly stepId: string;
  readonly order: number;
  readonly text: string;
  readonly durationSeconds: number | null;
  readonly durationSource: 'extracted' | 'unspecified';
  readonly tips?: readonly string[];
  readonly warnings?: readonly string[];
  readonly ingredientReferences?: readonly string[];
}

export interface FullCatalogueRecipeTask {
  readonly taskId: string;
  readonly title?: string;
  readonly stepId: string;
  readonly stepIds?: readonly string[];
  readonly order: number;
  readonly dependsOn: readonly string[];
  readonly stopwatchEligible?: boolean;
  readonly durationSeconds: number | null;
  readonly durationSource: 'extracted' | 'unspecified';
}

export interface CatalogueDiscoveryBundle {
  readonly manifest: CatalogueManifest;
  readonly searchIndex: CatalogueSearchIndex;
  readonly dictionary: CatalogueIngredientDictionary;
  readonly normalization: CatalogueNormalizationMappings;
  readonly cuisines: CatalogueCuisineMetadata;
  readonly courses: CatalogueCourseMetadata;
  readonly allergens: CatalogueAllergensFile;
}

export interface FullCatalogueRecipeIngredient {
  readonly position: number;
  readonly ingredientId: string | null;
  readonly categoryId: string | null;
  readonly resolutionStatus: string;
  readonly originalText: string;
  readonly displayName: string;
  readonly normalizedName: string;
  readonly quantity: number | null;
  readonly quantityMax: number | null;
  readonly unit: string | null;
  readonly unitNormalized: string | null;
  readonly quantityType: QuantityType;
  readonly prepNote: string | null;
  readonly role: IngredientRole;
}

export interface FullCatalogueRecipe {
  readonly recipeId: string;
  readonly catalogueVersion: string;
  readonly source: Readonly<Record<string, string>>;
  readonly name: string;
  readonly description: string | null;
  readonly prepTimeMins: number | null;
  readonly cookTimeMins: number | null;
  readonly totalTimeMins: number;
  readonly servings: number;
  readonly difficulty: RecipeDifficulty;
  readonly quickEasyBucket: QuickEasyBucket;
  readonly image: {
    readonly type: 'placeholder';
    readonly sourceImageAvailable: boolean;
    readonly placeholderKey: string;
  };
  readonly cuisine: {
    readonly rawLabel: string;
    readonly displayLabel: string;
    readonly topLevelGroup: CuisineGroup;
    readonly reviewFlag: string;
  };
  readonly course: {
    readonly rawLabel: string;
    readonly displayLabel: string;
    readonly isDietLikeSourceLabel: boolean;
  };
  readonly dietProvenance: {
    readonly rawLabel: string;
    readonly dietaryFilteringEnabled: boolean;
    readonly isVerifiedClaim: boolean;
  };
  readonly ingredients: readonly FullCatalogueRecipeIngredient[];
  readonly allergenInfo: {
    readonly verifiedAllergenIds: readonly string[];
    readonly needsReviewAllergenIds: readonly string[];
    readonly hasUnresolvedOrAmbiguousIngredients: boolean;
    readonly canGuaranteeAllergySafety: boolean;
  };
  readonly stepSplitBasis: string;
  readonly steps: readonly FullCatalogueRecipeStep[];
  readonly tasks: readonly FullCatalogueRecipeTask[];
  readonly sourceTraceability: {
    readonly sourceSrno: number;
    readonly sourceUrl: string;
    readonly sourceOrigin: string;
    readonly qualificationStatus: string;
    readonly auditFlags: readonly string[];
    readonly duplicateCanonicalForSrnos: readonly number[];
  };
}

export interface CatalogueRecipeChunk {
  readonly schemaVersion: string;
  readonly catalogueVersion: string;
  readonly chunkIndex: number;
  readonly chunkId: string;
  readonly recipeCount: number;
  readonly firstRecipeId: string;
  readonly lastRecipeId: string;
  readonly recipes: readonly FullCatalogueRecipe[];
}
