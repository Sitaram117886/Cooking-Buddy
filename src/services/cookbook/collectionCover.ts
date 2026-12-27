import { ALLOWED_COVER_MIME_TYPES, TEXT_LIMITS } from '@/database';
import type { CollectionRecipeRecord } from '@/database/types';
import type { CatalogueRecipeSummary } from '@/types/catalogue';

export const MAX_COLLAGE_SLOTS = 4;

export type CollageSlotTone = 'cream' | 'saffron' | 'sage' | 'terracotta';

export interface CollectionCollageSlot {
  readonly recipeId: string;
  readonly name: string;
  readonly placeholderKey: string;
  readonly isUnavailable: boolean;
  readonly monogram: string;
  readonly tone: CollageSlotTone;
}

export type CustomCoverValidationResult =
  { readonly valid: true; readonly blob: Blob } | { readonly valid: false; readonly error: string };

const SLOT_TONES: readonly CollageSlotTone[] = ['cream', 'saffron', 'sage', 'terracotta'] as const;

function computeMonogram(name: string, isUnavailable: boolean): string {
  if (isUnavailable) {
    return '?';
  }
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (words.length === 0) {
    return 'R';
  }
  if (words.length === 1) {
    return words[0]!.slice(0, 2).toUpperCase();
  }
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

function deterministicToneIndex(recipeId: string, positionIndex: number): number {
  let hash = positionIndex * 31;
  for (let i = 0; i < recipeId.length; i += 1) {
    hash = (hash * 33 + recipeId.charCodeAt(i)) >>> 0;
  }
  return hash % SLOT_TONES.length;
}

/**
 * S8-D2 deterministic 2×2 collage slot derivation:
 * - Filters strictly to active (`deletedAt === null`) memberships for the collection.
 * - Orders deterministically by `addedAt` ascending, tie-breaking by membership `id`.
 * - Selects up to the first 4 recipes, gracefully handling 0, 1, 2, 3, and 4+ recipes
 *   and preserving unavailable recipe slots without crashing or inventing photos.
 */
export function deriveAutoCollageSlots(
  memberships: readonly CollectionRecipeRecord[],
  recipeById: ReadonlyMap<string, CatalogueRecipeSummary>,
): CollectionCollageSlot[] {
  const orderedActive = memberships
    .filter((m) => m.deletedAt === null)
    .slice()
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id))
    .slice(0, MAX_COLLAGE_SLOTS);

  return orderedActive.map((membership, idx) => {
    const recipe = recipeById.get(membership.recipeId);
    const isUnavailable = !recipe;
    const name = recipe?.name ?? `Unavailable recipe (${membership.recipeId})`;
    const placeholderKey = recipe?.placeholderKey ?? 'placeholder-indian';
    const toneIndex = (deterministicToneIndex(membership.recipeId, idx) + idx) % SLOT_TONES.length;
    return {
      recipeId: membership.recipeId,
      name,
      placeholderKey,
      isUnavailable,
      monogram: computeMonogram(name, isUnavailable),
      tone: SLOT_TONES[toneIndex]!,
    };
  });
}

/**
 * S8-D2 & Blueprint §11.1 custom collection cover validation:
 * - Accepts native Blob/File in JPEG, PNG, or WebP format up to 5 MB.
 * - Never converts to Base64.
 */
export function validateCustomCoverBlob(
  file: Blob | null | undefined,
): CustomCoverValidationResult {
  if (!(file instanceof Blob)) {
    return { valid: false, error: 'Please select an image file.' };
  }
  if (!ALLOWED_COVER_MIME_TYPES.has(file.type)) {
    return {
      valid: false,
      error: 'Unsupported image format. Please choose a JPEG, PNG, or WebP image.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > TEXT_LIMITS.maxCoverBlobBytes) {
    const maxMb = Math.round(TEXT_LIMITS.maxCoverBlobBytes / (1024 * 1024));
    return {
      valid: false,
      error: `Image is too large. Custom collection covers must be ${maxMb} MB or smaller.`,
    };
  }
  return { valid: true, blob: file };
}
