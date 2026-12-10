import { Loader2 } from 'lucide-react';
import { Container } from '@/components/ui';

export interface LoadingFallbackProps {
  label?: string;
}

export function LoadingFallback({ label = 'Loading page...' }: LoadingFallbackProps) {
  return (
    <Container className="flex min-h-[40vh] items-center justify-center py-12">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 text-[var(--color-text-secondary)]"
      >
        <Loader2
          className="h-5 w-5 animate-spin text-[var(--color-accent-primary)]"
          aria-hidden="true"
        />
        <span className="text-sm font-medium">{label}</span>
      </div>
    </Container>
  );
}
