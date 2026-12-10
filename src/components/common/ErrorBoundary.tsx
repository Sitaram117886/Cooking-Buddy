import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Container, Surface } from '@/components/ui';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('Unhandled application error:', error, info.componentStack);
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <Container className="py-12">
          <Surface variant="elevated" padding="lg" role="alert" className="mx-auto max-w-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-6 w-6 shrink-0 text-[var(--color-status-danger)]"
                aria-hidden="true"
              />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold">
                  {this.props.fallbackTitle ?? 'Something went wrong'}
                </h1>
                <p className="text-[var(--color-text-secondary)]">
                  Cooking Buddy encountered an unexpected error. Your local data has not been
                  altered. Please try again.
                </p>
                <Button variant="primary" onClick={this.handleReset}>
                  Try again
                </Button>
              </div>
            </div>
          </Surface>
        </Container>
      );
    }

    return this.props.children;
  }
}
