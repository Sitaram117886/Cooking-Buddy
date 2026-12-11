import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Container } from '@/components/ui';
import { ErrorState } from './ErrorState';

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
          <ErrorState
            headingLevel="h1"
            title={this.props.fallbackTitle ?? 'Something went wrong'}
            message="Cooking Buddy encountered an unexpected error. Please try again."
            preservedInputNote="Your locally saved data has not been altered."
            onRetry={this.handleReset}
          />
        </Container>
      );
    }

    return this.props.children;
  }
}
