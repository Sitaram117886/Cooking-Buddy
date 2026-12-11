import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IngredientChip, type IngredientChipStatus } from './IngredientChip';
import { SearchInput } from './SearchInput';

function ControlledSearch({
  variant,
  onSubmit,
  onClear,
}: {
  variant: 'global' | 'compact';
  onSubmit?: (val: string) => void;
  onClear?: () => void;
}) {
  const [value, setValue] = useState('');
  return (
    <SearchInput
      variant={variant}
      value={value}
      onChange={setValue}
      onSubmit={onSubmit}
      onClear={onClear}
    />
  );
}

describe('SearchInput (Global & Compact) and IngredientChip', () => {
  it('supports typing, Enter submit, clear button, and Escape clear across Global and Compact variants', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onClear = vi.fn();

    const { rerender } = render(
      <ControlledSearch variant="global" onSubmit={onSubmit} onClear={onClear} />,
    );

    const input = screen.getByRole('searchbox', { name: 'Search recipes' });
    await user.type(input, 'paneer{Enter}');
    expect(onSubmit).toHaveBeenCalledWith('paneer');

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
    expect(onClear).toHaveBeenCalledTimes(1);

    rerender(<ControlledSearch variant="compact" onSubmit={onSubmit} onClear={onClear} />);
    await user.type(input, 'jeera');
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
    expect(onClear).toHaveBeenCalledTimes(2);
  });

  it('renders IngredientChip with non-colour semantic labels, quantity, and remove handler', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const statuses: IngredientChipStatus[] = [
      'neutral',
      'selected',
      'available',
      'missing',
      'substituted',
      'shortage',
    ];

    render(
      <div>
        {statuses.map((status) => (
          <IngredientChip
            key={status}
            label={`Item-${status}`}
            quantity="2 cups"
            status={status}
            onRemove={status === 'selected' ? onRemove : undefined}
          />
        ))}
      </div>,
    );

    expect(screen.getByText('Selected:')).toBeInTheDocument();
    expect(screen.getByText('Available:')).toBeInTheDocument();
    expect(screen.getByText('Missing:')).toBeInTheDocument();
    expect(screen.getByText('Substituted:')).toBeInTheDocument();
    expect(screen.getByText('Quantity shortage:')).toBeInTheDocument();
    expect(screen.getAllByText('2 cups')).toHaveLength(6);

    await user.click(screen.getByRole('button', { name: 'Remove Item-selected' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
