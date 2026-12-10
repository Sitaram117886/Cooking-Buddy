import { Link } from 'react-router';
import { Badge, Container, Surface } from '@/components/ui';
import { APP_NAME, APP_TAGLINE } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function ExplorePage() {
  useDocumentTitle('Explore');

  return (
    <Container className="space-y-6 py-8 sm:py-12">
      <Surface variant="hero" padding="lg" radius="xl" className="space-y-4">
        <Badge tone="terracotta">Stage 1 — Project Foundation</Badge>
        <h1 className="text-3xl font-semibold sm:text-5xl">{APP_NAME}</h1>
        <p className="max-w-2xl text-base text-[var(--color-text-secondary)] sm:text-lg">
          {APP_TAGLINE} Explore is the default landing page for V1.0. Full catalogue discovery,
          cuisines, featured collections, and quick recipes arrive in Stage 4.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to={ROUTES.WHAT_CAN_I_COOK}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)]"
          >
            What Can I Cook?
          </Link>
          <Link
            to={ROUTES.SEARCH}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]"
          >
            Search Route
          </Link>
        </div>
      </Surface>
    </Container>
  );
}

export default ExplorePage;
