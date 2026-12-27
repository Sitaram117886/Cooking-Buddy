import { useCallback, useId, useMemo, useState, useSyncExternalStore } from 'react';
import type { CollectionCoverType, CollectionRecipeRecord } from '@/database';
import {
  deriveAutoCollageSlots,
  type CollageSlotTone,
  type CollectionCollageSlot,
} from '@/services/cookbook';
import { resolveRecipeIllustration } from '@/services/illustrations';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import { cn } from '@/utils/cn';

export interface CollectionCoverProps {
  readonly collectionName: string;
  readonly coverType: CollectionCoverType;
  readonly customCover: Blob | null;
  readonly memberships: readonly CollectionRecipeRecord[];
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly className?: string;
  readonly showDecodeFallbackHint?: boolean;
}

const TILE_PALETTES = [
  {
    indian: { from: '#fcf2d9', to: '#f2e2c4', accent: '#b84a27', secondary: '#3b6b49' },
    continental: { from: '#f9f6ee', to: '#e4efe7', accent: '#3b6b49', secondary: '#8a5a10' },
    other: { from: '#fcf5ec', to: '#f7e4dc', accent: '#92540c', secondary: '#5b463b' },
  },
  {
    indian: { from: '#fae8d8', to: '#f0d8be', accent: '#9f3b1e', secondary: '#4d6b47' },
    continental: { from: '#f4f7f1', to: '#dfece2', accent: '#2f5c3d', secondary: '#92540c' },
    other: { from: '#f9f0e6', to: '#eedcd0', accent: '#7c4814', secondary: '#6b4d3f' },
  },
  {
    indian: { from: '#fdf5e1', to: '#efe1c9', accent: '#a84422', secondary: '#6d5c2b' },
    continental: { from: '#f7f9f4', to: '#e6eee4', accent: '#3f6d4f', secondary: '#7a5a1d' },
    other: { from: '#f8efe6', to: '#f2ded4', accent: '#8e4d17', secondary: '#59473d' },
  },
  {
    indian: { from: '#f8ebd6', to: '#ebd7be', accent: '#b04826', secondary: '#365f42' },
    continental: { from: '#f3f6ef', to: '#e2ecdf', accent: '#376145', secondary: '#865712' },
    other: { from: '#faf2e8', to: '#f0dfd4', accent: '#834b15', secondary: '#5f493d' },
  },
] as const;

const UNAVAILABLE_PALETTE = {
  from: '#f2ede6',
  to: '#e6dfd5',
  accent: '#78685c',
  secondary: '#96877b',
};

const TONE_TO_INDEX: Record<CollageSlotTone, number> = {
  cream: 0,
  saffron: 1,
  sage: 2,
  terracotta: 3,
};

function resolveTilePalette(slot: CollectionCollageSlot) {
  if (slot.isUnavailable) {
    return UNAVAILABLE_PALETTE;
  }
  const variant = TILE_PALETTES[TONE_TO_INDEX[slot.tone]] ?? TILE_PALETTES[0];
  if (slot.placeholderKey === 'placeholder-continental') {
    return variant.continental;
  }
  if (slot.placeholderKey === 'placeholder-other') {
    return variant.other;
  }
  return variant.indian;
}

function CollageSvgTile({
  slot,
  slotIndex,
  idPrefix,
  compact,
}: {
  readonly slot: CollectionCollageSlot;
  readonly slotIndex: number;
  readonly idPrefix: string;
  readonly compact: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolved = slot.isUnavailable ? null : resolveRecipeIllustration(slot.recipeId);
  const showIllustration =
    Boolean(resolved?.available) && resolved !== null && failedSrc !== resolved.src384;

  const palette = resolveTilePalette(slot);
  const gradientId = `${idPrefix}-g-${slotIndex}`;

  return (
    <div
      data-collage-slot={slotIndex}
      data-recipe-id={slot.recipeId}
      data-unavailable={slot.isUnavailable ? 'true' : 'false'}
      className="relative h-full w-full overflow-hidden"
    >
      {showIllustration && resolved ? (
        <img
          src={resolved.src384}
          srcSet={resolved.srcSet}
          sizes="160px"
          width={384}
          height={288}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          data-illustration-asset={resolved.assetId}
          onError={() => setFailedSrc(resolved.src384)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <svg
          viewBox="0 0 160 160"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.from} />
              <stop offset="100%" stopColor={palette.to} />
            </linearGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${gradientId})`} />
          <circle
            cx="80"
            cy="80"
            r="52"
            fill="none"
            stroke={palette.accent}
            strokeOpacity="0.16"
            strokeWidth="1.5"
          />
          <circle cx="80" cy="80" r="38" fill={palette.accent} fillOpacity="0.08" />

          {slot.isUnavailable ? (
            <>
              <path
                d="M58 64 H102 V100 H58 Z"
                fill="#fffdf9"
                fillOpacity="0.7"
                stroke={palette.accent}
                strokeWidth="2"
                strokeDasharray="4 3"
                rx="4"
              />
              <text
                x="80"
                y="88"
                textAnchor="middle"
                fill={palette.accent}
                fontSize="22"
                fontWeight="600"
                fontFamily="var(--font-heading), Georgia, serif"
              >
                ?
              </text>
            </>
          ) : (
            <>
              {/* Minimal warm editorial pot arc & monogram (fallback when illustration asset is pending) */}
              <path
                d="M52 96 H108 C108 114 96 124 80 124 C64 124 52 114 52 96 Z"
                fill="#fffdf9"
                fillOpacity="0.78"
                stroke={palette.accent}
                strokeOpacity="0.65"
                strokeWidth="2"
              />
              <path
                d="M68 48 C66 42 71 39 69 33"
                fill="none"
                stroke={palette.secondary}
                strokeOpacity="0.7"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M92 48 C90 42 95 39 93 33"
                fill="none"
                stroke={palette.accent}
                strokeOpacity="0.65"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <text
                x="80"
                y="83"
                textAnchor="middle"
                fill={palette.accent}
                fontSize={compact ? '30' : '34'}
                fontWeight="700"
                fontFamily="var(--font-heading), Georgia, serif"
              >
                {slot.monogram}
              </text>
            </>
          )}
        </svg>
      )}
    </div>
  );
}

function EmptyCollectionEmblem({ idPrefix }: { readonly idPrefix: string }) {
  const gradientId = `${idPrefix}-empty`;
  return (
    <svg
      viewBox="0 0 160 160"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fdf9f3" />
          <stop offset="100%" stopColor="#f1e6d8" />
        </linearGradient>
      </defs>
      <rect width="160" height="160" fill={`url(#${gradientId})`} />
      <circle
        cx="80"
        cy="80"
        r="50"
        fill="none"
        stroke="#b84a27"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      {/* Open cookbook silhouette */}
      <path
        d="M46 58 C58 54 70 55 80 62 C90 55 102 54 114 58 V108 C102 104 90 105 80 112 C70 105 58 104 46 108 Z"
        fill="#fffdf9"
        stroke="#b84a27"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M80 62 V112" stroke="#b84a27" strokeWidth="1.8" strokeOpacity="0.65" />
      <path
        d="M56 73 H72 M56 83 H72 M88 73 H104 M88 83 H104"
        stroke="#3b6b49"
        strokeOpacity="0.55"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FillerBotanicalTile({ idPrefix }: { readonly idPrefix: string }) {
  const gradientId = `${idPrefix}-filler`;
  return (
    <div data-collage-filler="true" className="relative h-full w-full overflow-hidden">
      <svg
        viewBox="0 0 160 160"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#faf4ea" />
            <stop offset="100%" stopColor="#eee2d2" />
          </linearGradient>
        </defs>
        <rect width="160" height="160" fill={`url(#${gradientId})`} />
        <path
          d="M66 94 C72 72 90 66 102 66 C98 84 86 100 66 94 Z"
          fill="#3b6b49"
          fillOpacity="0.2"
          stroke="#3b6b49"
          strokeOpacity="0.55"
          strokeWidth="2"
        />
        <path
          d="M60 104 C68 94 82 80 96 72"
          fill="none"
          stroke="#3b6b49"
          strokeOpacity="0.5"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Collection Cover component (S8-D2; Blueprint §5.5):
 * - Renders custom uploaded Blob covers via `URL.createObjectURL` with strict `URL.revokeObjectURL`
 *   lifecycle cleanup and graceful decode fallback if an image fails to load.
 * - Otherwise renders a dynamic 2×2 warm-editorial SVG collage derived from the first 4 active
 *   recipes ordered by `addedAt` ascending, handling 0, 1, 2, 3, 4+ recipes and unavailable entries.
 */
function isBlobLike(value: unknown): value is Blob {
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return true;
  }
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const tag = Object.prototype.toString.call(value);
  return tag === '[object Blob]' || tag === '[object File]';
}

interface ManagedBlobUrlEntry {
  url: string;
  refCount: number;
}

const managedBlobUrls = new WeakMap<Blob, ManagedBlobUrlEntry>();

/**
 * StrictMode- and WebKit-safe external store for `URL.createObjectURL` / `URL.revokeObjectURL`.
 * Never creates object URLs during render; each mount/unmount pair ref-counts cleanly so React 19
 * StrictMode double-mounting always receives a fresh non-revoked URL and zero URLs leak on unmount.
 */
function useBlobObjectUrl(blob: Blob | null): string | null {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!blob) {
        return () => {};
      }
      let entry = managedBlobUrls.get(blob);
      if (entry) {
        entry.refCount += 1;
      } else {
        entry = { url: URL.createObjectURL(blob), refCount: 1 };
        managedBlobUrls.set(blob, entry);
      }
      onStoreChange();
      return () => {
        const current = managedBlobUrls.get(blob);
        if (!current) {
          return;
        }
        current.refCount -= 1;
        if (current.refCount <= 0) {
          managedBlobUrls.delete(blob);
          URL.revokeObjectURL(current.url);
        }
      };
    },
    [blob],
  );

  const getSnapshot = useCallback(() => {
    if (!blob) {
      return null;
    }
    return managedBlobUrls.get(blob)?.url ?? null;
  }, [blob]);

  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function CollectionCover({
  collectionName,
  coverType,
  customCover,
  memberships,
  recipeById,
  className,
  showDecodeFallbackHint = false,
}: CollectionCoverProps) {
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [failedBlob, setFailedBlob] = useState<Blob | null>(null);

  const activeCustomBlob =
    coverType === 'custom' && isBlobLike(customCover) && failedBlob !== customCover
      ? customCover
      : null;

  const objectUrl = useBlobObjectUrl(activeCustomBlob);

  const slots = useMemo(
    () => deriveAutoCollageSlots(memberships, recipeById),
    [memberships, recipeById],
  );

  const decodeFailed =
    coverType === 'custom' && isBlobLike(customCover) && failedBlob === customCover;

  if (objectUrl && activeCustomBlob) {
    return (
      <div
        data-cover-mode="custom"
        className={cn('relative overflow-hidden bg-[var(--cb-beige-200)]', className)}
      >
        <img
          src={objectUrl}
          alt={`${collectionName} custom cover`}
          className="h-full w-full object-cover"
          onError={() => setFailedBlob(activeCustomBlob)}
        />
      </div>
    );
  }

  return (
    <div
      data-cover-mode="auto"
      data-collage-count={slots.length}
      role="img"
      aria-label={
        slots.length === 0
          ? `${collectionName} collection cover illustration`
          : `${collectionName} auto collage cover from ${slots.length} ${slots.length === 1 ? 'recipe' : 'recipes'}`
      }
      className={cn('relative overflow-hidden bg-[var(--cb-cream-100)]', className)}
    >
      {slots.length === 0 && <EmptyCollectionEmblem idPrefix={instanceId} />}

      {slots.length === 1 && (
        <CollageSvgTile slot={slots[0]!} slotIndex={0} idPrefix={instanceId} compact={false} />
      )}

      {slots.length === 2 && (
        <div className="grid h-full w-full grid-cols-2 gap-[1.5px] bg-[var(--color-surface-elevated)]">
          {slots.map((slot, idx) => (
            <CollageSvgTile
              key={slot.recipeId}
              slot={slot}
              slotIndex={idx}
              idPrefix={instanceId}
              compact
            />
          ))}
        </div>
      )}

      {slots.length === 3 && (
        <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-[1.5px] bg-[var(--color-surface-elevated)]">
          {slots.map((slot, idx) => (
            <CollageSvgTile
              key={slot.recipeId}
              slot={slot}
              slotIndex={idx}
              idPrefix={instanceId}
              compact
            />
          ))}
          <FillerBotanicalTile idPrefix={instanceId} />
        </div>
      )}

      {slots.length >= 4 && (
        <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-[1.5px] bg-[var(--color-surface-elevated)]">
          {slots.slice(0, 4).map((slot, idx) => (
            <CollageSvgTile
              key={slot.recipeId}
              slot={slot}
              slotIndex={idx}
              idPrefix={instanceId}
              compact
            />
          ))}
        </div>
      )}

      {decodeFailed && showDecodeFallbackHint && (
        <span className="absolute right-1.5 bottom-1.5 rounded-[var(--radius-sm)] bg-[var(--color-surface-elevated)]/92 px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-status-warning-hover)] shadow-[var(--shadow-subtle)]">
          Showing auto cover
        </span>
      )}
    </div>
  );
}
