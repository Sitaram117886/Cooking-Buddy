import { RouterProvider } from 'react-router';
import { AppToaster, ErrorBoundary } from '@/components/common';
import { router } from '@/app/router/router';

export function AppProviders() {
  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
      <AppToaster />
    </ErrorBoundary>
  );
}
