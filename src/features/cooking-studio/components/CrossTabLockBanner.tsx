import { Lock, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';
import type { OwnershipUiState } from '@/hooks/useCookingSession';

export interface CrossTabLockBannerProps {
  readonly ownershipState: OwnershipUiState;
  readonly notice: string | null;
  readonly onTakeOver: () => void;
}

/**
 * D12 / S7-D5 Cross-tab ownership notice shown on non-owning tabs.
 * Never allows silent takeover; requires explicit user Take Over confirmation action.
 */
export function CrossTabLockBanner({
  ownershipState,
  notice,
  onTakeOver,
}: CrossTabLockBannerProps) {
  if (ownershipState === 'owner' || ownershipState === 'acquiring') {
    return null;
  }

  const isTakingOver = ownershipState === 'taking_over';

  return (
    <div
      role="status"
      data-testid="cross-tab-lock-banner"
      className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] p-4 text-sm text-[var(--color-status-warning-hover)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">Read-only — session open in another tab</p>
          <p className="text-xs sm:text-sm">
            {notice ??
              'This cooking session is controlled by another browser tab. Take over here to pause and save the other tab and continue cooking.'}
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="caution"
        size="sm"
        onClick={onTakeOver}
        disabled={isTakingOver}
        className="shrink-0"
      >
        <RefreshCw
          className={`h-4 w-4 ${isTakingOver ? 'animate-spin motion-reduce:animate-none' : ''}`}
          aria-hidden="true"
        />
        {isTakingOver ? 'Taking over…' : 'Take Over'}
      </Button>
    </div>
  );
}
