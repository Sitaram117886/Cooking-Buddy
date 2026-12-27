import { useId } from 'react';
import { cn } from '@/utils/cn';

export type RecipePlaceholderKey =
  'placeholder-indian' | 'placeholder-continental' | 'placeholder-other';

export interface RecipePlaceholderImageProps {
  placeholderKey?: RecipePlaceholderKey | string;
  aspectRatio?: '4/3' | 'square' | '16/9';
  label?: string;
  className?: string;
}

const ASPECT_CLASSES: Record<NonNullable<RecipePlaceholderImageProps['aspectRatio']>, string> = {
  '4/3': 'aspect-[4/3]',
  square: 'aspect-square',
  '16/9': 'aspect-video',
};

const PALETTE_BY_KEY: Record<
  RecipePlaceholderKey,
  { bgFrom: string; bgTo: string; accent: string; secondary: string; motifLabel: string }
> = {
  'placeholder-indian': {
    bgFrom: '#fcf2d9',
    bgTo: '#f2e6d5',
    accent: '#b84a27',
    secondary: '#3b6b49',
    motifLabel: 'Indian cuisine illustration',
  },
  'placeholder-continental': {
    bgFrom: '#fdf9f3',
    bgTo: '#e9f3ec',
    accent: '#3b6b49',
    secondary: '#8a5a10',
    motifLabel: 'Continental cuisine illustration',
  },
  'placeholder-other': {
    bgFrom: '#fcf7f0',
    bgTo: '#faeae4',
    accent: '#92540c',
    secondary: '#5b463b',
    motifLabel: 'World cuisine illustration',
  },
};

function resolvePalette(key?: string) {
  if (
    key === 'placeholder-indian' ||
    key === 'placeholder-continental' ||
    key === 'placeholder-other'
  ) {
    return PALETTE_BY_KEY[key];
  }
  return PALETTE_BY_KEY['placeholder-indian'];
}

/**
 * Warm editorial SVG placeholder artwork (Blueprint §4.1, §6.2 — zero external/stock photos in V1.0).
 */
export function RecipePlaceholderImage({
  placeholderKey = 'placeholder-indian',
  aspectRatio = '4/3',
  label,
  className,
}: RecipePlaceholderImageProps) {
  const palette = resolvePalette(placeholderKey);
  const instanceId = useId();
  const gradientId = `cb-ph-${instanceId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]',
        ASPECT_CLASSES[aspectRatio],
        className,
      )}
    >
      <svg
        viewBox="0 0 320 240"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bgFrom} />
            <stop offset="100%" stopColor={palette.bgTo} />
          </linearGradient>
        </defs>

        <rect width="320" height="240" fill={`url(#${gradientId})`} />

        {/* Subtle warm editorial ring backdrop */}
        <circle
          cx="160"
          cy="126"
          r="76"
          fill="none"
          stroke={palette.accent}
          strokeOpacity="0.14"
          strokeWidth="1.5"
        />
        <circle cx="160" cy="126" r="58" fill={palette.accent} fillOpacity="0.06" />

        {/* Handcrafted cooking pot & steam motif */}
        <path
          d="M116 124 H204 C204 156 186 174 160 174 C134 174 116 156 116 124 Z"
          fill="#fffdf9"
          stroke={palette.accent}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M108 124 H212" stroke={palette.accent} strokeWidth="3" strokeLinecap="round" />
        <path
          d="M106 134 C96 134 96 148 109 148"
          fill="none"
          stroke={palette.accent}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M214 134 C224 134 224 148 211 148"
          fill="none"
          stroke={palette.accent}
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Gentle steam lines */}
        <path
          d="M142 108 C138 98 146 92 142 82"
          fill="none"
          stroke={palette.secondary}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M160 104 C156 93 164 86 160 76"
          fill="none"
          stroke={palette.accent}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M178 108 C174 98 182 92 178 82"
          fill="none"
          stroke={palette.secondary}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Botanical leaf accent */}
        <path
          d="M150 150 C156 142 167 142 172 150 C166 158 156 158 150 150 Z"
          fill={palette.secondary}
          fillOpacity="0.24"
          stroke={palette.secondary}
          strokeWidth="1.6"
        />
      </svg>
    </div>
  );
}
