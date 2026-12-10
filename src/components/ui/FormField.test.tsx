import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FormField } from './FormField';

describe('FormField', () => {
  it('associates the label, helper text, and input cleanly', async () => {
    const user = userEvent.setup();

    render(<FormField label="Ingredient name" helperText="Try Potato or Aloo" />);

    const input = screen.getByLabelText('Ingredient name');
    expect(input).toHaveAccessibleDescription('Try Potato or Aloo');

    await user.type(input, 'Aloo');
    expect(input).toHaveValue('Aloo');
  });

  it('marks input invalid and announces error messages', () => {
    render(<FormField label="Collection name" errorMessage="Please enter a collection name." />);

    const input = screen.getByLabelText('Collection name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a collection name.');
  });
});
