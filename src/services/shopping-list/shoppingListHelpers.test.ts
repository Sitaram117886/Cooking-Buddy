import { describe, expect, it } from 'vitest';
import { buildShoppingListSummary } from './shoppingListHelpers';

describe('buildShoppingListSummary (SL-D6)', () => {
  it('prefers optional description over item names and flattens whitespace to one line', () => {
    const summary = buildShoppingListSummary(
      { description: '  Sunday farmer market\n  essentials  ' },
      [
        { name: 'Tomatoes', isPurchased: false, position: 0 },
        { name: 'Onions', isPurchased: true, position: 1 },
      ],
    );

    expect(summary).toEqual({
      totalCount: 2,
      purchasedCount: 1,
      subtitle: 'Sunday farmer market essentials',
      subtitleSource: 'description',
    });
  });

  it('uses active item names in original position order when description is blank or null', () => {
    const summary = buildShoppingListSummary({ description: '   ' }, [
      { name: 'Coriander', isPurchased: false, position: 2 },
      { name: 'Paneer', isPurchased: true, position: 0 },
      { name: 'Green Chillies', isPurchased: false, position: 1 },
    ]);

    expect(summary).toEqual({
      totalCount: 3,
      purchasedCount: 1,
      subtitle: 'Paneer, Green Chillies, Coriander',
      subtitleSource: 'items',
    });
  });

  it('returns "No items yet" when both description and items are empty', () => {
    const summary = buildShoppingListSummary({ description: null }, []);

    expect(summary).toEqual({
      totalCount: 0,
      purchasedCount: 0,
      subtitle: 'No items yet',
      subtitleSource: 'empty',
    });
  });
});
