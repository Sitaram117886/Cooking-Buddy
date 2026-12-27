import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { ErrorState } from '@/components/common';
import { Container } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function RouteErrorFallback() {
  useDocumentTitle('Unexpected Error');
  const error = useRouteError();

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : 'An unexpected error occurred while loading this page.';

  const handleRetry = () => {
    window.location.reload();
  };

  return (
    <Container className="py-12">
      <ErrorState
        headingLevel="h1"
        title="Unable to display this page"
        message={message}
        preservedInputNote="Your locally saved personal data remains intact."
        onRetry={handleRetry}
        secondaryAction={
          <Link
            to={ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-primary)] no-underline transition-colors hover:bg-[var(--cb-beige-200)]"
          >
            Back to Explore
          </Link>
        }
      />
    </Container>
  );
}
