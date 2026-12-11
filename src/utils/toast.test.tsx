import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppToaster } from '@/components/common';
import {
  dismissAllToasts,
  showErrorToast,
  showSuccessToast,
  showUndoToast,
  showWarningToast,
} from './toast';

describe('Toast notification helpers (Sonner)', () => {
  afterEach(() => {
    dismissAllToasts();
  });

  it('renders success, warning, and error toasts cleanly', async () => {
    render(<AppToaster />);

    showSuccessToast('Saved to Cookbook');
    showWarningToast('Storage running low');
    showErrorToast('Could not save note');

    expect(await screen.findByText('Saved to Cookbook')).toBeInTheDocument();
    expect(await screen.findByText('Storage running low')).toBeInTheDocument();
    expect(await screen.findByText('Could not save note')).toBeInTheDocument();
  });

  it('renders an Undo toast and invokes the onUndo callback when clicked', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();

    render(<AppToaster />);
    showUndoToast('Removed from Favourites', { onUndo });

    expect(await screen.findByText('Removed from Favourites')).toBeInTheDocument();
    const undoButton = await screen.findByRole('button', { name: 'Undo' });
    await user.click(undoButton);

    await waitFor(() => {
      expect(onUndo).toHaveBeenCalledTimes(1);
    });
  });
});
