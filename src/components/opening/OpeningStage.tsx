import { useState } from 'react';
import { OPENING_LOGO_ASSET, OPENING_MASCOT_ASSET } from './openingAssets';

/**
 * Phases 2 & 3 (1–3s): Standalone chef mascot appears centrally (1–2s), then
 * executes the approved T-A aligned subtle-drift cross-dissolve into the
 * complete untouched official Cooking Buddy hero logo (2–3s).
 */
export function OpeningStage() {
  const [mascotFailed, setMascotFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      data-testid="opening-brand-stage"
      className="pointer-events-none absolute inset-0 flex items-center justify-center px-6"
    >
      <div className="cb-opening-center-halo relative flex h-[220px] w-[260px] items-center justify-center sm:h-[260px] sm:w-[320px] lg:h-[290px] lg:w-[360px]">
        {!mascotFailed && (
          <img
            src={OPENING_MASCOT_ASSET.src}
            alt=""
            width={OPENING_MASCOT_ASSET.width}
            height={OPENING_MASCOT_ASSET.height}
            loading="eager"
            decoding="async"
            draggable={false}
            data-testid="opening-mascot"
            onError={() => setMascotFailed(true)}
            className="cb-opening-mascot absolute h-[148px] w-auto object-contain select-none sm:h-[184px] lg:h-[208px]"
          />
        )}

        {!logoFailed && (
          <img
            src={OPENING_LOGO_ASSET.src}
            alt=""
            width={OPENING_LOGO_ASSET.width}
            height={OPENING_LOGO_ASSET.height}
            loading="eager"
            decoding="async"
            draggable={false}
            data-testid="opening-logo"
            onError={() => setLogoFailed(true)}
            className="cb-opening-logo absolute h-[160px] w-auto object-contain select-none sm:h-[204px] lg:h-[236px]"
          />
        )}
      </div>
    </div>
  );
}
