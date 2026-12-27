import { useState } from 'react';
import { ArrowLeft, Plus, ShoppingBag } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/common';
import { Badge, Button, ConfirmDialog, Container, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import type { ShoppingListItemRecord } from '@/database';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  ShoppingListItemFormDialog,
  ShoppingListItemRow,
  type ShoppingListItemFormValues,
} from './components';
import { useShoppingListDetail } from './hooks/useShoppingListDetail';

/**
 * Dedicated full-page Shopping List Details view (`/shopping-list/:listId`) (Blueprint §5.7, SL-D2, SL-D8):
 * - Displays clean item rows (checkbox, name, optional quantity) in exact original order.
 * - Purchased items remain in place with checked checkbox, strikethrough name, and subdued styling.
 * - Deleting an individual item requires confirmation via ConfirmDialog, then soft-deletes with Undo (SL-D2).
 * - Strictly omits list-level Rename/Delete actions (exclusive to overview card three-dot menus per SL-D8).
 */
export function ShoppingListDetailPage() {
  const { listId = '' } = useParams();
  const detail = useShoppingListDetail(listId);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingListItemRecord | null>(null);
  const [deletingItem, setDeletingItem] = useState<ShoppingListItemRecord | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [togglingItemIds, setTogglingItemIds] = useState<ReadonlySet<string>>(() => new Set());

  useDocumentTitle(
    detail.status === 'ready' && detail.list
      ? `${detail.list.name} — Shopping List`
      : detail.status === 'not_found'
        ? 'Shopping List Not Found — Shopping List'
        : 'Shopping List',
  );

  if (detail.status === 'loading') {
    return <PageSkeleton />;
  }

  if (detail.status === 'error') {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load shopping list"
          message={detail.error?.message ?? 'An unexpected database error occurred.'}
          onRetry={() => {
            void detail.refresh();
          }}
        />
      </Container>
    );
  }

  if (detail.status === 'not_found' || !detail.list) {
    return (
      <Container className="py-10">
        <EmptyState
          headingLevel="h1"
          title="Shopping list not found"
          description="This shopping list may have been deleted or the link is no longer valid."
          action={
            <Link
              to={ROUTES.SHOPPING_LIST}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline shadow-[var(--shadow-subtle)] transition-colors hover:bg-[var(--color-accent-primary-hover)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Shopping Lists</span>
            </Link>
          }
        />
      </Container>
    );
  }

  const { list, items } = detail;
  const totalCount = items.length;
  const purchasedCount = items.filter((item) => item.isPurchased).length;
  const allPurchased = totalCount > 0 && purchasedCount === totalCount;

  const handleAddSubmit = async (values: ShoppingListItemFormValues) => {
    return detail.addItem({
      name: values.name,
      quantity: values.quantity,
    });
  };

  const handleEditSubmit = async (values: ShoppingListItemFormValues) => {
    if (!editingItem) {
      return { ok: false, error: 'Item is no longer selected.' } as const;
    }
    return detail.updateItem(editingItem.itemId, editingItem.revision, {
      name: values.name,
      quantity: values.quantity,
    });
  };

  const handleTogglePurchased = async (item: ShoppingListItemRecord) => {
    if (togglingItemIds.has(item.itemId)) return;
    setTogglingItemIds((prev) => {
      const next = new Set(prev);
      next.add(item.itemId);
      return next;
    });
    try {
      await detail.toggleItemPurchased(item);
    } finally {
      setTogglingItemIds((prev) => {
        const next = new Set(prev);
        next.delete(item.itemId);
        return next;
      });
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!deletingItem) return;
    setIsDeletingItem(true);
    try {
      await detail.deleteItem(deletingItem);
      setDeletingItem(null);
    } finally {
      setIsDeletingItem(false);
    }
  };

  return (
    <div className="pb-10">
      <PageHeader
        backTo={ROUTES.SHOPPING_LIST}
        backLabel="Back to Shopping Lists"
        title={list.name}
        description={list.description ?? undefined}
        actions={
          <Button
            type="button"
            variant="primary"
            leadingIcon={<Plus className="h-4 w-4" />}
            onClick={() => setIsAddOpen(true)}
          >
            Add item
          </Button>
        }
      />

      <Container className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">
            {totalCount} {totalCount === 1 ? 'item' : 'items'}
          </Badge>
          <Badge tone={allPurchased ? 'green' : 'neutral'}>{purchasedCount} purchased</Badge>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-7 w-7" />}
            title="No items yet"
            description="Add your first item to start checking off this shopping list."
            action={
              <Button
                type="button"
                variant="primary"
                leadingIcon={<Plus className="h-4 w-4" />}
                onClick={() => setIsAddOpen(true)}
              >
                Add item
              </Button>
            }
          />
        ) : (
          <Surface variant="elevated" padding="none" radius="lg" className="overflow-hidden">
            <ul
              aria-label={`Items in ${list.name}`}
              className="divide-y divide-[var(--color-border-subtle)]"
            >
              {items.map((item) => (
                <ShoppingListItemRow
                  key={item.itemId}
                  item={item}
                  isToggling={togglingItemIds.has(item.itemId)}
                  onTogglePurchased={(target) => {
                    void handleTogglePurchased(target);
                  }}
                  onEdit={setEditingItem}
                  onDelete={setDeletingItem}
                />
              ))}
            </ul>
          </Surface>
        )}
      </Container>

      <ShoppingListItemFormDialog
        isOpen={isAddOpen}
        mode="add"
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddSubmit}
      />

      <ShoppingListItemFormDialog
        isOpen={editingItem !== null}
        mode="edit"
        initialItem={editingItem}
        onClose={() => setEditingItem(null)}
        onSubmit={handleEditSubmit}
      />

      <ConfirmDialog
        isOpen={deletingItem !== null}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDeleteItem}
        isConfirming={isDeletingItem}
        tone="destructive"
        title={deletingItem ? `Delete "${deletingItem.name}"?` : 'Delete item?'}
        description="This item will be removed from your shopping list. You can undo right away or restore it from Recently Deleted for 30 days."
        confirmLabel="Delete Item"
      />
    </div>
  );
}

export default ShoppingListDetailPage;
