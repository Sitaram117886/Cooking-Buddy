import { WifiOff } from 'lucide-react';
import { Container } from '@/components/ui';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { cn } from '@/utils/cn';

export interface OfflineBannerProps {
  /** Optional override for custom offline copy (e.g., active Cooking Studio notice). */
  message?: string;
  /** Optional controlled override for testing or specialized views. */
  isOffline?: boolean;
  className?: string;
}

const DEFAULT_OFFLINE_MESSAGE =
  "You're offline — your personal data remains saved locally on this device.";

export function OfflineBanner({
  message = DEFAULT_OFFLINE_MESSAGE,
  isOffline,
  className,
}: OfflineBannerProps) {
  const isOnline = useOnlineStatus();
  const showOffline = isOffline !== undefined ? isOffline : !isOnline;

  if (!showOffline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'border-b border-[var(--color-status-warning)]/25 bg-[var(--color-status-warning-soft)] text-[var(--color-status-warning-hover)]',
        className,
      )}
    >
      <Container className="flex items-center gap-2.5 py-2 text-sm font-medium">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </Container>
    </div>
  );
}
