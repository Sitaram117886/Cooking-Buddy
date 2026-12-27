import { useState } from 'react';
import { Plus, ShoppingBag } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/common';
import { Badge, Button, ConfirmDialog, Container } from '@/components/ui';
import type { ShoppingListRecord } from '@/database';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  ShoppingListCard,
  ShoppingListFormDialog,
  type ShoppingListFormValues,
} from './components';
import { useShoppingLists } from './hooks/useShoppingLists';

/**
 * Shopping List V1.0 Overview (`/shopping-list`) (Blueprint §5.7, SL-D1–SL-D9):
 * - Independent local-first shopping lists (max 6 active lists enforced in DB transactions).
 * - Responsive compact card grid (1 column mobile, 2–3 columns tablet/desktop), sorted by updatedAt desc.
 * - Rename and Delete are exposed exclusively via each card's three-dot menu (SL-D8).
 */
export function ShoppingListPage() {
  useDocumentTitle('Shopping List');

  const {
    status,
    lists,
    itemsByListId,
    activeListCount,
    maxLists,
    isAtListLimit,
    error,
    refresh,
    createList,
    updateList,
    deleteList,
  } = useShoppingLists();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [renamingList, setRenamingList] = useState<ShoppingListRecord | null>(null);
  const [deletingList, setDeletingList] = useState<ShoppingListRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  if (status === 'loading') {
    return <PageSkeleton />;
  }

  if (status === 'error') {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load shopping lists"
          message={error?.message ?? 'An unexpected database error occurred.'}
          onRetry={() => {
            void refresh();
          }}
        />
      </Container>
    );
  }

  const handleCreateSubmit = async (values: ShoppingListFormValues) => {
    return createList({
      name: values.name,
      description: values.description,
    });
  };

  const handleRenameSubmit = async (values: ShoppingListFormValues) => {
    if (!renamingList) {
      return { ok: false, error: 'Shopping list is no longer selected.' } as const;
    }
    return updateList(renamingList.listId, renamingList.revision, {
      name: values.name,
      description: values.description,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingList) return;
    setIsDeleting(true);
    try {
      await deleteList(deletingList);
      setDeletingList(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const deletingItemCount = deletingList
    ? (itemsByListId.get(deletingList.listId)?.length ?? 0)
    : 0;

  return (
    <div className="pb-10">
      <PageHeader
        title="Shopping List"
        description="Keep independent shopping lists stored locally on this device."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={isAtListLimit ? 'warning' : 'neutral'}>
              {activeListCount} of {maxLists} lists
            </Badge>
            <Button
              type="button"
              variant="primary"
              disabled={isAtListLimit}
              leadingIcon={<Plus className="h-4 w-4" />}
              onClick={() => setIsCreateOpen(true)}
            >
              Create List
            </Button>
          </div>
        }
      />

      <Container className="space-y-4">
        {isAtListLimit && (
          <p
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/30 bg-[var(--color-status-warning-soft)] px-4 py-2.5 text-sm text-[var(--color-status-warning-hover)]"
          >
            You have reached the maximum of {maxLists} active shopping lists. Delete an existing
            list to create a new one.
          </p>
        )}

        {lists.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-7 w-7" />}
            title="No shopping lists yet"
            description="Create a shopping list to keep track of groceries and kitchen essentials locally on your device."
            action={
              <Button
                type="button"
                variant="primary"
                leadingIcon={<Plus className="h-4 w-4" />}
                onClick={() => setIsCreateOpen(true)}
              >
                Create List
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {lists.map((list) => (
              <ShoppingListCard
                key={list.listId}
                list={list}
                items={itemsByListId.get(list.listId) ?? []}
                onRename={setRenamingList}
                onDelete={setDeletingList}
              />
            ))}
          </div>
        )}
      </Container>

      <ShoppingListFormDialog
        isOpen={isCreateOpen}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateSubmit}
      />

      <ShoppingListFormDialog
        isOpen={renamingList !== null}
        mode="rename"
        initialList={renamingList}
        onClose={() => setRenamingList(null)}
        onSubmit={handleRenameSubmit}
      />

      <ConfirmDialog
        isOpen={deletingList !== null}
        onClose={() => setDeletingList(null)}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title={deletingList ? `Delete "${deletingList.name}"?` : 'Delete shopping list?'}
        description={
          deletingItemCount > 0
            ? `This will delete this shopping list and its ${deletingItemCount} ${deletingItemCount === 1 ? 'item' : 'items'}. You can undo right away or restore it from Recently Deleted for 30 days.`
            : 'This will delete this shopping list. You can undo right away or restore it from Recently Deleted for 30 days.'
        }
        confirmLabel="Delete List"
      />
    </div>
  );
}

export default ShoppingListPage;
