import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DiscoverySearchEngine } from '@/services/search';
import { GlobalSearchBox } from './GlobalSearchBox';

const mockEngine = {
  facets: {
    cuisineGroups: [],
    cuisines: [],
    timeBuckets: [],
    difficulties: [],
    courses: [],
  },
  recipes: [],
  search: vi.fn(),
  getSuggestions: vi.fn((query: string) => {
    if (!query.toLowerCase().includes('al')) {
      return { recipes: [], ingredients: [], cuisines: [] };
    }
    return {
      recipes: [
        {
          recipeId: 'cb-in-00010',
          name: 'Aloo Gobi Recipe',
          cuisineDisplay: 'North Indian Recipes',
          totalTimeMins: 30,
        },
      ],
      ingredients: [
        {
          ingredientId: 'ing-potato',
          canonicalName: 'Potato',
          matchedAlias: 'aloo',
          recipeCount: 240,
        },
      ],
      cuisines: [
        {
          cuisineDisplay: 'Malabar',
          cuisineGroup: 'Indian' as const,
          recipeCount: 6,
        },
      ],
    };
  }),
} as unknown as DiscoverySearchEngine;

function SearchHarness({
  onSubmitQuery = vi.fn(),
  onSelectRecipe = vi.fn(),
  onSelectIngredient = vi.fn(),
  onSelectCuisine = vi.fn(),
}: {
  onSubmitQuery?: (q: string) => void;
  onSelectRecipe?: (recipe: { recipeId: string; name: string }) => void;
  onSelectIngredient?: (ing: { ingredientId: string; canonicalName: string }) => void;
  onSelectCuisine?: (c: { cuisineDisplay: string }) => void;
}) {
  const [value, setValue] = useState('');
  return (
    <GlobalSearchBox
      value={value}
      onChange={setValue}
      onSubmitQuery={onSubmitQuery}
      onSelectRecipe={onSelectRecipe}
      onSelectIngredient={onSelectIngredient}
      onSelectCuisine={onSelectCuisine}
      engine={mockEngine}
    />
  );
}

describe('GlobalSearchBox (live grouped suggestions & keyboard navigation)', () => {
  it('shows grouped suggestions, supports Arrow/Enter selection, and closes popover before clearing on Escape', async () => {
    const user = userEvent.setup();
    const onSelectIngredient = vi.fn();
    const onSubmitQuery = vi.fn();

    render(<SearchHarness onSelectIngredient={onSelectIngredient} onSubmitQuery={onSubmitQuery} />);

    const input = screen.getByRole('combobox', { name: 'Search recipes' });
    await user.type(input, 'aloo');

    expect(screen.getByRole('listbox', { name: 'Search suggestions' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Recipes' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Ingredients' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Cuisines' })).toBeInTheDocument();

    // First Escape closes suggestions without clearing input
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveValue('aloo');

    // Second Escape clears input cleanly
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');

    // Type again, arrow down to second item (Potato / aloo) and press Enter
    await user.type(input, 'aloo');
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onSelectIngredient).toHaveBeenCalledWith(
      expect.objectContaining({ ingredientId: 'ing-potato', canonicalName: 'Potato' }),
    );
    expect(onSubmitQuery).not.toHaveBeenCalled();
  });

  it('submits full query when Enter is pressed with no active suggestion highlighted, even after Home/End cursor keys', async () => {
    const user = userEvent.setup();
    const onSubmitQuery = vi.fn();
    const onSelectRecipe = vi.fn();
    render(<SearchHarness onSubmitQuery={onSubmitQuery} onSelectRecipe={onSelectRecipe} />);

    const input = screen.getByRole('combobox', { name: 'Search recipes' });
    await user.type(input, 'aloo');
    await user.keyboard('{Home}{End}{Enter}');
    expect(onSubmitQuery).toHaveBeenCalledWith('aloo');
    expect(onSelectRecipe).not.toHaveBeenCalled();
  });

  it('passes full recipe suggestion metadata on both keyboard and mouse recipe suggestion selection', async () => {
    const user = userEvent.setup();
    const onSelectRecipe = vi.fn();
    render(<SearchHarness onSelectRecipe={onSelectRecipe} />);

    const input = screen.getByRole('combobox', { name: 'Search recipes' });
    await user.type(input, 'aloo');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelectRecipe).toHaveBeenLastCalledWith(
      expect.objectContaining({ recipeId: 'cb-in-00010', name: 'Aloo Gobi Recipe' }),
    );

    await user.clear(input);
    await user.type(input, 'aloo');
    await user.click(screen.getByRole('option', { name: /Aloo Gobi Recipe/i }));
    expect(onSelectRecipe).toHaveBeenCalledTimes(2);
  });
});
