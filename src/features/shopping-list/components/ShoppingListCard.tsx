import { Link } from 'react-router';
import { Badge, Surface } from '@/components/ui';
import { buildShoppingListDetailPath } from '@/constants/routes';
import type { ShoppingListItemRecord, ShoppingListRecord } from '@/database';
import { buildShoppingListSummary } from '@/services/shopping-list';
import { cn } from '@/utils/cn';
import { ListCardMenu } from './ListCardMenu';

export interface ShoppingListCardProps {
  readonly list: ShoppingListRecord;
  readonly items: readonly ShoppingListItemRecord[];
  readonly onRename: (list: ShoppingListRecord) => void;
  readonly onDelete: (list: ShoppingListRecord) => void;
}

/**
 * Compact overview card for a single independent Shopping List (Blueprint §5.7, SL-D6, SL-D8):
 * - Stretched Link makes the entire card surface open `/shopping-list/:listId`.
 * - Displays list name, strictly single-line truncated subtitle (description or item preview
 *   or "No items yet"), total item count, purchased item count, and an isolated three-dot menu.
 */
export function ShoppingListCard({ list, items, onRename, onDelete }: ShoppingListCardProps) {
  const summary = buildShoppingListSummary(list, items);
  const detailPath = buildShoppingListDetailPath(list.listId);
  const allPurchased = summary.totalCount > 0 && summary.purchasedCount === summary.totalCount;

  return (
    <article data-testid={`shopping-list-card-${list.listId}`}>
      <Surface
        variant="card"
        padding="sm"
        radius="lg"
        className="group relative flex h-full flex-col justify-between gap-3 transition-[transform,box-shadow,border-color] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] hover:-translate-y-0.5 hover:border-[var(--color-border-strong)] hover:shadow-[var(--shadow-elevated)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 flex-1 truncate pt-1.5 font-[family-name:var(--font-heading)] text-lg leading-snug font-semibold">
              <Link
                to={detailPath}
                className="text-[var(--color-text-primary)] no-underline transition-colors group-hover:text-[var(--color-accent-primary)] focus-visible:text-[var(--color-accent-primary)] focus-visible:underline after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-lg)] after:content-['']"
              >
                {list.name}
              </Link>
            </h2>

            <ListCardMenu
              listName={list.name}
              onRename={() => onRename(list)}
              onDelete={() => onDelete(list)}
            />
          </div>

          <p
            data-testid={`shopping-list-subtitle-${list.listId}`}
            className={cn(
              'truncate text-sm leading-snug',
              summary.subtitleSource === 'empty'
                ? 'text-[var(--color-text-muted)]'
                : 'text-[var(--color-text-secondary)]',
            )}
          >
            {summary.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge tone="neutral">
            {summary.totalCount} {summary.totalCount === 1 ? 'item' : 'items'}
          </Badge>
          <Badge tone={allPurchased ? 'green' : 'neutral'}>
            {summary.purchasedCount} purchased
          </Badge>
        </div>
      </Surface>
    </article>
  );
}
