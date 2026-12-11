import { Link } from 'react-router';
import { ShoppingBag } from 'lucide-react';
import { EmptyState } from '@/components/common';
import { Container } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

/**
 * Shopping List V1.0 placeholder (Blueprint §3, §5.7):
 * Strictly Coming Soon only — no functional list creation, aggregation, or planner integration.
 */
export function ShoppingListPage() {
  useDocumentTitle('Shopping List');

  return (
    <Container className="py-10 sm:py-14">
      <EmptyState
        headingLevel="h1"
        badge="Coming Soon"
        badgeTone="terracotta"
        icon={<ShoppingBag className="h-7 w-7" />}
        title="Shopping List"
        description="Coming Soon. Functional shopping lists are planned for a future version after V1.0."
        action={
          <Link
            to={ROUTES.EXPLORE}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] no-underline shadow-[var(--shadow-subtle)] transition-colors hover:bg-[var(--color-accent-primary-hover)]"
          >
            Explore recipes
          </Link>
        }
      />
    </Container>
  );
}

export default ShoppingListPage;
