import illustrationAssetsData from '@/data/illustrationAssets.json';
import recipeIllustrationMapData from '@/data/recipeIllustrationMap.json';

export interface IllustrationAssetBytes {
  readonly w384: number;
  readonly w768: number;
}

export interface IllustrationAssetRecord {
  readonly assetId: string;
  readonly name: string;
  readonly altText: string;
  readonly available: boolean;
  readonly aspectRatio: '4/3';
  readonly width: number;
  readonly height: number;
  readonly format: 'webp';
  readonly bytes: IllustrationAssetBytes | null;
}

export interface ResolvedIllustration {
  readonly assetId: string;
  readonly name: string;
  readonly altText: string;
  readonly available: boolean;
  readonly width: number;
  readonly height: number;
  readonly src384: string;
  readonly src768: string;
  readonly srcSet: string;
}

const ILLUSTRATION_ASSETS = illustrationAssetsData as readonly IllustrationAssetRecord[];
const RECIPE_ILLUSTRATION_MAP = recipeIllustrationMapData as Readonly<Record<string, string>>;

const ASSET_BY_ID = new Map<string, IllustrationAssetRecord>(
  ILLUSTRATION_ASSETS.map((asset) => [asset.assetId, asset]),
);

function getPublicBaseUrl(): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export const ILLUSTRATION_ASSET_COUNT = ILLUSTRATION_ASSETS.length;
export const MAPPED_RECIPE_COUNT = Object.keys(RECIPE_ILLUSTRATION_MAP).length;

export function getAllIllustrationAssets(): readonly IllustrationAssetRecord[] {
  return ILLUSTRATION_ASSETS;
}

export function getAvailableIllustrationCount(): number {
  let count = 0;
  for (const asset of ILLUSTRATION_ASSETS) {
    if (asset.available) {
      count += 1;
    }
  }
  return count;
}

export function getRecipeIllustrationMap(): Readonly<Record<string, string>> {
  return RECIPE_ILLUSTRATION_MAP;
}

/**
 * Resolves a stable illustration asset ID (`food-001` .. `food-100`) to its local WebP paths.
 * Never returns external URLs.
 */
export function resolveIllustrationByAssetId(
  assetId: string | null | undefined,
): ResolvedIllustration | null {
  if (!assetId) {
    return null;
  }
  const asset = ASSET_BY_ID.get(assetId);
  if (!asset) {
    return null;
  }
  const base = getPublicBaseUrl();
  const src384 = `${base}assets/illustrations/384/${asset.assetId}.webp`;
  const src768 = `${base}assets/illustrations/768/${asset.assetId}.webp`;

  return {
    assetId: asset.assetId,
    name: asset.name,
    altText: asset.altText,
    available: asset.available,
    width: asset.width,
    height: asset.height,
    src384,
    src768,
    srcSet: `${src384} 384w, ${src768} 768w`,
  };
}

/**
 * Central deterministic resolver:
 * `recipe_id -> standalone recipeIllustrationMap -> asset_id -> local WebP asset`
 */
export function resolveRecipeIllustration(
  recipeId: string | null | undefined,
): ResolvedIllustration | null {
  if (!recipeId) {
    return null;
  }
  const assetId = RECIPE_ILLUSTRATION_MAP[recipeId];
  if (!assetId) {
    return null;
  }
  return resolveIllustrationByAssetId(assetId);
}
