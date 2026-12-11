import { Link } from 'react-router';
import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/common';
import { Container } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <Container className="py-12">
      <EmptyState
        headingLevel="h1"
        badge="404"
        badgeTone="terracotta"
        icon={<Compass className="h-7 w-7" />}
        title="Page not found"
        description="We couldn't find the page you requested. Return to Explore to browse recipes."
        action={
          <Link
            to={ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] no-underline shadow-[var(--shadow-subtle)] transition-colors hover:bg-[var(--color-accent-primary-hover)]"
          >
            Go to Explore
          </Link>
        }
      />
    </Container>
  );
}

export default NotFoundPage;
