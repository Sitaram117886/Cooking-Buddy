import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_DISCOVERY_FILTERS, type DiscoveryFilterFacets } from '@/services/search';
import { ActiveFilterChips } from './ActiveFilterChips';
import { FilterControls } from './FilterControls';
import { SortSelect } from './SortSelect';

const facets: DiscoveryFilterFacets = {
  cuisineGroups: [
    { value: 'Indian', label: 'Indian', count: 2017 },
    { value: 'Continental', label: 'Continental', count: 413 },
    { value: 'Other', label: 'Other', count: 164 },
  ],
  cuisines: [
    { value: 'North Indian Recipes', label: 'North Indian Recipes', count: 373 },
    { value: 'South Indian Recipes', label: 'South Indian Recipes', count: 305 },
  ],
  timeBuckets: [
    { value: 'under_15', label: 'Under 15 mins', count: 63 },
    { value: '15_to_30', label: '15–30 mins', count: 781 },
  ],
  difficulties: [
    { value: 'Easy', label: 'Easy', count: 163 },
    { value: 'Medium', label: 'Medium', count: 1492 },
  ],
  courses: [
    { value: 'Lunch', label: 'Lunch', count: 666 },
    { value: 'Dessert', label: 'Dessert', count: 257 },
  ],
};

describe('FilterControls, ActiveFilterChips, and SortSelect', () => {
  it('renders the five approved filter categories, explicit My preferences button, and no diet/spice filters', async () => {
    const user = userEvent.setup();
    const onToggleCuisineGroup = vi.fn();
    const onApplyMyPreferences = vi.fn();

    render(
      <FilterControls
        facets={facets}
        filters={EMPTY_DISCOVERY_FILTERS}
        onToggleCuisineGroup={onToggleCuisineGroup}
        onToggleCuisine={vi.fn()}
        onToggleTimeBucket={vi.fn()}
        onToggleDifficulty={vi.fn()}
        onToggleCourse={vi.fn()}
        onClearAll={vi.fn()}
        showMyPreferencesAction
        onApplyMyPreferences={onApplyMyPreferences}
      />,
    );

    expect(screen.getByText('Cuisine Group')).toBeInTheDocument();
    expect(screen.getByText('Cooking Time')).toBeInTheDocument();
    expect(screen.getByText('Difficulty')).toBeInTheDocument();
    expect(screen.getByText('Course')).toBeInTheDocument();
    expect(screen.getByText('Specific Cuisine')).toBeInTheDocument();
    expect(screen.queryByText(/diet/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/spice/i)).not.toBeInTheDocument();

    const cuisineGroupSection = screen.getByRole('group', { name: 'Cuisine Group' });
    await user.click(within(cuisineGroupSection).getByRole('checkbox', { name: /^Indian/i }));
    expect(onToggleCuisineGroup).toHaveBeenCalledWith('Indian');

    await user.click(screen.getByRole('button', { name: 'My preferences' }));
    expect(onApplyMyPreferences).toHaveBeenCalledTimes(1);
  });

  it('renders removable active filter chips and Clear All, plus only the 3 approved sort options', async () => {
    const user = userEvent.setup();
    const onRemoveCuisineGroup = vi.fn();
    const onClearAll = vi.fn();
    const onSortChange = vi.fn();

    render(
      <div>
        <ActiveFilterChips
          filters={{
            ...EMPTY_DISCOVERY_FILTERS,
            cuisineGroups: ['Indian'],
            collectionId: 'desserts',
          }}
          onRemoveCuisineGroup={onRemoveCuisineGroup}
          onRemoveCuisine={vi.fn()}
          onRemoveTimeBucket={vi.fn()}
          onRemoveDifficulty={vi.fn()}
          onRemoveCourse={vi.fn()}
          onRemoveCollection={vi.fn()}
          onClearAll={onClearAll}
        />
        <SortSelect value="relevance" onChange={onSortChange} />
      </div>,
    );

    await user.click(screen.getByRole('button', { name: 'Remove Cuisine group filter Indian' }));
    expect(onRemoveCuisineGroup).toHaveBeenCalledWith('Indian');

    await user.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(onClearAll).toHaveBeenCalledTimes(1);

    const select = screen.getByLabelText('Sort by');
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['Most Relevant', 'Quickest to Cook', 'A–Z']);

    await user.selectOptions(select, 'quickest');
    expect(onSortChange).toHaveBeenCalledWith('quickest');
  });

  it('applies strictly mobile-only (<640px) compact classes to ActiveFilterChips and SortSelect without altering desktop defaults (Unit 3 Req B)', () => {
    render(
      <div>
        <ActiveFilterChips
          filters={{
            ...EMPTY_DISCOVERY_FILTERS,
            cuisines: ['North Indian Recipes'],
          }}
          onRemoveCuisineGroup={vi.fn()}
          onRemoveCuisine={vi.fn()}
          onRemoveTimeBucket={vi.fn()}
          onRemoveDifficulty={vi.fn()}
          onRemoveCourse={vi.fn()}
          onRemoveCollection={vi.fn()}
          onClearAll={vi.fn()}
        />
        <SortSelect value="relevance" onChange={vi.fn()} />
      </div>,
    );

    const removeBtn = screen.getByRole('button', {
      name: 'Remove Cuisine filter North Indian Recipes',
    });
    expect(removeBtn).toHaveClass('min-h-7', 'min-w-7', 'max-sm:min-h-6', 'max-sm:min-w-6');

    const pill = removeBtn.parentElement!;
    expect(pill).toHaveClass('min-h-9', 'max-sm:min-h-7', 'max-sm:py-0.5');

    const clearBtn = screen.getByRole('button', { name: 'Clear All' });
    expect(clearBtn).toHaveClass('max-sm:min-h-7', 'max-sm:text-xs');

    const sortSelect = screen.getByLabelText('Sort by');
    expect(sortSelect).toHaveClass('min-h-11', 'max-sm:min-h-9', 'max-sm:text-xs');
  });
});
