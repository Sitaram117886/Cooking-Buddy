import { RouterProvider } from 'react-router';
import { AppToaster, ErrorBoundary } from '@/components/common';
import { router } from '@/app/router/router';
import { DatabaseProvider } from './DatabaseProvider';

export function AppProviders() {
  return (
    <ErrorBoundary>
      <DatabaseProvider>
        <RouterProvider router={router} />
        <AppToaster />
      </DatabaseProvider>
    </ErrorBoundary>
  );
}
