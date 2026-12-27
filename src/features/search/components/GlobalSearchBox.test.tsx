import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiscoverySearchEngine } from '@/services/search';
import {
  clearRecentSearches,
  recordRecentSearch,
  type RecentSearchEntry,
} from '@/utils/recentSearchesStorage';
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
  onSelectRecentRecipe,
}: {
  onSubmitQuery?: (q: string) => void;
  onSelectRecipe?: (recipe: { recipeId: string; name: string }) => void;
  onSelectIngredient?: (ing: { ingredientId: string; canonicalName: string }) => void;
  onSelectCuisine?: (c: { cuisineDisplay: string }) => void;
  onSelectRecentRecipe?: (entry: RecentSearchEntry) => void;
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
      onSelectRecentRecipe={onSelectRecentRecipe}
      engine={mockEngine}
    />
  );
}

describe('GlobalSearchBox (live grouped suggestions, recent searches & keyboard navigation)', () => {
  beforeEach(() => {
    clearRecentSearches();
  });

  afterEach(() => {
    clearRecentSearches();
  });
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

  it('suppresses browser autocomplete, hides empty Recent Searches, and shows up to 4 recent recipes on empty focus until typing begins', async () => {
    const user = userEvent.setup();
    const onSelectRecentRecipe = vi.fn();

    const { unmount } = render(<SearchHarness onSelectRecentRecipe={onSelectRecentRecipe} />);
    const input = screen.getByRole('combobox', { name: 'Search recipes' });
    const form = screen.getByRole('search');

    expect(form).toHaveAttribute('autocomplete', 'off');
    expect(input).toHaveAttribute('autocomplete', 'off');

    // Empty state: focusing input must NOT show an empty dropdown
    await user.click(input);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    unmount();

    // Seed 5 entries -> only 4 newest should appear
    recordRecentSearch({
      recipeId: 'cb-in-00001',
      name: 'First Recipe',
      cuisineDisplay: 'Indian',
      totalTimeMins: 20,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00002',
      name: 'Second Recipe',
      cuisineDisplay: 'North Indian Recipes',
      totalTimeMins: 25,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00003',
      name: 'Third Recipe',
      cuisineDisplay: 'South Indian Recipes',
      totalTimeMins: 30,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00004',
      name: 'Fourth Recipe',
      cuisineDisplay: 'Continental',
      totalTimeMins: 35,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00005',
      name: 'Fifth Recipe',
      cuisineDisplay: 'Italian Recipes',
      totalTimeMins: 40,
    });

    render(<SearchHarness onSelectRecentRecipe={onSelectRecentRecipe} />);
    const seededInput = screen.getByRole('combobox', { name: 'Search recipes' });
    await user.click(seededInput);

    const recentListbox = screen.getByRole('listbox', { name: 'Recent searches' });
    expect(recentListbox).toBeInTheDocument();
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(4);
    expect(options[0]).toHaveTextContent('Fifth Recipe');
    expect(options[3]).toHaveTextContent('Second Recipe');

    // Typing hides Recent Searches and transitions to live suggestions
    await user.type(seededInput, 'aloo');
    expect(screen.queryByRole('listbox', { name: 'Recent searches' })).not.toBeInTheDocument();
    expect(screen.getByRole('listbox', { name: 'Search suggestions' })).toBeInTheDocument();

    // Backspacing to empty restores Recent Searches while focused; keyboard selects second entry and promotes it to top
    await user.clear(seededInput);
    expect(screen.getByRole('listbox', { name: 'Recent searches' })).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onSelectRecentRecipe).toHaveBeenCalledWith(
      expect.objectContaining({ recipeId: 'cb-in-00004', name: 'Fourth Recipe' }),
    );
  });
});
