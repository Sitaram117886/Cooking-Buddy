import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { AlertCircle } from 'lucide-react';
import { Container, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function RouteErrorFallback() {
  useDocumentTitle('Unexpected Error');
  const error = useRouteError();

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : 'An unexpected error occurred while loading this page.';

  return (
    <Container className="py-12">
      <Surface variant="elevated" padding="lg" role="alert" className="mx-auto max-w-xl space-y-4">
        <div className="flex items-center gap-2.5 text-[var(--color-status-danger)]">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-2xl font-semibold">Unable to display this page</h1>
        </div>
        <p className="text-[var(--color-text-secondary)]">{message}</p>
        <div>
          <Link
            to={ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)]"
          >
            Back to Explore
          </Link>
        </div>
      </Surface>
    </Container>
  );
}
