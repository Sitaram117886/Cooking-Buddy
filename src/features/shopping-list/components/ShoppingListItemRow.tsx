import { useId } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { ShoppingListItemRecord } from '@/database';
import { cn } from '@/utils/cn';

export interface ShoppingListItemRowProps {
  readonly item: ShoppingListItemRecord;
  readonly isToggling?: boolean;
  readonly onTogglePurchased: (item: ShoppingListItemRecord) => void;
  readonly onEdit: (item: ShoppingListItemRecord) => void;
  readonly onDelete: (item: ShoppingListItemRecord) => void;
}

/**
 * Clean Shopping List item row (Blueprint §5.7):
 * - Checkbox, item name, and optional quantity.
 * - Purchased items remain in exact original order with checked checkbox,
 *   strikethrough name, muted WCAG-AA-compliant text colour, and visually subdued quantity.
 */
export function ShoppingListItemRow({
  item,
  isToggling = false,
  onTogglePurchased,
  onEdit,
  onDelete,
}: ShoppingListItemRowProps) {
  const checkboxId = useId();
  const purchased = item.isPurchased;

  return (
    <li
      data-testid={`shopping-item-row-${item.itemId}`}
      data-purchased={purchased ? 'true' : 'false'}
      className={cn(
        'flex items-center gap-2 px-3 py-2 transition-colors duration-[var(--motion-fast)] sm:gap-3 sm:px-4 sm:py-2.5',
        purchased ? 'bg-[var(--cb-beige-100)]/65' : 'bg-transparent',
      )}
    >
      <label
        htmlFor={checkboxId}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 select-none"
      >
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
          <input
            id={checkboxId}
            type="checkbox"
            checked={purchased}
            disabled={isToggling}
            aria-label={
              purchased ? `Mark ${item.name} as unpurchased` : `Mark ${item.name} as purchased`
            }
            onChange={() => onTogglePurchased(item)}
            className="h-5 w-5 cursor-pointer rounded-[4px] border border-[var(--color-border-strong)] accent-[var(--color-accent-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:cursor-not-allowed"
          />
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <span
            data-testid={`shopping-item-name-${item.itemId}`}
            className={cn(
              'min-w-0 break-words text-sm sm:text-base',
              purchased
                ? 'font-normal text-[var(--color-text-muted)] line-through decoration-[var(--color-text-muted)]'
                : 'font-medium text-[var(--color-text-primary)]',
            )}
          >
            {item.name}
          </span>

          {item.quantity && (
            <span
              data-testid={`shopping-item-qty-${item.itemId}`}
              className={cn(
                'shrink-0 text-xs sm:text-sm',
                purchased
                  ? 'font-normal text-[var(--color-text-muted)] line-through decoration-[var(--color-text-muted)]'
                  : 'font-medium text-[var(--color-text-secondary)]',
              )}
            >
              {item.quantity}
            </span>
          )}
        </span>
      </label>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => onEdit(item)}
          aria-label={`Edit ${item.name}`}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onDelete(item)}
          aria-label={`Delete ${item.name}`}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-status-danger)] transition-colors hover:bg-[var(--color-status-danger-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
