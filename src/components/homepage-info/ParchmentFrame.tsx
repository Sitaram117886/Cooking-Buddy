import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/**
 * Fixed-aspect stepped concave corner ornament matching the supplied antique-gold
 * double-line vintage frame reference. Uses fixed pixel dimensions so lines stay
 * crisp and undistorted across desktop, tablet, and mobile proportions.
 */
function NotchedCornerSvg({ position }: { readonly position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const transformMap = {
    tl: undefined,
    tr: 'scale(-1, 1)',
    bl: 'scale(1, -1)',
    br: 'scale(-1, -1)',
  } as const;

  const posClasses = {
    tl: 'top-0 left-0',
    tr: 'top-0 right-0',
    bl: 'bottom-0 left-0',
    br: 'bottom-0 right-0',
  } as const;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      className={cn('pointer-events-none absolute h-7 w-7 sm:h-8 sm:w-8', posClasses[position])}
      style={transformMap[position] ? { transform: transformMap[position] } : undefined}
    >
      {/* Outer antique-gold stepped concave corner */}
      <path
        d="M32 2H14C14 8.627 8.627 14 2 14V32"
        stroke="#B0822D"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner parallel antique-gold stepped concave corner */}
      <path
        d="M32 6.5H17.5C17.5 12.575 12.575 17.5 6.5 17.5V32"
        stroke="#C79B44"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Delicate corner accent dot */}
      <circle cx="9.2" cy="9.2" r="1.35" fill="#B0822D" opacity="0.72" />
    </svg>
  );
}

/**
 * Symmetrical intertwined antique-gold ribbon/infinity flourish matching the supplied
 * vintage frame reference, rendered at fixed aspect ratio centered along top & bottom edges.
 */
function RibbonFlourishSvg({ mirrored = false }: { readonly mirrored?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 28"
      width="180"
      height="25"
      fill="none"
      className={cn(
        'pointer-events-none h-5 w-36 shrink-0 sm:h-6 sm:w-44',
        mirrored && '-scale-y-100',
      )}
    >
      {/* Left ribbon loop */}
      <path
        d="M8 16.5C24 16.5 34 7 50 7C62 7 71 13.5 81 18C88 21 95 19.5 98 14.5C94 8 83 5 73 7.5C60 11 52 21 36 21C25 21 18 18.5 8 16.5Z"
        stroke="#B0822D"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right symmetrical ribbon loop */}
      <path
        d="M192 16.5C176 16.5 166 7 150 7C138 7 129 13.5 119 18C112 21 105 19.5 102 14.5C106 8 117 5 127 7.5C140 11 148 21 164 21C175 21 182 18.5 192 16.5Z"
        stroke="#B0822D"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle inner gold highlight crest */}
      <path
        d="M93 10.5C95.5 7.2 98 5.5 100 5.5C102 5.5 104.5 7.2 107 10.5"
        stroke="#C79B44"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="100" cy="14.5" r="1.8" fill="#B0822D" />
    </svg>
  );
}

/**
 * Minimal botanical leaf ornament inspired by the supplied vintage menu reference.
 */
function LeafAccentSvg({ mirrored = false }: { readonly mirrored?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 28"
      width="14"
      height="22"
      fill="none"
      className={cn(
        'pointer-events-none hidden h-5 w-3.5 shrink-0 text-[#9B7232] opacity-65 sm:block',
        mirrored && '-scale-x-100',
      )}
    >
      <path
        d="M9 2C14.5 6.5 16 12.5 14.5 18.5C13.4 22.8 11 25.2 9 26.5C7 25.2 4.6 22.8 3.5 18.5C2 12.5 3.5 6.5 9 2Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path d="M9 4.5V25.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      <path
        d="M9 11L13 8.5M9 15.5L13.5 13M9 20L12.5 18M9 11L5 8.5M9 15.5L4.5 13M9 20L5.5 18"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Minimal culinary toque emblem seated subtly atop the top menu-style title cartouche.
 */
export function CulinaryEmblemSvg() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 22"
      width="30"
      height="18"
      fill="none"
      className="h-4 w-7 text-[#8C621C]"
    >
      <path
        d="M11 19H25M12 19V14.5C9.2 14 7.5 11.8 8 9.2C8.4 7 10.3 5.7 12.4 6C13.5 3.6 15.6 2.5 18 2.5C20.4 2.5 22.5 3.6 23.6 6C25.7 5.7 27.6 7 28 9.2C28.5 11.8 26.8 14 24 14.5V19"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12.2 15.2H23.8" stroke="#C79B44" strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Ornamental antique-gold double-line perimeter border overlay (non-distorting across
 * all viewport aspect ratios, strictly without any blue outer border).
 */
export function ParchmentOrnamentalBorder() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-2.5 z-[4] sm:inset-4">
      {/* Four fixed-aspect stepped concave corners */}
      <NotchedCornerSvg position="tl" />
      <NotchedCornerSvg position="tr" />
      <NotchedCornerSvg position="bl" />
      <NotchedCornerSvg position="br" />

      {/* Top double-line rails interrupted seamlessly by centered ribbon flourish */}
      <div className="absolute inset-x-7 top-0 flex items-center sm:inset-x-8">
        <div className="flex flex-1 flex-col gap-[3px] pt-[1.5px]">
          <div className="h-[1.5px] bg-[#B0822D]" />
          <div className="h-[1.2px] bg-[#C79B44]" />
        </div>
        <div className="-mt-2.5 px-1 sm:-mt-3">
          <RibbonFlourishSvg />
        </div>
        <div className="flex flex-1 flex-col gap-[3px] pt-[1.5px]">
          <div className="h-[1.5px] bg-[#B0822D]" />
          <div className="h-[1.2px] bg-[#C79B44]" />
        </div>
      </div>

      {/* Bottom double-line rails interrupted seamlessly by mirrored ribbon flourish */}
      <div className="absolute inset-x-7 bottom-0 flex items-center sm:inset-x-8">
        <div className="flex flex-1 flex-col gap-[3px] pb-[1.5px]">
          <div className="h-[1.2px] bg-[#C79B44]" />
          <div className="h-[1.5px] bg-[#B0822D]" />
        </div>
        <div className="-mb-2.5 px-1 sm:-mb-3">
          <RibbonFlourishSvg mirrored />
        </div>
        <div className="flex flex-1 flex-col gap-[3px] pb-[1.5px]">
          <div className="h-[1.2px] bg-[#C79B44]" />
          <div className="h-[1.5px] bg-[#B0822D]" />
        </div>
      </div>

      {/* Left vertical double-line rail */}
      <div className="absolute inset-y-7 left-[1.5px] flex gap-[3px] sm:inset-y-8">
        <div className="w-[1.5px] bg-[#B0822D]" />
        <div className="w-[1.2px] bg-[#C79B44]" />
      </div>

      {/* Right vertical double-line rail */}
      <div className="absolute inset-y-7 right-[1.5px] flex gap-[3px] sm:inset-y-8">
        <div className="w-[1.2px] bg-[#C79B44]" />
        <div className="w-[1.5px] bg-[#B0822D]" />
      </div>
    </div>
  );
}

/**
 * Vintage menu-style bracketed section frame (matching the supplied menu layout reference):
 * Centered uppercase heading flanked by subtle top brackets, delicate leaf edge accents,
 * and a closing bottom bracket.
 */
export function ParchmentMenuSection({
  title,
  children,
  className,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section className={cn('cb-parchment-section', className)}>
      {/* Top bracketed heading rule */}
      <div className="mb-3 flex items-center gap-2.5 sm:gap-3">
        <div className="relative h-2.5 flex-1 border-t border-l border-[#B0822D]/65" />
        <h3 className="shrink-0 font-[family-name:var(--font-heading)] text-xs font-semibold tracking-[0.14em] text-[#7F5618] uppercase sm:text-sm">
          {title}
        </h3>
        <div className="relative h-2.5 flex-1 border-t border-r border-[#B0822D]/65" />
      </div>

      {/* Section body flanked subtly by minimal leaf ornaments on sm+ */}
      <div className="flex items-center gap-2.5 px-1 sm:gap-4 sm:px-2">
        <LeafAccentSvg />
        <div className="min-w-0 flex-1">{children}</div>
        <LeafAccentSvg mirrored />
      </div>

      {/* Closing bottom bracket rule */}
      <div
        aria-hidden="true"
        className="mt-3 h-2 w-full border-r border-b border-l border-[#B0822D]/50"
      />
    </section>
  );
}
