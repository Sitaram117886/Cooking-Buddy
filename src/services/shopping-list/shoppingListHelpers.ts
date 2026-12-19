import type { ShoppingListItemRecord, ShoppingListRecord } from '@/database';

export type ShoppingListSubtitleSource = 'description' | 'items' | 'empty';

export interface ShoppingListSummary {
  readonly totalCount: number;
  readonly purchasedCount: number;
  readonly subtitle: string;
  readonly subtitleSource: ShoppingListSubtitleSource;
}

/**
 * Pure presentation helper deriving card counts and strictly one-line subtitle text (SL-D6):
 * - Displays optional description when present (trimmed, flattened to single line).
 * - Otherwise displays active item names in original `position` order joined by ", ".
 * - Empty lists without description display "No items yet".
 */
export function buildShoppingListSummary(
  list: Pick<ShoppingListRecord, 'description'>,
  items: readonly Pick<ShoppingListItemRecord, 'name' | 'isPurchased' | 'position'>[],
): ShoppingListSummary {
  const totalCount = items.length;
  let purchasedCount = 0;
  for (const item of items) {
    if (item.isPurchased) {
      purchasedCount += 1;
    }
  }

  const trimmedDesc = list.description?.replace(/\s+/g, ' ').trim() ?? '';
  if (trimmedDesc.length > 0) {
    return {
      totalCount,
      purchasedCount,
      subtitle: trimmedDesc,
      subtitleSource: 'description',
    };
  }

  if (items.length > 0) {
    const orderedNames = [...items]
      .sort((a, b) => a.position - b.position)
      .map((item) => item.name.replace(/\s+/g, ' ').trim())
      .filter((name) => name.length > 0);

    if (orderedNames.length > 0) {
      return {
        totalCount,
        purchasedCount,
        subtitle: orderedNames.join(', '),
        subtitleSource: 'items',
      };
    }
  }

  return {
    totalCount,
    purchasedCount,
    subtitle: 'No items yet',
    subtitleSource: 'empty',
  };
}
