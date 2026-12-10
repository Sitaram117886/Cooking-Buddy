import { Link } from 'react-router';
import { Container, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <Container className="py-12">
      <Surface variant="card" padding="lg" radius="xl" className="mx-auto max-w-xl space-y-4">
        <p className="text-sm font-medium text-[var(--color-accent-primary)]">404</p>
        <h1 className="text-3xl font-semibold">Page not found</h1>
        <p className="text-[var(--color-text-secondary)]">
          We couldn&apos;t find the page you requested. Return to Explore to browse recipes.
        </p>
        <div className="pt-1">
          <Link
            to={ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)]"
          >
            Go to Explore
          </Link>
        </div>
      </Surface>
    </Container>
  );
}

export default NotFoundPage;
